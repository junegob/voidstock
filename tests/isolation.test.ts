import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountFor } from '../src/lib/server/sessions.ts';
import * as store from '../src/lib/server/store.ts';
import { game, startDatabase } from './database.ts';

let t: Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async () => void (t = await startDatabase()), 30_000);
afterAll(() => t.db.close());

const riven = { weapon: 'soma', rank: 8, rolls: 1, stats: [{ slug: 'multishot', value: 100, curse: false }] };
let june: string, other: string, ids: { sale: string; trade: string; riven: string }, before: string;
const everything = async (a: string) => { const { exported_at, ...rest } = await store.exportAccount(a, (s) => s); return JSON.stringify(rest); };

beforeEach(async () => {
	[june, other] = [await t.account(), await t.account()];
	await store.saveChanges(june, { parts: { blade: 9, bp: 4 }, relics: { 'Axi A1': 2 }, resources: { '/cell': 7 }, progress: { '/fang': { crafted: true, mastered: true, goal: true, helminth: true } } }, game);
	const sold = await store.markForSale(june, { item: 'blade', quantity: 1, price: 10 }, game);
	ids = {
		trade: await store.markSold(june, sold, 1, '2026-12-01', game),
		sale: await store.markForSale(june, { item: 'blade', quantity: 1, price: 10 }, game),
		riven: await store.saveRiven(june, null, riven)
	};
	await store.saveSettings(june, 12, 'june');
	before = await everything(june);
});

it('pages from before the Helminth leave it alone', async () => {
	await store.saveChanges(june, { progress: { '/fang': { crafted: true, mastered: false, goal: false } } }, game);
	expect((await store.getProgress(june))['/fang']).toEqual({ crafted: true, mastered: false, goal: false, helminth: true });
	await store.saveChanges(june, { progress: { '/fang': { crafted: true, mastered: false, goal: false, helminth: false } } }, game);
	expect((await store.getProgress(june))['/fang'].helminth).toBe(false);
});

describe('another account', () => {
	it('sees nothing', async () => {
		const mine = JSON.parse(await everything(other));
		for (const key of ['parts', 'progress', 'relics', 'resources', 'sales', 'trades', 'rivens', 'logins', 'sessions']) expect(mine[key], key).toEqual([]);
		expect([await store.getParts(other), await store.getProgress(other), await store.getRelics(other), await store.getResources(other), await store.getSales(other), await store.getTrades(other), await store.getRivens(other)]).toEqual([{}, {}, {}, {}, [], [], []]);
		expect(await store.getSettings(other)).toMatchObject({ threshold: 5, marketName: null });
	});
	it('changes nothing, even when it knows the ids', async () => {
		const tries = [
			() => store.changePrice(other, ids.sale, 1),
			() => store.withdrawSale(other, ids.sale),
			() => store.markSold(other, ids.sale, 1, '2026-12-01', game),
			() => store.undoTrade(other, ids.trade, game),
			() => store.changeNotes(other, ids.trade, 'hello'),
			() => store.saveRiven(other, ids.riven, riven),
			() => store.deleteRiven(other, ids.riven)
		];
		for (const attempt of tries) await expect(attempt(), String(attempt)).rejects.toMatchObject({ reason: 'missing' });
		expect(await everything(june)).toBe(before);
	});
	it('writes only to its own rows', async () => {
		await store.saveChanges(other, { parts: { blade: 1, bp: 0 }, relics: { 'Axi A1': 0 }, resources: { '/cell': 0 }, progress: { '/fang': { crafted: false, mastered: false, goal: false } } }, game);
		await store.saveSettings(other, 1, null);
		expect(await everything(june)).toBe(before);
	});
	it('takes nothing along when it is deleted', async () => {
		await store.deleteAccount(other);
		expect(await everything(june)).toBe(before);
	});
});

it('deleting an account leaves no trace', async () => {
	await accountFor({ provider: 'google', subject: 'sealed-1', name: null }, june);
	await store.deleteAccount(june);
	const tables = await t.query<{ name: string }>("SELECT table_name AS name FROM information_schema.columns WHERE column_name = 'account_id'");
	expect(tables.map((x) => x.name).sort()).toEqual(['identities', 'parts', 'progress', 'relics', 'resources', 'rivens', 'sales', 'sessions', 'trades']);
	for (const { name } of tables) expect(await t.query(`SELECT 1 FROM ${name} WHERE account_id = $1`, [june]), name).toEqual([]);
});

describe('logging in', () => {
	const who = (subject: string, provider: 'discord' | 'google' = 'discord') => ({ provider, subject, name: null });
	it('always leads to the same account', async () => {
		const first = await accountFor(who('a'), null);
		expect(await accountFor(who('a'), null)).toEqual(first);
		expect((await accountFor(who('a', 'google'), null)).account).not.toBe(first.account);
	});
	it('can connect a second site, but never one that belongs to somebody else', async () => {
		const { account } = await accountFor(who('b'), null);
		expect(await accountFor(who('b', 'google'), account)).toEqual({ result: 'done', account });
		expect(await accountFor(who('a'), account)).toEqual({ result: 'taken', account });
		expect(await accountFor(who('c'), account)).toEqual({ result: 'different', account });
	});
	it('stops at the limit for new people only', async () => {
		process.env.MAX_ACCOUNTS = '1';
		expect(await accountFor(who('new'), null)).toEqual({ result: 'full', account: null });
		expect((await accountFor(who('a'), null)).result).toBe('done');
		delete process.env.MAX_ACCOUNTS;
	});
});
