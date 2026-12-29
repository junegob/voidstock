// Everything that belongs to one account. Every function takes the account first, and every
// statement here names it, so nobody can reach another account's rows, even with a known id.
// What people chose to show others is read in people.ts, and nowhere else.
import { CREDITS, HIGHEST_RANK, pieceName, RANKS } from '#lib/mastery.ts';
import { availableCopies, contents, copiesOnSale, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
import { itemIn, lastCopies, splitKey } from '#lib/items.ts';
import { CHANGES, NAME, NAME_RULE } from '#lib/names.ts';
import type { EnteredStat } from '#lib/riven.ts';
import { isGroup, type Group } from '#lib/sharing.ts';
import type { GameData } from '#lib/types.ts';
import { query, transaction, type Query } from './db.ts';

/** Something the user can fix. The message is shown as it is. */
export class Refused extends Error {
	reason: string;
	constructor(message: string, reason = 'invalid') {
		super(message);
		this.reason = reason;
	}
}
export interface Sale { id: string; /** A key of items.ts. Null for what Voidstock doesn't know. Then there is a name. */ item: string | null; name: string | null; quantity: number; price: number }
export interface Trade { id: string; kind: 'buy' | 'sell'; item: string | null; name: string; quantity: number; platinum: number; date: string; notes: string; fromSale: boolean; moved: boolean }
export interface StoredRiven { id: string; weapon: string; rank: number; rolls: number; stats: EnteredStat[] }
export interface Settings { threshold: number; marketName: string | null; imported: boolean }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const checkId = (id: string) => {
	if (!UUID.test(id)) throw new Refused('That does not exist any more.', 'missing');
	return id;
};
const whole = (n: unknown, min: number, max: number, what: string): number => {
	if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new Refused(`${what} must be a whole number from ${min} to ${max.toLocaleString('en')}.`);
	return n;
};
const toMap = <V>(rows: { k: string; v: V }[]) => Object.fromEntries(rows.map((r) => [r.k, r.v])) as Record<string, V>;

export async function getSettings(account: string): Promise<Settings> {
	const [row] = await query<Settings>('SELECT threshold, market_name AS "marketName", imported_at IS NOT NULL AS imported FROM accounts WHERE id = $1', [account]);
	if (!row) throw new Refused('This account was deleted.', 'missing');
	return row;
}
export async function saveSettings(account: string, threshold: number, marketName: string | null) {
	whole(threshold, 0, 100_000, 'The limit');
	if (marketName !== null && !/^[\w.-]{1,60}$/.test(marketName)) throw new Refused('Enter the name as it is in the address of your profile page.');
	await query('UPDATE accounts SET threshold = $2, market_name = $3 WHERE id = $1', [account, threshold, marketName]);
}

const RECENT = "FROM unnest(name_changes) AS c WHERE c > now() - interval '30 days'";
/** How often the name can still be changed. */
export async function nameChangesLeft(account: string): Promise<number> {
	const [row] = await query<{ used: number }>(`SELECT (SELECT count(*)::int ${RECENT}) AS used FROM accounts WHERE id = $1`, [account]);
	return Math.max(0, CHANGES - (row?.used ?? 0));
}
/** Choosing the first name is free. After that it can change three times in 30 days. */
export async function saveName(account: string, name: string) {
	if (!NAME.test(name)) throw new Refused(`Use ${NAME_RULE}`);
	const taken = () => new Refused('Somebody else has that name.', 'taken');
	try {
		await changing(account, async (q) => {
			const [old] = await q<{ name: string | null; used: number; first: number | null }>(`SELECT name, (SELECT count(*)::int ${RECENT}) AS used, (SELECT (extract(epoch FROM min(c)) * 1000)::float8 ${RECENT}) AS first FROM accounts WHERE id = $1`, [account]);
			if (old.name === name) return;
			if (old.name && old.used >= CHANGES) throw new Refused(`You changed it ${CHANGES} times already. The next change is possible on ${new Date(old.first! + 30 * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.`, 'often');
			// The only question about other accounts here. It says that a name is taken, and nothing else.
			if ((await q('SELECT 1 FROM accounts WHERE lower(name) = lower($2) AND id <> $1', [account, name])).length) throw taken();
			await q(`UPDATE accounts SET name = $2, name_changes = ARRAY(SELECT c ${RECENT}) || CASE WHEN name IS NULL THEN '{}' ELSE ARRAY[now()] END WHERE id = $1`, [account, name]);
		});
	} catch (e) {
		// Two people chose the same one at the same moment.
		if ((e as { code?: string }).code === '23505') throw taken();
		throw e;
	}
}
export interface Sharing { public: boolean; shown: Group[] }
export async function getSharing(account: string): Promise<Sharing> {
	const [row] = await query<Sharing>('SELECT public, shown FROM accounts WHERE id = $1', [account]);
	return row;
}
/** What others can see is read in people.ts. */
export async function saveSharing(account: string, open: unknown, shown: unknown) {
	if (typeof open !== 'boolean' || !Array.isArray(shown) || !shown.every(isGroup)) throw new Refused('Choose what to show.');
	await query('UPDATE accounts SET public = $2, shown = $3::text[] WHERE id = $1', [account, open, [...new Set(shown)]]);
}
export const finishImport = (account: string) => query('UPDATE accounts SET imported_at = coalesce(imported_at, now()) WHERE id = $1', [account]);

export const getParts = async (account: string, q: Query = query): Promise<Counts> =>
	toMap(await q<{ k: string; v: number }>('SELECT item_id AS k, quantity AS v FROM parts WHERE account_id = $1', [account]));
export const getRelics = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT name AS k, quantity AS v FROM relics WHERE account_id = $1', [account]));
export const getResources = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT ref AS k, quantity::float8 AS v FROM resources WHERE account_id = $1', [account]));
export const getGear = async (account: string, q: Query = query): Promise<Counts> =>
	toMap(await q<{ k: string; v: number }>('SELECT ref AS k, quantity AS v FROM gear WHERE account_id = $1', [account]));
export const getRanks = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT name AS k, quantity AS v FROM ranks WHERE account_id = $1', [account]));
/** 1 is done, 2 is done on the Steel Path too. */
export const getMissions = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT node AS k, quantity AS v FROM missions WHERE account_id = $1', [account]));
export async function getProgress(account: string, q: Query = query): Promise<ProgressMap> {
	const rows = await q<{ ref: string; crafted: boolean; mastered: boolean; goal: boolean; helminth: boolean; maxed: boolean }>('SELECT ref, crafted, mastered, goal, helminth, maxed FROM progress WHERE account_id = $1', [account]);
	return Object.fromEntries(rows.map(({ ref, ...rest }) => [ref, rest]));
}
export const getSales = (account: string, q: Query = query) =>
	q<Sale>('SELECT id, item_id AS item, item_name AS name, quantity, price FROM sales WHERE account_id = $1 AND trade_id IS NULL ORDER BY created_at DESC, id', [account]);
export const getTrades = (account: string) =>
	query<Trade>(
		`SELECT t.id, t.kind, t.item_id AS item, t.item_name AS name, t.quantity, t.platinum, t.traded_on::text AS date, t.notes,
		        s.id IS NOT NULL AS "fromSale", t.moved <> '{}' AS moved
		 FROM trades t LEFT JOIN sales s ON s.trade_id = t.id AND s.account_id = t.account_id
		 WHERE t.account_id = $1 ORDER BY t.traded_on DESC, t.created_at DESC, t.id`,
		[account]
	);
export const getRivens = (account: string) =>
	query<StoredRiven>('SELECT id, weapon, rank, rolls, stats FROM rivens WHERE account_id = $1 ORDER BY created_at DESC, id', [account]);

/** When each relic was last opened, and when each resource was last confirmed. */
export const getRelicUse = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT name AS k, (extract(epoch FROM used_at) * 1000)::float8 AS v FROM relics WHERE account_id = $1 AND used_at IS NOT NULL', [account]));
export const getResourceDates = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT ref AS k, (extract(epoch FROM updated_at) * 1000)::float8 AS v FROM resources WHERE account_id = $1 AND updated_at IS NOT NULL', [account]));

/** Two changes to the same stock wait for each other. */
async function changing<T>(account: string, work: (q: Query) => Promise<T>): Promise<T> {
	return transaction(async (q) => {
		if (!(await q('SELECT 1 FROM accounts WHERE id = $1 FOR UPDATE', [account])).length) throw new Refused('This account was deleted.', 'missing');
		return work(q);
	});
}

export interface Changes { parts?: Record<string, number>; relics?: Record<string, number>; resources?: Record<string, number>; gear?: Record<string, number>; ranks?: Record<string, number>; missions?: Record<string, number>; progress?: Record<string, { crafted: boolean; mastered: boolean; goal: boolean; helminth?: boolean; maxed?: boolean }> }
const TABLES = { parts: ['item_id', 99_999], relics: ['name', 99_999], resources: ['ref', 9_999_999_999], gear: ['ref', 99_999], ranks: ['name', HIGHEST_RANK], missions: ['node', 2] } as const;
/** Sets quantities, as the checklists send them. Sending the same twice changes nothing. */
export async function saveChanges(account: string, changes: Changes, game: GameData) {
	const allowed = {
		// Mods and arcanes are in here too, with their rank. Sets are their parts.
		parts: () => ({ has: (key: string) => itemIn(game, key)?.set === false }),
		relics: () => new Set(game.relics.map((r) => r.name)),
		resources: () => new Set([CREDITS, ...game.craftables.flatMap((c) => c.needs.map((n) => n.ref))]),
		gear: () => new Set(game.craftables.flatMap((c) => c.pieces?.map((p) => p.id) ?? [])),
		ranks: () => new Set(RANKS),
		missions: () => new Set(game.missions?.map((m) => m.id))
	};
	const refs = new Set([...game.primes.map((p) => p.ref), ...game.craftables.map((x) => x.ref)]);
	const total = Object.values(changes).reduce((n, c) => n + Object.keys(c ?? {}).length, 0);
	if (total > 3000) throw new Refused('Too many changes at once.');
	await changing(account, async (q) => {
		for (const kind of ['parts', 'relics', 'resources', 'gear', 'ranks', 'missions'] as const) {
			const entries = Object.entries(changes[kind] ?? {});
			if (!entries.length) continue;
			const [column, max] = TABLES[kind];
			const ok = allowed[kind]();
			for (const [key, n] of entries) {
				if (!ok.has(key)) throw new Refused('Unknown item. Reload the page.');
				whole(n, 0, max, kind === 'ranks' ? 'The rank' : 'The quantity');
			}
			const gone = entries.filter(([, n]) => n === 0).map(([k]) => k);
			const kept = entries.filter(([, n]) => n > 0);
			if (gone.length) await q(`DELETE FROM ${kind} WHERE account_id = $1 AND ${column} = ANY($2::text[])`, [account, gone]);
			if (kept.length) {
				await q(
					`INSERT INTO ${kind} (account_id, ${column}, quantity) SELECT $1, * FROM unnest($2::text[], $3::bigint[]) ON CONFLICT (account_id, ${column}) DO UPDATE SET quantity = excluded.quantity`,
					[account, kept.map(([k]) => k), kept.map(([, n]) => n)]
				);
				if (kind === 'resources') await q('UPDATE resources SET updated_at = now() WHERE account_id = $1 AND ref = ANY($2::text[])', [account, kept.map(([k]) => k)]);
			}
		}
		for (const [ref, p] of Object.entries(changes.progress ?? {})) {
			if (!refs.has(ref) || [p?.crafted, p?.mastered, p?.goal, p?.helminth ?? false, p?.maxed ?? false].some((b) => typeof b !== 'boolean')) throw new Refused('Unknown item. Reload the page.');
		}
		const progress = Object.entries(changes.progress ?? {});
		if (progress.length) {
			await q(
				// Pages opened before an update don't send `helminth` or `maxed`. Then they stay as they are.
				`INSERT INTO progress (account_id, ref, crafted, mastered, goal, helminth, maxed)
				 SELECT $1, n.ref, n.crafted, n.mastered, n.goal, coalesce(n.helminth, p.helminth, false), n.mastered AND coalesce(n.maxed, p.maxed, false)
				 FROM unnest($2::text[], $3::boolean[], $4::boolean[], $5::boolean[], $6::boolean[], $7::boolean[]) AS n (ref, crafted, mastered, goal, helminth, maxed)
				 LEFT JOIN progress p ON p.account_id = $1 AND p.ref = n.ref
				 ON CONFLICT (account_id, ref) DO UPDATE SET crafted = excluded.crafted, mastered = excluded.mastered, goal = excluded.goal, helminth = excluded.helminth, maxed = excluded.maxed`,
				[account, progress.map(([r]) => r), progress.map(([, p]) => p.crafted), progress.map(([, p]) => p.mastered), progress.map(([, p]) => p.goal), progress.map(([, p]) => p.helminth ?? null), progress.map(([, p]) => p.maxed ?? null)]
			);
		}
	});
}

/** Adds to (or with minus, takes from) the parts. Refuses to go below zero. */
async function move(q: Query, account: string, change: Counts, names: (id: string) => string) {
	const owned = await getParts(account, q);
	for (const [id, n] of Object.entries(change)) {
		const left = (owned[id] ?? 0) + n;
		if (left < 0) throw new Refused(`You only have ${owned[id] ?? 0} of ${names(id)}.`, 'short');
		if (left === 0) await q('DELETE FROM parts WHERE account_id = $1 AND item_id = $2', [account, id]);
		else await q('INSERT INTO parts (account_id, item_id, quantity) VALUES ($1, $2, $3) ON CONFLICT (account_id, item_id) DO UPDATE SET quantity = excluded.quantity', [account, id, Math.min(left, 99_999)]);
	}
}
/** A relic for a reward, both or neither. `item` is null for Forma and whatever else is not tracked. */
export async function openRelic(account: string, relic: string, item: string | null, game: GameData): Promise<{ used: boolean }> {
	checkReward(relic, item, game);
	return changing(account, async (q) => {
		// Somebody may open a relic that was never entered. That should not keep the reward out.
		const [left] = await q<{ quantity: number }>('SELECT quantity FROM relics WHERE account_id = $1 AND name = $2', [account, relic]);
		if (left && left.quantity > 1) await q('UPDATE relics SET quantity = quantity - 1, used_at = now() WHERE account_id = $1 AND name = $2', [account, relic]);
		else if (left) await q('DELETE FROM relics WHERE account_id = $1 AND name = $2', [account, relic]);
		if (item) await move(q, account, { [item]: 1 }, (x) => nameIn(game, x));
		return { used: !!left };
	});
}
/** Takes that back. `used` is what openRelic answered. */
export async function closeRelic(account: string, relic: string, item: string | null, used: boolean, game: GameData) {
	checkReward(relic, item, game);
	await changing(account, async (q) => {
		if (item) await move(q, account, { [item]: -1 }, (x) => nameIn(game, x));
		if (used) await q('INSERT INTO relics (account_id, name, quantity, used_at) VALUES ($1, $2, 1, now()) ON CONFLICT (account_id, name) DO UPDATE SET quantity = least(relics.quantity + 1, 99999)', [account, relic]);
	});
}
function checkReward(relic: string, item: string | null, game: GameData) {
	if (!game.relics.some((r) => r.name === relic) || (item !== null && !game.primes.some((p) => p.parts.some((x) => x.id === item)))) throw new Refused('Unknown item. Reload the page.');
}

export interface Crafting { takes: { name: string; n: number }[]; before: Required<Changes>; after: Required<Changes> }
/**
 * Marks something as crafted and, if `take` is set, takes out what that used, as far as it was entered.
 * With `preview` nothing is changed. Copies marked for sale stay.
 */
export async function craft(account: string, ref: string, { take, preview }: { take: boolean; preview: boolean }, game: GameData): Promise<Crafting> {
	const prime = game.primes.find((p) => p.ref === ref);
	const recipe = game.craftables.find((c) => c.ref === ref);
	if (!prime && !recipe) throw new Refused('Unknown item. Reload the page.');
	return changing(account, async (q) => {
		const was = { crafted: false, mastered: false, goal: false, helminth: false, maxed: false, ...(await getProgress(account, q))[ref] };
		if (was.crafted || was.mastered) throw new Refused('That is marked as crafted already.');
		const empty = (): Required<Changes> => ({ parts: {}, relics: {}, resources: {}, gear: {}, ranks: {}, missions: {}, progress: {} });
		const result: Crafting = { takes: [], before: empty(), after: empty() };
		result.before.progress[ref] = was;
		result.after.progress[ref] = { ...was, crafted: true };
		const note = (kind: 'parts' | 'resources' | 'gear', key: string, name: string, have: number, n: number) => {
			if (n <= 0) return;
			result.takes.push({ name, n });
			result.before[kind][key] = have;
			result.after[kind][key] = have - n;
		};
		if (take) {
			const owned = await getParts(account, q);
			const onSale = copiesOnSale(await getSales(account, q), game.primes);
			for (const p of prime?.parts ?? []) note('parts', p.id, p.name, owned[p.id] ?? 0, Math.min(p.n, (owned[p.id] ?? 0) - (onSale[p.id] ?? 0)));
			const gear = await getGear(account, q);
			for (const p of recipe?.pieces ?? []) note('gear', p.id, pieceName(recipe!.name, p), gear[p.id] ?? 0, Math.min(p.n, gear[p.id] ?? 0));
			const rows = await q<{ k: string; v: number }>('SELECT ref AS k, quantity::float8 AS v FROM resources WHERE account_id = $1', [account]);
			const resources = toMap(rows);
			for (const n of [...(recipe?.needs ?? []), { ref: CREDITS, name: 'Credits', n: recipe?.credits ?? 0 }]) note('resources', n.ref, n.name, resources[n.ref] ?? 0, Math.min(n.n, resources[n.ref] ?? 0));
		}
		if (preview) return result;
		for (const [kind, column] of [['parts', 'item_id'], ['resources', 'ref'], ['gear', 'ref']] as const) for (const [key, n] of Object.entries(result.after[kind])) {
			if (n) await q(`UPDATE ${kind} SET quantity = $3 WHERE account_id = $1 AND ${column} = $2`, [account, key, n]);
			else await q(`DELETE FROM ${kind} WHERE account_id = $1 AND ${column} = $2`, [account, key]);
		}
		await q('INSERT INTO progress (account_id, ref, crafted) VALUES ($1, $2, true) ON CONFLICT (account_id, ref) DO UPDATE SET crafted = true', [account, ref]);
		return result;
	});
}
const times = (c: Counts, n: number): Counts => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * n]));
export function nameIn(game: GameData, id: string): string {
	const item = itemIn(game, id);
	if (item) return item.name;
	throw new Refused('Unknown item. Reload the page.');
}

export interface NewSale { item: string | null; name?: string; quantity: number; price: number; sure?: boolean }
/**
 * Selling a copy that is kept, for crafting or as the last one, needs `sure`, and so does selling more than was entered.
 * Without it the reason is `protected` or `short`. Without `item`, `name` says what it is.
 */
export const markForSale = (account: string, sale: NewSale, game: GameData) => changing(account, (q) => addSale(q, account, sale, game));
async function addSale(q: Query, account: string, sale: NewSale, game: GameData): Promise<string> {
	const { item } = sale;
	const name = item ? nameIn(game, item) : (sale.name ?? '').trim();
	if (!name || name.length > 120) throw new Refused('Enter what you sell.');
	if (item && itemIn(game, item)?.unlisted) throw new Refused(`${name} is not on warframe.market.`);
	whole(sale.quantity, 1, 9999, 'The quantity');
	whole(sale.price, 1, 100_000, 'The price');
	const owned = await getParts(account, q);
	const onSale = copiesOnSale(await getSales(account, q), game.primes);
	const wanted = item ? times(contents(item, game.primes), sale.quantity) : {};
	const kept = { ...protectedCopies(game.primes, owned, await getProgress(account, q)), ...lastCopies(game.extras ?? [], owned, onSale) };
	const free = availableCopies(owned, onSale, kept);
	let needsKept = false;
	for (const [id, n] of Object.entries(wanted)) {
		// Hardly anybody enters all their mods, so one that was not entered is no surprise.
		if (!owned[id] && !onSale[id] && game.extras?.some((x) => x.id === splitKey(id)?.id)) continue;
		if (n > (owned[id] ?? 0) - (onSale[id] ?? 0) && !sale.sure) throw new Refused(`You didn't enter that many of ${name} in your inventory.`, 'short');
		if (n > (free[id] ?? 0)) needsKept = true;
	}
	if (needsKept && !sale.sure) throw new Refused(game.extras?.some((x) => x.id === splitKey(item!)?.id) ? 'This includes the one copy that is kept for you.' : 'This includes a copy you still need for crafting.', 'protected');
	const [row] = await q<{ id: string }>('INSERT INTO sales (account_id, item_id, item_name, quantity, price) VALUES ($1, $2, $3, $4, $5) RETURNING id', [account, item, item ? null : name, sale.quantity, sale.price]);
	return row.id;
}
export async function changePrice(account: string, id: string, price: number) {
	whole(price, 1, 100_000, 'The price');
	const rows = await query('UPDATE sales SET price = $3 WHERE account_id = $1 AND id = $2 AND trade_id IS NULL RETURNING 1', [account, checkId(id), price]);
	if (!rows.length) throw new Refused('That is not for sale any more.', 'missing');
}
export async function withdrawSale(account: string, id: string) {
	const rows = await query('DELETE FROM sales WHERE account_id = $1 AND id = $2 AND trade_id IS NULL RETURNING 1', [account, checkId(id)]);
	if (!rows.length) throw new Refused('That is not for sale any more.', 'missing');
}

const checkDate = (date: string) => {
	const time = Date.parse(date + 'T00:00:00Z');
	// A day of slack, because the user's day can be ahead of the server's.
	if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date || date < '2013-03-25' || time > Date.now() + 2 * 86_400_000) throw new Refused('Enter a valid date.');
	return date;
};

/** Logs the trade and takes the parts out, as far as they were entered, both or neither. Selling only some leaves the rest for sale. */
export async function markSold(account: string, id: string, quantity: number, date: string, game: GameData): Promise<string> {
	checkId(id);
	checkDate(date);
	return changing(account, async (q) => {
		const [sale] = await q<Sale>('SELECT id, item_id AS item, item_name AS name, quantity, price FROM sales WHERE account_id = $1 AND id = $2 AND trade_id IS NULL FOR UPDATE', [account, id]);
		if (!sale) throw new Refused('That is not for sale any more.', 'missing');
		whole(quantity, 1, sale.quantity, 'The quantity');
		const owned = await getParts(account, q);
		const moved: Counts = {};
		for (const [part, n] of Object.entries(sale.item ? times(contents(sale.item, game.primes), quantity) : {})) if (owned[part]) moved[part] = -Math.min(n, owned[part]);
		await move(q, account, moved, (x) => nameIn(game, x));
		const [trade] = await q<{ id: string }>(
			"INSERT INTO trades (account_id, kind, item_id, item_name, quantity, platinum, traded_on, moved) VALUES ($1, 'sell', $2, $3, $4, $5, $6, $7) RETURNING id",
			[account, sale.item, sale.item ? nameIn(game, sale.item) : sale.name, quantity, sale.price * quantity, date, JSON.stringify(moved)]
		);
		await q('UPDATE sales SET trade_id = $3, quantity = $4 WHERE account_id = $1 AND id = $2', [account, id, trade.id, quantity]);
		if (quantity < sale.quantity) await q('INSERT INTO sales (account_id, item_id, item_name, quantity, price) VALUES ($1, $2, $3, $4, $5)', [account, sale.item, sale.name, sale.quantity - quantity, sale.price]);
		return trade.id;
	});
}

export interface NewTrade { kind: 'buy' | 'sell'; item: string | null; name: string; quantity: number; platinum: number; date: string; notes: string; move: boolean }
export async function addTrade(account: string, t: NewTrade, game: GameData): Promise<string> {
	if (t.kind !== 'buy' && t.kind !== 'sell') throw new Refused('Choose bought or sold.');
	const name = t.item ? nameIn(game, t.item) : t.name.trim();
	if (!name || name.length > 120) throw new Refused('Enter what was traded.');
	whole(t.quantity, 1, 9999, 'The quantity');
	whole(t.platinum, 0, 10_000_000, 'The platinum');
	checkDate(t.date);
	if (t.notes.length > 500) throw new Refused('The notes are too long.');
	return changing(account, async (q) => {
		const moved = t.item && t.move ? times(contents(t.item, game.primes), t.kind === 'buy' ? t.quantity : -t.quantity) : {};
		await move(q, account, moved, (x) => nameIn(game, x));
		const [row] = await q<{ id: string }>(
			'INSERT INTO trades (account_id, kind, item_id, item_name, quantity, platinum, traded_on, notes, moved) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
			[account, t.kind, t.item, name, t.quantity, t.platinum, t.date, t.notes.trim(), JSON.stringify(moved)]
		);
		return row.id;
	});
}
export async function changeNotes(account: string, id: string, notes: string) {
	if (notes.length > 500) throw new Refused('The notes are too long.');
	const rows = await query('UPDATE trades SET notes = $3 WHERE account_id = $1 AND id = $2 RETURNING 1', [account, checkId(id), notes.trim()]);
	if (!rows.length) throw new Refused('That trade does not exist any more.', 'missing');
}
/** Takes a trade back, with exactly the parts it moved. If it came from a sale, that is open again. */
export async function undoTrade(account: string, id: string, game: GameData) {
	checkId(id);
	await changing(account, async (q) => {
		const [trade] = await q<{ moved: Counts }>('SELECT moved FROM trades WHERE account_id = $1 AND id = $2 FOR UPDATE', [account, id]);
		if (!trade) throw new Refused('That trade does not exist any more.', 'missing');
		await move(q, account, times(trade.moved, -1), (x) => nameIn(game, x));
		await q('UPDATE sales SET trade_id = NULL WHERE account_id = $1 AND trade_id = $2', [account, id]);
		await q('DELETE FROM trades WHERE account_id = $1 AND id = $2', [account, id]);
	});
}

export async function saveRiven(account: string, id: string | null, r: Omit<StoredRiven, 'id'>): Promise<string> {
	whole(r.rolls, 0, 100_000, 'The number of rolls');
	const values = [account, r.weapon, r.rank, r.rolls, JSON.stringify(r.stats)];
	if (id) {
		const rows = await query('UPDATE rivens SET weapon = $2, rank = $3, rolls = $4, stats = $5 WHERE account_id = $1 AND id = $6 RETURNING 1', [...values, checkId(id)]);
		if (!rows.length) throw new Refused('That riven does not exist any more.', 'missing');
		return id;
	}
	return changing(account, async (q) => {
		const [{ n }] = await q<{ n: number }>('SELECT count(*)::int AS n FROM rivens WHERE account_id = $1', [account]);
		if (n >= 500) throw new Refused('There is room for 500 rivens.');
		return (await q<{ id: string }>('INSERT INTO rivens (account_id, weapon, rank, rolls, stats) VALUES ($1, $2, $3, $4, $5) RETURNING id', values))[0].id;
	});
}
export async function deleteRiven(account: string, id: string) {
	const rows = await query('DELETE FROM rivens WHERE account_id = $1 AND id = $2 RETURNING 1', [account, checkId(id)]);
	if (!rows.length) throw new Refused('That riven does not exist any more.', 'missing');
}

/** Everything stored about an account, for its owner. */
export async function exportAccount(account: string, unseal: (s: string | null) => string | null) {
	const [profile] = await query('SELECT name, name_changes, public, shown, created_at, last_seen_at, threshold, market_name, imported_at FROM accounts WHERE id = $1', [account]);
	const logins = await query<{ provider: string; subject: string; name: string | null }>('SELECT provider, subject, name FROM identities WHERE account_id = $1', [account]);
	return {
		app: 'Voidstock', exported_at: new Date().toISOString(), account: profile,
		logins: logins.map((l) => ({ provider: l.provider, user_id: unseal(l.subject), name: unseal(l.name) })),
		sessions: await query('SELECT last_seen_at FROM sessions WHERE account_id = $1', [account]),
		parts: await query('SELECT item_id, quantity FROM parts WHERE account_id = $1', [account]),
		progress: await query('SELECT ref, crafted, mastered, goal, helminth, maxed FROM progress WHERE account_id = $1', [account]),
		ranks: await query('SELECT name, quantity AS rank FROM ranks WHERE account_id = $1', [account]),
		missions: await query('SELECT node, quantity > 1 AS steel_path FROM missions WHERE account_id = $1', [account]),
		relics: await query('SELECT name, quantity, used_at FROM relics WHERE account_id = $1', [account]),
		resources: await query('SELECT ref, quantity::float8 AS quantity, updated_at FROM resources WHERE account_id = $1', [account]),
		gear: await query('SELECT ref, quantity FROM gear WHERE account_id = $1', [account]),
		sales: await query('SELECT id, item_id, item_name, quantity, price, trade_id, created_at FROM sales WHERE account_id = $1', [account]),
		trades: await query('SELECT id, kind, item_id, item_name, quantity, platinum, traded_on::text AS traded_on, notes, moved, created_at FROM trades WHERE account_id = $1', [account]),
		rivens: await query('SELECT id, weapon, rank, rolls, stats, created_at FROM rivens WHERE account_id = $1', [account])
	};
}
/** Everything else goes with it, see the migrations. */
export const deleteAccount = (account: string) => query('DELETE FROM accounts WHERE id = $1', [account]);
