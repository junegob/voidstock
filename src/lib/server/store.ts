// Everything that belongs to one account. Every function takes the account first, and every
// statement here names it, so nobody can reach another account's rows, even with a known id.
import { availableCopies, contents, copiesOnSale, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
import type { EnteredStat } from '#lib/riven.ts';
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
export interface Sale { id: string; item: string; quantity: number; price: number }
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
export const finishImport = (account: string) => query('UPDATE accounts SET imported_at = coalesce(imported_at, now()) WHERE id = $1', [account]);

export const getParts = async (account: string, q: Query = query): Promise<Counts> =>
	toMap(await q<{ k: string; v: number }>('SELECT item_id AS k, quantity AS v FROM parts WHERE account_id = $1', [account]));
export const getRelics = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT name AS k, quantity AS v FROM relics WHERE account_id = $1', [account]));
export const getResources = async (account: string): Promise<Counts> =>
	toMap(await query<{ k: string; v: number }>('SELECT ref AS k, quantity::float8 AS v FROM resources WHERE account_id = $1', [account]));
export async function getProgress(account: string, q: Query = query): Promise<ProgressMap> {
	const rows = await q<{ ref: string; crafted: boolean; mastered: boolean; goal: boolean; helminth: boolean }>('SELECT ref, crafted, mastered, goal, helminth FROM progress WHERE account_id = $1', [account]);
	return Object.fromEntries(rows.map(({ ref, ...rest }) => [ref, rest]));
}
export const getSales = (account: string, q: Query = query) =>
	q<Sale>('SELECT id, item_id AS item, quantity, price FROM sales WHERE account_id = $1 AND trade_id IS NULL ORDER BY created_at DESC, id', [account]);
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

/** Two changes to the same stock wait for each other. */
async function changing<T>(account: string, work: (q: Query) => Promise<T>): Promise<T> {
	return transaction(async (q) => {
		if (!(await q('SELECT 1 FROM accounts WHERE id = $1 FOR UPDATE', [account])).length) throw new Refused('This account was deleted.', 'missing');
		return work(q);
	});
}

export interface Changes { parts?: Record<string, number>; relics?: Record<string, number>; resources?: Record<string, number>; progress?: Record<string, { crafted: boolean; mastered: boolean; goal: boolean; helminth?: boolean }> }
const TABLES = { parts: ['item_id', 99_999], relics: ['name', 99_999], resources: ['ref', 9_999_999_999] } as const;
/** Sets quantities, as the checklists send them. Sending the same twice changes nothing. */
export async function saveChanges(account: string, changes: Changes, game: GameData) {
	const allowed = {
		parts: () => new Set(game.primes.flatMap((p) => p.parts.map((x) => x.id))),
		relics: () => new Set(game.relics.map((r) => r.name)),
		resources: () => new Set(game.craftables.flatMap((c) => c.needs.map((n) => n.ref)))
	};
	const refs = new Set([...game.primes.map((p) => p.ref), ...game.craftables.map((x) => x.ref)]);
	const total = Object.values(changes).reduce((n, c) => n + Object.keys(c ?? {}).length, 0);
	if (total > 3000) throw new Refused('Too many changes at once.');
	await changing(account, async (q) => {
		for (const kind of ['parts', 'relics', 'resources'] as const) {
			const entries = Object.entries(changes[kind] ?? {});
			if (!entries.length) continue;
			const [column, max] = TABLES[kind];
			const ok = allowed[kind]();
			for (const [key, n] of entries) {
				if (!ok.has(key)) throw new Refused('Unknown item. Reload the page.');
				whole(n, 0, max, 'The quantity');
			}
			const gone = entries.filter(([, n]) => n === 0).map(([k]) => k);
			const kept = entries.filter(([, n]) => n > 0);
			if (gone.length) await q(`DELETE FROM ${kind} WHERE account_id = $1 AND ${column} = ANY($2::text[])`, [account, gone]);
			if (kept.length) {
				await q(
					`INSERT INTO ${kind} (account_id, ${column}, quantity) SELECT $1, * FROM unnest($2::text[], $3::bigint[]) ON CONFLICT (account_id, ${column}) DO UPDATE SET quantity = excluded.quantity`,
					[account, kept.map(([k]) => k), kept.map(([, n]) => n)]
				);
			}
		}
		for (const [ref, p] of Object.entries(changes.progress ?? {})) {
			if (!refs.has(ref) || [p?.crafted, p?.mastered, p?.goal, p?.helminth ?? false].some((b) => typeof b !== 'boolean')) throw new Refused('Unknown item. Reload the page.');
		}
		const progress = Object.entries(changes.progress ?? {});
		if (progress.length) {
			await q(
				// Pages opened before an update don't send `helminth`. Then it stays as it is.
				`INSERT INTO progress (account_id, ref, crafted, mastered, goal, helminth)
				 SELECT $1, n.ref, n.crafted, n.mastered, n.goal, coalesce(n.helminth, p.helminth, false)
				 FROM unnest($2::text[], $3::boolean[], $4::boolean[], $5::boolean[], $6::boolean[]) AS n (ref, crafted, mastered, goal, helminth)
				 LEFT JOIN progress p ON p.account_id = $1 AND p.ref = n.ref
				 ON CONFLICT (account_id, ref) DO UPDATE SET crafted = excluded.crafted, mastered = excluded.mastered, goal = excluded.goal, helminth = excluded.helminth`,
				[account, progress.map(([r]) => r), progress.map(([, p]) => p.crafted), progress.map(([, p]) => p.mastered), progress.map(([, p]) => p.goal), progress.map(([, p]) => p.helminth ?? null)]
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
const times = (c: Counts, n: number): Counts => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * n]));
export function nameIn(game: GameData, id: string): string {
	for (const p of game.primes) {
		if (p.id === id) return `${p.name} Set`;
		const part = p.parts.find((x) => x.id === id);
		if (part) return part.name;
	}
	throw new Refused('Unknown item. Reload the page.');
}

/** Selling a copy that is kept for crafting needs `sure`. Without it the reason is `protected`. */
export async function markForSale(account: string, sale: { item: string; quantity: number; price: number; sure?: boolean }, game: GameData) {
	const name = nameIn(game, sale.item);
	whole(sale.quantity, 1, 9999, 'The quantity');
	whole(sale.price, 1, 100_000, 'The price');
	return changing(account, async (q) => {
		const owned = await getParts(account, q);
		const onSale = copiesOnSale(await getSales(account, q), game.primes);
		const kept = protectedCopies(game.primes, owned, await getProgress(account, q));
		const free = availableCopies(owned, onSale, kept);
		let needsKept = false;
		for (const [id, n] of Object.entries(times(contents(sale.item, game.primes), sale.quantity))) {
			if (n > (owned[id] ?? 0) - (onSale[id] ?? 0)) throw new Refused(`You don't have that many of ${name} left to sell.`, 'short');
			if (n > (free[id] ?? 0)) needsKept = true;
		}
		if (needsKept && !sale.sure) throw new Refused('This includes a copy you still need for crafting.', 'protected');
		const [row] = await q<{ id: string }>('INSERT INTO sales (account_id, item_id, quantity, price) VALUES ($1, $2, $3, $4) RETURNING id', [account, sale.item, sale.quantity, sale.price]);
		return row.id;
	});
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

/** Logs the trade and takes the parts out, both or neither. Selling only some leaves the rest for sale. */
export async function markSold(account: string, id: string, quantity: number, date: string, game: GameData): Promise<string> {
	checkId(id);
	checkDate(date);
	return changing(account, async (q) => {
		const [sale] = await q<Sale>('SELECT id, item_id AS item, quantity, price FROM sales WHERE account_id = $1 AND id = $2 AND trade_id IS NULL FOR UPDATE', [account, id]);
		if (!sale) throw new Refused('That is not for sale any more.', 'missing');
		whole(quantity, 1, sale.quantity, 'The quantity');
		const moved = times(contents(sale.item, game.primes), -quantity);
		await move(q, account, moved, (x) => nameIn(game, x));
		const [trade] = await q<{ id: string }>(
			"INSERT INTO trades (account_id, kind, item_id, item_name, quantity, platinum, traded_on, moved) VALUES ($1, 'sell', $2, $3, $4, $5, $6, $7) RETURNING id",
			[account, sale.item, nameIn(game, sale.item), quantity, sale.price * quantity, date, JSON.stringify(moved)]
		);
		await q('UPDATE sales SET trade_id = $3, quantity = $4 WHERE account_id = $1 AND id = $2', [account, id, trade.id, quantity]);
		if (quantity < sale.quantity) await q('INSERT INTO sales (account_id, item_id, quantity, price) VALUES ($1, $2, $3, $4)', [account, sale.item, sale.quantity - quantity, sale.price]);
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
	const [profile] = await query('SELECT created_at, last_seen_at, threshold, market_name, imported_at FROM accounts WHERE id = $1', [account]);
	const logins = await query<{ provider: string; subject: string; name: string | null }>('SELECT provider, subject, name FROM identities WHERE account_id = $1', [account]);
	return {
		app: 'Voidstock', exported_at: new Date().toISOString(), account: profile,
		logins: logins.map((l) => ({ provider: l.provider, user_id: unseal(l.subject), name: unseal(l.name) })),
		sessions: await query('SELECT last_seen_at FROM sessions WHERE account_id = $1', [account]),
		parts: await query('SELECT item_id, quantity FROM parts WHERE account_id = $1', [account]),
		progress: await query('SELECT ref, crafted, mastered, goal, helminth FROM progress WHERE account_id = $1', [account]),
		relics: await query('SELECT name, quantity FROM relics WHERE account_id = $1', [account]),
		resources: await query('SELECT ref, quantity::float8 AS quantity FROM resources WHERE account_id = $1', [account]),
		sales: await query('SELECT id, item_id, quantity, price, trade_id, created_at FROM sales WHERE account_id = $1', [account]),
		trades: await query('SELECT id, kind, item_id, item_name, quantity, platinum, traded_on::text AS traded_on, notes, moved, created_at FROM trades WHERE account_id = $1', [account]),
		rivens: await query('SELECT id, weapon, rank, rolls, stats, created_at FROM rivens WHERE account_id = $1', [account])
	};
}
/** Everything else goes with it, see the migrations. */
export const deleteAccount = (account: string) => query('DELETE FROM accounts WHERE id = $1', [account]);
