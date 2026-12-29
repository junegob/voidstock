import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as store from '../src/lib/server/store.ts';
import { game, startDatabase } from './database.ts';

let t: Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async () => void (t = await startDatabase()), 30_000);
afterAll(() => t.db.close());
const with_ = async (parts: Record<string, number>, crafted = true) => {
	const a = await t.account();
	await store.saveChanges(a, { parts, progress: { '/fang': { crafted, mastered: false, goal: false } } }, game);
	return a;
};
const DAY = '2026-12-20';

describe('a sale', () => {
	it('logs the trade and takes the parts, and can be undone completely', async () => {
		const a = await with_({ blade: 5 });
		const id = await store.markForSale(a, { item: 'blade', quantity: 2, price: 12 }, game);
		expect(await store.getParts(a)).toEqual({ blade: 5 }); // only marked
		const trade = await store.markSold(a, id, 2, DAY, game);
		expect(await store.getParts(a)).toEqual({ blade: 3 });
		expect(await store.getSales(a)).toEqual([]);
		expect(await store.getTrades(a)).toMatchObject([{ kind: 'sell', name: 'Fang Prime blade', quantity: 2, platinum: 24, date: DAY, fromSale: true }]);
		await store.undoTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ blade: 5 });
		expect(await store.getTrades(a)).toEqual([]);
		expect(await store.getSales(a)).toMatchObject([{ id, quantity: 2, price: 12 }]);
	});
	it('of a set takes every part, as often as the set needs it', async () => {
		const a = await with_({ bp: 2, blade: 5 });
		const id = await store.markForSale(a, { item: 'fang-set', quantity: 2, price: 50 }, game);
		const trade = await store.markSold(a, id, 2, DAY, game);
		expect(await store.getParts(a)).toEqual({ blade: 1 });
		await store.undoTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ bp: 2, blade: 5 });
	});
	it('of only some leaves the rest for sale', async () => {
		const a = await with_({ blade: 5 });
		const id = await store.markForSale(a, { item: 'blade', quantity: 5, price: 10 }, game);
		await store.markSold(a, id, 2, DAY, game);
		expect(await store.getSales(a)).toMatchObject([{ quantity: 3, price: 10 }]);
		expect(await store.getParts(a)).toEqual({ blade: 3 });
	});
	it('takes out what is there when some parts are gone, and gives exactly that back', async () => {
		const a = await with_({ bp: 1, blade: 2 });
		const id = await store.markForSale(a, { item: 'fang-set', quantity: 1, price: 50 }, game);
		await store.saveChanges(a, { parts: { blade: 1 } }, game);
		const trade = await store.markSold(a, id, 1, DAY, game);
		expect(await store.getParts(a)).toEqual({});
		await store.undoTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ bp: 1, blade: 1 });
		expect(await store.getSales(a)).toHaveLength(1);
	});
	it('cannot be sold twice', async () => {
		const a = await with_({ blade: 5 });
		const id = await store.markForSale(a, { item: 'blade', quantity: 1, price: 10 }, game);
		const both = await Promise.allSettled([store.markSold(a, id, 1, DAY, game), store.markSold(a, id, 1, DAY, game)]);
		expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
		expect(await store.getParts(a)).toEqual({ blade: 4 });
	});
	it('of a kept copy needs a second yes, and so does one that was never entered', async () => {
		const a = await with_({ blade: 2 }, false);
		const sale = { item: 'blade', quantity: 1, price: 10 };
		await expect(store.markForSale(a, sale, game)).rejects.toMatchObject({ reason: 'protected' });
		await store.markForSale(a, { ...sale, sure: true }, game);
		await expect(store.markForSale(a, { ...sale, quantity: 2 }, game)).rejects.toMatchObject({ reason: 'short' });
		const id = await store.markForSale(a, { ...sale, item: 'barrel', sure: true }, game);
		const trade = await store.markSold(a, id, 1, DAY, game);
		expect(await store.getParts(a)).toEqual({ blade: 2 });
		await store.undoTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ blade: 2 }); // nothing appears that was never there
	});
	it('of a mod takes copies of that rank only', async () => {
		const a = await with_({ flow: 2, 'flow@10': 2 });
		await expect(store.markForSale(a, { item: 'flow@10', quantity: 2, price: 90 }, game)).rejects.toMatchObject({ reason: 'protected' });
		const id = await store.markForSale(a, { item: 'flow@10', quantity: 1, price: 90 }, game);
		await expect(store.markForSale(a, { item: 'flow@10', quantity: 2, price: 90 }, game)).rejects.toMatchObject({ reason: 'short' });
		const trade = await store.markSold(a, id, 1, DAY, game);
		expect(await store.getParts(a)).toEqual({ flow: 2, 'flow@10': 1 });
		expect(await store.getTrades(a)).toMatchObject([{ item: 'flow@10', name: 'Primed Flow, rank 10', platinum: 90 }]);
		await store.undoTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ flow: 2, 'flow@10': 2 });
	});
	it('of a mod that was never entered needs no second yes', async () => {
		const a = await with_({});
		const id = await store.markForSale(a, { item: 'mercy', quantity: 3, price: 9 }, game);
		await store.markSold(a, id, 3, DAY, game);
		expect(await store.getParts(a)).toEqual({});
		await expect(store.markForSale(a, { item: 'flow@11', quantity: 1, price: 9 }, game)).rejects.toThrow('Unknown item');
		await expect(store.saveChanges(a, { parts: { 'mercy@1': 1 } }, game)).rejects.toThrow('Unknown item');
		await expect(store.saveChanges(a, { parts: { 'fang-set': 1 } }, game)).rejects.toThrow('Unknown item');
	});
	it('can be of anything, by its name, and leaves the parts alone', async () => {
		const a = await with_({ blade: 1 });
		const id = await store.markForSale(a, { item: null, name: ' Primed Flow ', quantity: 3, price: 40 }, game);
		await store.markSold(a, id, 1, DAY, game);
		expect(await store.getSales(a)).toMatchObject([{ item: null, name: 'Primed Flow', quantity: 2, price: 40 }]);
		expect(await store.getTrades(a)).toMatchObject([{ item: null, name: 'Primed Flow', quantity: 1, platinum: 40 }]);
		expect(await store.getParts(a)).toEqual({ blade: 1 });
		await store.undoTrade(a, (await store.getTrades(a))[0].id, game);
		expect(await store.getSales(a)).toHaveLength(2);
		for (const name of ['', '  ', 'x'.repeat(121)]) await expect(store.markForSale(a, { item: null, name, quantity: 1, price: 1 }, game)).rejects.toThrow('Enter what you sell');
	});
	it('changes its price only when asked', async () => {
		const a = await with_({ blade: 1 });
		const id = await store.markForSale(a, { item: 'blade', quantity: 1, price: 10 }, game);
		await store.changePrice(a, id, 8);
		expect(await store.getSales(a)).toMatchObject([{ price: 8 }]);
		await expect(store.changePrice(a, id, 0)).rejects.toThrow('The price');
	});
});

describe('trades by hand', () => {
	const trade = { kind: 'buy' as const, item: 'blade', name: '', quantity: 2, platinum: 9, date: DAY, notes: ' cheap ', move: true };
	it('add bought parts, and take them back', async () => {
		const a = await with_({ blade: 1 });
		const id = await store.addTrade(a, trade, game);
		expect(await store.getParts(a)).toEqual({ blade: 3 });
		expect(await store.getTrades(a)).toMatchObject([{ kind: 'buy', notes: 'cheap', platinum: 9 }]);
		await store.undoTrade(a, id, game);
		expect(await store.getParts(a)).toEqual({ blade: 1 });
	});
	it('refuse nonsense', async () => {
		const a = await with_({});
		for (const bad of [{ quantity: 0 }, { quantity: 1.5 }, { platinum: -1 }, { date: '2026-02-30' }, { date: 'today' }, { date: '2099-01-01' }, { item: 'nothing' }, { kind: 'gift' as 'buy' }]) {
			await expect(store.addTrade(a, { ...trade, ...bad }, game)).rejects.toBeInstanceOf(store.Refused);
		}
		expect(await store.getTrades(a)).toEqual([]);
	});
});

describe('the checklist', () => {
	it('can be sent twice, and removes what is zero', async () => {
		const a = await with_({ blade: 5 });
		for (let i = 0; i < 2; i++) await store.saveChanges(a, { parts: { blade: 0, bp: 3 }, relics: { 'Axi A1': 4 }, resources: { '/cell': 5_000_000_000 } }, game);
		expect([await store.getParts(a), await store.getRelics(a), await store.getResources(a)]).toEqual([{ bp: 3 }, { 'Axi A1': 4 }, { '/cell': 5_000_000_000 }]);
	});
	it('saves everything or nothing', async () => {
		const a = await with_({ blade: 5 });
		for (const parts of [{ bp: 1, unknown: 1 }, { bp: 1, blade: -1 }, { bp: 1, blade: 1.5 }, { bp: 1, blade: '7' as unknown as number }] as Record<string, number>[]) {
			await expect(store.saveChanges(a, { parts }, game)).rejects.toBeInstanceOf(store.Refused);
		}
		expect(await store.getParts(a)).toEqual({ blade: 5 });
	});
});
