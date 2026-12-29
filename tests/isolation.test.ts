import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountFor } from '../src/lib/server/sessions.ts';
import * as people from '../src/lib/server/people.ts';
import { GROUPS } from '../src/lib/sharing.ts';
import * as store from '../src/lib/server/store.ts';
import { game, startDatabase } from './database.ts';

let t: Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async () => void (t = await startDatabase()), 30_000);
afterAll(() => t.db.close());

const riven = { weapon: 'soma', rank: 8, rolls: 1, stats: [{ slug: 'multishot', value: 100, curse: false }] };
let june: string, other: string, ids: { sale: string; named: string; trade: string; riven: string }, before: string;
const everything = async (a: string) => { const { exported_at, ...rest } = await store.exportAccount(a, (s) => s); return JSON.stringify(rest); };

beforeEach(async () => {
	[june, other] = [await t.account(), await t.account()];
	await store.saveChanges(june, { parts: { blade: 9, bp: 4, 'flow@10': 3 }, relics: { 'Axi A1': 2 }, resources: { '/cell': 7 }, gear: { '/rhino-bp': 2 }, ranks: { Gunnery: 6, Piloting: 7 }, missions: { E1: 2 }, progress: { '/fang': { crafted: true, mastered: true, goal: true, helminth: true, maxed: true } } }, game);
	const sold = await store.markForSale(june, { item: 'blade', quantity: 1, price: 10 }, game);
	ids = {
		trade: await store.markSold(june, sold, 1, '2026-12-01', game),
		sale: await store.markForSale(june, { item: 'blade', quantity: 1, price: 10 }, game),
		named: await store.markForSale(june, { item: null, name: 'Primed Flow', quantity: 2, price: 40 }, game),
		riven: await store.saveRiven(june, null, riven)
	};
	await store.saveSettings(june, 12, 'june');
	before = await everything(june);
});

describe('names', () => {
	const chosen = async (a: string) => (await t.query<{ name: string | null }>('SELECT name FROM accounts WHERE id = $1', [a]))[0].name;
	it('belong to one person, whatever the capitals', async () => {
		const [name, taken] = [`June.${june.slice(0, 8)}`, { reason: 'taken' }];
		await store.saveName(june, name);
		await expect(store.saveName(other, name)).rejects.toMatchObject(taken);
		await expect(store.saveName(other, name.toUpperCase())).rejects.toMatchObject(taken);
		expect([await chosen(june), await chosen(other)]).toEqual([name, null]);
		await store.saveName(june, name.toUpperCase()); // one's own is fine
		await store.saveName(june, `x-${june.slice(0, 8)}`);
		await store.saveName(other, name); // free again
		await store.deleteAccount(other);
		expect(await store.nameChangesLeft(june)).toBe(1);
	});
	it('go to one of two people who ask at the same moment', async () => {
		const both = await Promise.allSettled([june, other].map((a) => store.saveName(a, `same-${june.slice(0, 8)}`)));
		expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
	});
	it('change three times in 30 days, and the first one is free', async () => {
		const name = (n: number) => `n${n}-${june.slice(0, 8)}`;
		for (const n of [0, 1, 2, 3]) await store.saveName(june, name(n));
		await store.saveName(june, name(3)); // nothing changes, so nothing counts
		await expect(store.saveName(june, name(4))).rejects.toMatchObject({ reason: 'often' });
		expect([await chosen(june), await store.nameChangesLeft(june), await store.nameChangesLeft(other)]).toEqual([name(3), 0, 3]);
		await t.query("UPDATE accounts SET name_changes[1] = now() - interval '31 days' WHERE id = $1", [june]);
		await store.saveName(june, name(4));
		expect(await store.nameChangesLeft(june)).toBe(0);
	});
	it('are short and plain', async () => {
		for (const bad of ['', 'x', 'a b', 'jüne', '<b>', 'x'.repeat(33), 'june\n']) await expect(store.saveName(june, bad), bad).rejects.toThrow('2 to 32');
	});
});

describe('opening a relic', () => {
	it('takes one relic, adds the reward, and can be undone', async () => {
		expect(await store.openRelic(june, 'Axi A1', 'blade', game)).toEqual({ used: true });
		expect([await store.getRelics(june), (await store.getParts(june)).blade]).toEqual([{ 'Axi A1': 1 }, 9]);
		expect((await store.getRelicUse(june))['Axi A1']).toBeGreaterThan(Date.now() - 60_000);
		await store.openRelic(june, 'Axi A1', null, game);
		expect(await store.getRelics(june)).toEqual({});
		expect(await store.openRelic(june, 'Axi A1', 'blade', game)).toEqual({ used: false }); // never entered, but the reward counts
		await store.closeRelic(june, 'Axi A1', 'blade', false, game);
		await store.closeRelic(june, 'Axi A1', null, true, game);
		await store.closeRelic(june, 'Axi A1', 'blade', true, game);
		expect([await store.getRelics(june), (await store.getParts(june)).blade]).toEqual([{ 'Axi A1': 2 }, 8]);
	});
	it('refuses what does not exist', async () => {
		await expect(store.openRelic(june, 'Axi Z9', null, game)).rejects.toThrow('Unknown item');
		await expect(store.openRelic(june, 'Axi A1', 'fang-set', game)).rejects.toThrow('Unknown item');
		expect(await everything(june)).toBe(before);
	});
});

describe('crafting', () => {
	const fresh = () => store.saveChanges(june, { parts: { blade: 3, bp: 1 }, resources: { '/cell': 1, credits: 50_000 }, progress: { '/fang': { crafted: false, mastered: false, goal: true } } }, game);
	it('shows first, then takes out what is there, but never below zero or what is for sale', async () => {
		await fresh();
		await store.markForSale(june, { item: 'blade', quantity: 1, price: 10, sure: true }, game); // with the one from before, two of three
		const was = await everything(june);
		const takes = [{ name: 'Fang Prime bp', n: 1 }, { name: 'Fang Prime blade', n: 1 }, { name: 'Orokin Cell', n: 1 }, { name: 'Credits', n: 15_000 }];
		expect((await store.craft(june, '/fang', { take: true, preview: true }, game)).takes).toEqual(takes);
		expect(await everything(june)).toBe(was);
		const { before: old } = await store.craft(june, '/fang', { take: true, preview: false }, game);
		expect([await store.getParts(june), await store.getResources(june), (await store.getProgress(june))['/fang']]).toEqual([{ blade: 2, 'flow@10': 3 }, { credits: 35_000 }, { crafted: true, mastered: false, goal: true, helminth: true, maxed: false }]);
		await expect(store.craft(june, '/fang', { take: true, preview: false }, game)).rejects.toThrow('already');
		await store.saveChanges(june, old, game); // what undo sends
		expect([await store.getParts(june), await store.getResources(june), (await store.getProgress(june))['/fang'].crafted]).toEqual([{ blade: 3, bp: 1, 'flow@10': 3 }, { '/cell': 1, credits: 50_000 }, false]);
	});
	it('can leave the numbers alone', async () => {
		await fresh();
		await store.craft(june, '/fang', { take: false, preview: false }, game);
		expect(await store.getParts(june)).toEqual({ blade: 3, bp: 1, 'flow@10': 3 });
	});
});

it('counts blueprints and parts of what is not a prime, and crafting takes them', async () => {
	await store.saveChanges(june, { gear: { '/rhino-chassis': 1 } }, game);
	expect(await store.getGear(june)).toEqual({ '/rhino-bp': 2, '/rhino-chassis': 1 });
	const { takes, before: old } = await store.craft(june, '/rhino', { take: true, preview: false }, game);
	expect(takes).toEqual([{ name: 'Rhino Blueprint', n: 1 }, { name: 'Rhino Chassis', n: 1 }]);
	expect(await store.getGear(june)).toEqual({ '/rhino-bp': 1 });
	await store.saveChanges(june, old, game);
	expect(await store.getGear(june)).toEqual({ '/rhino-bp': 2, '/rhino-chassis': 1 });
	await expect(store.saveChanges(june, { gear: { '/cell': 1 } }, game)).rejects.toThrow('Unknown item');
	await expect(store.saveChanges(june, { gear: { '/rhino-bp': -1 } }, game)).rejects.toThrow();
});

it('knows how old a number is', async () => {
	expect((await store.getResourceDates(june))['/cell']).toBeGreaterThan(Date.now() - 60_000);
	await t.query("UPDATE resources SET updated_at = now() - interval '9 days' WHERE account_id = $1", [june]);
	await store.saveChanges(june, { resources: { '/cell': 7 } }, game); // the same number, confirmed
	expect((await store.getResourceDates(june))['/cell']).toBeGreaterThan(Date.now() - 60_000);
});

it('credits are kept like a resource', async () => {
	await store.saveChanges(june, { resources: { credits: 1_500_000 } }, game);
	expect((await store.getResources(june)).credits).toBe(1_500_000);
	expect((await store.getResources(other)).credits).toBeUndefined();
});

it('pages from before the Helminth leave it alone', async () => {
	await store.saveChanges(june, { progress: { '/fang': { crafted: true, mastered: false, goal: false } } }, game);
	expect((await store.getProgress(june))['/fang']).toEqual({ crafted: true, mastered: false, goal: false, helminth: true, maxed: false });
	await store.saveChanges(june, { progress: { '/fang': { crafted: true, mastered: false, goal: false, helminth: false } } }, game);
	expect((await store.getProgress(june))['/fang'].helminth).toBe(false);
});

it('keeps missions as done or done on the Steel Path', async () => {
	expect(await store.getMissions(june)).toEqual({ E1: 2 });
	await store.saveChanges(june, { missions: { E1: 1, E2: 2 } }, game);
	expect(await store.getMissions(june)).toEqual({ E1: 1, E2: 2 });
	await store.saveChanges(june, { missions: { E2: 0 } }, game);
	expect(await store.getMissions(june)).toEqual({ E1: 1 });
	for (const [node, n] of [['E1', 3], ['X9', 1]] as const) await expect(store.saveChanges(june, { missions: { [node]: n } }, game)).rejects.toThrow();
});

it('keeps ranks within what the game has, and rank 40 only for what is mastered', async () => {
	await store.saveChanges(june, { ranks: { Piloting: 10, Combat: 3 } }, game);
	expect(await store.getRanks(june)).toEqual({ Gunnery: 6, Piloting: 10, Combat: 3 });
	await store.saveChanges(june, { ranks: { Combat: 0 } }, game);
	expect(await store.getRanks(june)).toEqual({ Gunnery: 6, Piloting: 10 });
	for (const [name, rank] of [['Piloting', 11], ['Mastery Rank', 1], ['Fishing', 1]] as const) await expect(store.saveChanges(june, { ranks: { [name]: rank } }, game)).rejects.toThrow();
	const fang = async (p: object) => { await store.saveChanges(june, { progress: { '/fang': { crafted: true, mastered: true, goal: false, ...p } } }, game); return (await store.getProgress(june))['/fang'].maxed; };
	expect([await fang({}), await fang({ mastered: false }), await fang({}), await fang({ maxed: true })]).toEqual([true, false, false, true]); // the first is an old page
});

describe('another account', () => {
	it('sees nothing', async () => {
		const mine = JSON.parse(await everything(other));
		for (const key of ['parts', 'progress', 'ranks', 'missions', 'relics', 'resources', 'sales', 'trades', 'rivens', 'logins', 'sessions']) expect(mine[key], key).toEqual([]);
		expect([await store.getParts(other), await store.getProgress(other), await store.getRanks(other), await store.getRelics(other), await store.getResources(other), await store.getSales(other), await store.getTrades(other), await store.getRivens(other)]).toEqual([{}, {}, {}, {}, {}, [], [], []]);
		expect(await store.getSettings(other)).toMatchObject({ threshold: 5, marketName: null });
	});
	it('changes nothing, even when it knows the ids', async () => {
		const tries = [
			() => store.changePrice(other, ids.sale, 1),
			() => store.withdrawSale(other, ids.sale),
			() => store.markSold(other, ids.sale, 1, '2026-12-01', game),
			() => store.markSold(other, ids.named, 1, '2026-12-01', game),
			() => store.undoTrade(other, ids.trade, game),
			() => store.changeNotes(other, ids.trade, 'hello'),
			() => store.saveRiven(other, ids.riven, riven),
			() => store.deleteRiven(other, ids.riven)
		];
		// These name no row of June's, and must only touch the other account.
		await store.openRelic(other, 'Axi A1', 'blade', game);
		await store.closeRelic(other, 'Axi A1', 'blade', true, game);
		await store.saveChanges(other, { gear: { '/rhino-bp': 5, '/rhino-chassis': 1 } }, game);
		await store.craft(other, '/rhino', { take: true, preview: false }, game);
		await store.craft(other, '/fang', { take: true, preview: false }, game);
		for (const attempt of tries) await expect(attempt(), String(attempt)).rejects.toMatchObject({ reason: 'missing' });
		expect(await everything(june)).toBe(before);
	});
	it('writes only to its own rows', async () => {
		await store.saveChanges(other, { parts: { blade: 1, bp: 0 }, relics: { 'Axi A1': 0 }, resources: { '/cell': 0 }, ranks: { Gunnery: 3, Piloting: 0 }, missions: { E1: 0 }, progress: { '/fang': { crafted: false, mastered: false, goal: false } } }, game);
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
	expect(tables.map((x) => x.name).sort()).toEqual(['gear', 'identities', 'missions', 'parts', 'progress', 'ranks', 'relics', 'resources', 'rivens', 'sales', 'sessions', 'trades']);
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

describe('public profiles', () => {
	const all = GROUPS.map((g) => g.id);
	const name = () => `p${june.slice(0, 8)}`;
	const read = async (viewer: string | null) => {
		const person = await people.findPerson(viewer, name());
		return person && people.readPerson(viewer, person, game);
	};
	beforeEach(async () => {
		await store.saveName(june, name());
		await store.saveChanges(june, { progress: { '/rhino': { crafted: false, mastered: false, goal: true } } }, game);
	});
	it('are private until somebody changes that, and only their owner sees them', async () => {
		expect(await store.getSharing(june)).toEqual({ public: false, shown: ['inventory', 'relics', 'rivens', 'progress', 'goals'] });
		expect([await read(other), await read(null)]).toEqual([null, null]);
		expect((await people.everyone(other, game)).some((p) => p.name === name())).toBe(false);
		expect((await read(june))!.profile.relics).toHaveLength(1);
	});
	it('show only the chosen groups, to everybody', async () => {
		for (const group of all) {
			await store.saveSharing(june, true, [group]);
			for (const viewer of [other, null]) {
				const { profile, known } = (await read(viewer))!;
				expect(Object.keys(profile)).toEqual([group]);
				expect([!!Object.keys(known.parts!).length, !!Object.keys(known.relics!).length, !!Object.keys(known.missions!).length, !!known.goals!.length]).toEqual([group === 'inventory', group === 'relics', group === 'progress', group === 'goals']);
			}
			const listed = (await people.everyone(other, game)).find((p) => p.name === name())!;
			expect([!!listed.known.parts, !!listed.known.relics, !!listed.known.missions, !!listed.known.goals!.length]).toEqual([group === 'inventory', group === 'relics', group === 'progress', group === 'goals']);
		}
		await store.saveSharing(june, true, []);
		expect((await read(other))!.profile).toEqual({});
	});
	it('close again at once, and never show the rest', async () => {
		await store.saveSharing(june, true, all);
		const { profile } = (await read(null))!;
		expect(profile.sales!.map((s) => [s.name, s.price])).toEqual(expect.arrayContaining([['Primed Flow', 40], ['Fang Prime blade', 10]]));
		expect(profile.sales).toHaveLength(2); // not the one that was sold
		expect(profile.goals).toMatchObject([{ name: 'Rhino', have: 1, need: 2 }]);
		expect(JSON.stringify(profile)).not.toMatch(/cell|market|threshold|2026-12-01|notes/i);
		await store.saveSharing(june, false, all);
		expect([await read(other), await read(null)]).toEqual([null, null]);
	});
	it('hold back even if a caller asks for more than is shown', async () => {
		await store.saveSharing(june, true, ['relics']);
		const person = (await people.findPerson(other, name()))!;
		const { profile } = await people.readPerson(other, { ...person, shown: [...all] }, game);
		expect([profile.inventory, profile.rivens, profile.goals, profile.sales, profile.progress!.helminth]).toEqual([[], [], [], [], []]);
	});
	it('are only changed by their owner, and only to what exists', async () => {
		await store.saveSharing(other, true, all);
		expect((await store.getSharing(june)).public).toBe(false);
		for (const [open, shown] of [['yes', all], [true, ['resources']], [true, 'relics'], [true, [null]]]) await expect(store.saveSharing(june, open, shown)).rejects.toThrow('Choose what to show.');
	});
});
