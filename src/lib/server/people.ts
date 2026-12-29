// The only place that reads what belongs to somebody else. Every statement here checks that the profile is public and
// that its owner shows that group, so nothing private can leave even if a caller makes a mistake.
import type { EnteredStat } from '#lib/riven.ts';
import { GROUPS, type Group } from '#lib/sharing.ts';
import { isCrafted, type Counts, type ProgressMap } from '#lib/stock.ts';
import { query } from './db.ts';

/** `$1` may see it: its owner, to check how it looks, or everybody if it is public. `$1` is null without a login. */
const VISIBLE = '(a.public OR a.id = $1)';
export interface Person { id: string; name: string; public: boolean; shown: Group[] }
/** By the whole name only. Null both for a private profile and for one that doesn't exist, so that nobody can tell. */
export async function findPerson(viewer: string | null, name: string): Promise<Person | null> {
	const [row] = await query<Person>(`SELECT a.id, a.name, a.public, a.shown FROM accounts a WHERE ${VISIBLE} AND lower(a.name) = lower($2)`, [viewer, name]);
	return row ? { ...row, shown: GROUPS.map((g) => g.id).filter((g) => row.shown.includes(g)) } : null;
}
/** Rows of one table, if that group is shown. The names of tables and columns are never from outside. */
const rows = <T extends object>(viewer: string | null, id: string, group: Group, columns: string, table: string, more = '') =>
	query<T>(`SELECT ${columns} FROM ${table} t JOIN accounts a ON a.id = t.account_id WHERE ${VISIBLE} AND a.id = $2 AND '${group}' = ANY(a.shown) ${more}`, [viewer, id]);
const counts = async (viewer: string | null, id: string, group: Group, table: string, column: string): Promise<Counts> =>
	Object.fromEntries((await rows<{ k: string; v: number }>(viewer, id, group, `t.${column} AS k, t.quantity AS v`, table)).map((r) => [r.k, r.v]));

/** What a profile shows, as it is stored. Whatever is not shown is empty. */
export interface Theirs {
	parts: Counts; gear: Counts; relics: Counts; ranks: Counts; missions: Counts;
	/** Without the goals, which are a group of their own. */
	progress: ProgressMap;
	goals: string[];
	rivens: { id: string; weapon: string; rank: number; rolls: number; stats: EnteredStat[] }[];
	sales: { id: string; item: string | null; name: string | null; quantity: number; price: number }[];
}
export async function readPerson(viewer: string | null, id: string): Promise<Theirs> {
	const [parts, gear, relics, ranks, missions, progress, goals, rivens, sales] = await Promise.all([
		counts(viewer, id, 'inventory', 'parts', 'item_id'), counts(viewer, id, 'inventory', 'gear', 'ref'), counts(viewer, id, 'relics', 'relics', 'name'),
		counts(viewer, id, 'progress', 'ranks', 'name'), counts(viewer, id, 'progress', 'missions', 'node'),
		rows<{ ref: string; crafted: boolean; mastered: boolean; helminth: boolean; maxed: boolean }>(viewer, id, 'progress', 't.ref, t.crafted, t.mastered, t.helminth, t.maxed', 'progress', 'AND (t.crafted OR t.mastered OR t.helminth OR t.maxed)'),
		rows<{ ref: string }>(viewer, id, 'goals', 't.ref', 'progress', 'AND t.goal AND NOT t.crafted AND NOT t.mastered'),
		rows<Theirs['rivens'][number]>(viewer, id, 'rivens', 't.id, t.weapon, t.rank, t.rolls, t.stats', 'rivens', 'ORDER BY t.created_at DESC, t.id'),
		rows<Theirs['sales'][number]>(viewer, id, 'sales', 't.id, t.item_id AS item, t.item_name AS name, t.quantity, t.price', 'sales', 'AND t.trade_id IS NULL ORDER BY t.created_at DESC, t.id')
	]);
	return { parts, gear, relics, ranks, missions, progress: Object.fromEntries(progress.map(({ ref, ...p }) => [ref, p])), goals: goals.map((g) => g.ref), rivens, sales };
}

export const openGoals = (progress: ProgressMap) => Object.keys(progress).filter((ref) => progress[ref].goal && !isCrafted(progress[ref]));
