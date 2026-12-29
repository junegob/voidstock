// The only place that reads what belongs to somebody else. Every statement here checks that the profile is public and
// that its owner shows that group, so nothing private can leave even if a caller makes a mistake.
import { itemIn } from '#lib/items.ts';
import { HELMINTH_ABILITY } from '#lib/helminth.ts';
import { byPlanet, bySection, chartPoints, INTRINSICS, pieceName, rankAtLeast, rankName } from '#lib/mastery.ts';
import { byRelic } from '#lib/relics.ts';
import { GROUPS, type Group } from '#lib/sharing.ts';
import { completion, isCrafted, type Counts, type ProgressMap } from '#lib/stock.ts';
import type { Known } from '#lib/together.ts';
import type { GameData } from '#lib/types.ts';
import type { EnteredStat } from '#lib/riven.ts';
import { query } from './db.ts';

/** How many people are compared at most: those who were here last. */
const MOST = 200;

/** `$1` may see it: its owner, to check how it looks, or everybody if it is public. `$1` is null without a login. */
const VISIBLE = '(a.public OR a.id = $1)';
export interface Person { id: string; name: string; public: boolean; shown: Group[] }
/** Null both for a private profile and for one that doesn't exist, so that nobody can tell. */
export async function findPerson(viewer: string | null, name: string): Promise<Person | null> {
	const [row] = await query<Person>(`SELECT a.id, a.name, a.public, a.shown FROM accounts a WHERE ${VISIBLE} AND lower(a.name) = lower($2)`, [viewer, name]);
	return row ? { ...row, shown: GROUPS.map((g) => g.id).filter((g) => row.shown.includes(g)) } : null;
}
/** Rows of one table, if that group is shown. The names of tables and columns are never from outside. */
const rows = <T extends object>(viewer: string | null, id: string, group: Group, columns: string, table: string, more = '') =>
	query<T>(`SELECT ${columns} FROM ${table} t JOIN accounts a ON a.id = t.account_id WHERE ${VISIBLE} AND a.id = $2 AND '${group}' = ANY(a.shown) ${more}`, [viewer, id]);
const counts = async (viewer: string | null, id: string, group: Group, table: string, column: string): Promise<Counts> =>
	Object.fromEntries((await rows<{ k: string; v: number }>(viewer, id, group, `t.${column} AS k, t.quantity AS v`, table)).map((r) => [r.k, r.v]));

export interface Thing { name: string; image: string | null; n: number }
export interface Profile {
	inventory?: { title: string; things: Thing[] }[];
	relics?: { name: string; n: number; vaulted: boolean }[];
	rivens?: { id: string; weapon: string; image: string | null; rank: number; rolls: number; stats: (EnteredStat & { name: string })[] }[];
	progress?: { rank: string; mastered: { title: string; done: string[]; all: number }[]; chart: { planet: string; done: number; steel: number; all: number }[]; intrinsics: { title: string; ranks: { name: string; rank: number }[] }[]; helminth: string[] };
	/** `have` only if the inventory is shown too. */
	goals?: { name: string; image: string | null; have: number | null; need: number }[];
	sales?: { id: string; name: string; image: string | null; quantity: number; price: number }[];
}
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
const GOALS = 'AND t.goal AND NOT t.crafted AND NOT t.mastered';

/** What a profile shows, ready for the page, and what `together` compares. */
export async function readPerson(viewer: string | null, person: Person, game: GameData): Promise<{ profile: Profile; known: Known }> {
	const { id } = person;
	const has = (g: Group) => person.shown.includes(g);
	const [parts, gear, relics, rivens, progress, ranks, missions, goals, sales] = await Promise.all([
		counts(viewer, id, 'inventory', 'parts', 'item_id'), counts(viewer, id, 'inventory', 'gear', 'ref'), counts(viewer, id, 'relics', 'relics', 'name'),
		rows<{ id: string; weapon: string; rank: number; rolls: number; stats: EnteredStat[] }>(viewer, id, 'rivens', 't.id, t.weapon, t.rank, t.rolls, t.stats', 'rivens', 'ORDER BY t.created_at DESC, t.id'),
		rows<{ ref: string; crafted: boolean; mastered: boolean; helminth: boolean; maxed: boolean }>(viewer, id, 'progress', 't.ref, t.crafted, t.mastered, t.helminth, t.maxed', 'progress'),
		counts(viewer, id, 'progress', 'ranks', 'name'), counts(viewer, id, 'progress', 'missions', 'node'),
		rows<{ ref: string }>(viewer, id, 'goals', 't.ref', 'progress', GOALS),
		rows<{ id: string; item: string | null; name: string | null; quantity: number; price: number }>(viewer, id, 'sales', 't.id, t.item_id AS item, t.item_name AS name, t.quantity, t.price', 'sales', 'AND t.trade_id IS NULL ORDER BY t.created_at DESC, t.id')
	]);
	const profile: Profile = {};
	const primes = new Map(game.primes.map((p) => [p.ref, p]));
	if (has('inventory')) {
		const kinds = new Map((game.extras ?? []).map((x) => [x.id, x.kind]));
		const things = Object.entries(parts).flatMap(([key, n]) => {
			const item = itemIn(game, key);
			return item ? [{ kind: kinds.get(key.split('@')[0]) ?? 'Primes', name: item.name, image: item.image, n }] : [];
		});
		const pieces = game.craftables.flatMap((c) => (c.pieces ?? []).filter((p) => gear[p.id]).map((p) => ({ id: p.id, name: pieceName(c.name, p), image: c.image ?? null, n: gear[p.id] })));
		const of = (kind: string) => things.filter((x) => x.kind === kind).map(({ name, image, n }) => ({ name, image, n })).sort(byName);
		profile.inventory = [
			{ title: 'Primes', things: of('Primes') },
			// Two weapons can need the same part.
			{ title: 'Blueprints', things: [...new Map(pieces.map(({ id, ...x }) => [id, x])).values()].sort(byName) },
			{ title: 'Mods', things: of('Mods') }, { title: 'Arcanes', things: of('Arcanes') }
		].filter((l) => l.things.length);
	}
	if (has('relics')) profile.relics = game.relics.filter((r) => relics[r.name]).sort(byRelic).map((r) => ({ name: r.name, n: relics[r.name], vaulted: r.vaulted }));
	if (has('rivens')) {
		const weapons = new Map(game.weapons.map((w) => [w.slug, w])), names = new Map(game.stats.map((s) => [s.slug, s.name]));
		profile.rivens = rivens.map((r) => ({ ...r, weapon: weapons.get(r.weapon)?.name ?? r.weapon, image: weapons.get(r.weapon)?.image ?? null, stats: r.stats.map((s) => ({ ...s, name: names.get(s.slug) ?? s.slug })) }));
	}
	if (has('progress')) {
		const marks: ProgressMap = Object.fromEntries(progress.map(({ ref, ...p }) => [ref, p]));
		const chart = game.missions ?? [];
		const levelled = game.craftables.filter((c) => c.points);
		profile.progress = {
			rank: rankName(rankAtLeast(game.craftables, marks, ranks, chartPoints(chart, missions))),
			mastered: [...new Set(levelled.map((c) => c.kind))].sort(bySection).map((title) => {
				const all = levelled.filter((c) => c.kind === title);
				return { title, all: all.length, done: all.filter((c) => marks[c.ref]?.mastered).map((c) => c.name).sort((a, b) => a.localeCompare(b)) };
			}),
			chart: byPlanet(chart).map(([planet, all]) => ({ planet, all: all.length, done: all.filter((m) => missions[m.id]).length, steel: all.filter((m) => missions[m.id] > 1).length })),
			intrinsics: Object.entries(INTRINSICS).map(([title, names]) => ({ title, ranks: names.map((name) => ({ name, rank: ranks[name] ?? 0 })) })),
			helminth: game.craftables.filter((c) => c.helminth && marks[c.ref]?.helminth).map((c) => (HELMINTH_ABILITY[c.name] ? `${HELMINTH_ABILITY[c.name]} (${c.name})` : c.name)).sort((a, b) => a.localeCompare(b))
		};
	}
	if (has('goals')) {
		const refs = new Set(goals.map((g) => g.ref));
		profile.goals = game.craftables.filter((c) => refs.has(c.ref)).map((c) => {
			const prime = primes.get(c.ref);
			const done = prime ? completion(prime, parts) : completion({ parts: c.pieces ?? [] }, gear);
			return { name: c.name, image: prime?.image ?? c.image ?? null, have: has('inventory') ? done.have : null, need: done.need };
		}).sort(byName);
	}
	if (has('sales')) profile.sales = sales.flatMap(({ item: key, name, ...s }) => {
		const item = key ? itemIn(game, key) : null;
		return key && !item ? [] : [{ ...s, name: item?.name ?? name!, image: item?.image ?? null }];
	});
	return { profile, known: { goals: goals.map((g) => g.ref), parts, relics, missions } };
}

/** Everybody else with a public profile, with only what `together` needs. */
export async function everyone(viewer: string, game: GameData): Promise<{ name: string; shown: Group[]; known: Known }[]> {
	const people = await query<{ id: string; name: string; shown: Group[] }>('SELECT id, name, shown FROM accounts WHERE public AND name IS NOT NULL AND id <> $1 ORDER BY last_seen_at DESC LIMIT $2', [viewer, MOST]);
	const ids = people.map((p) => p.id);
	const read = async (group: Group, table: string, column: string, value: string, more = '', values: unknown[] = []) => {
		const found = new Map<string, Counts>();
		for (const r of await query<{ a: string; k: string; v: number }>(`SELECT t.account_id AS a, t.${column} AS k, ${value} AS v FROM ${table} t JOIN accounts a ON a.id = t.account_id WHERE a.public AND '${group}' = ANY(a.shown) AND a.id = ANY($1::uuid[]) ${more}`, [ids, ...values])) {
			const mine = found.get(r.a) ?? {};
			mine[r.k] = r.v;
			found.set(r.a, mine);
		}
		return found;
	};
	const [relics, missions, goals, parts] = await Promise.all([
		read('relics', 'relics', 'name', 't.quantity'), read('progress', 'missions', 'node', 't.quantity'), read('goals', 'progress', 'ref', '1', GOALS),
		read('inventory', 'parts', 'item_id', 't.quantity', 'AND t.item_id = ANY($2::text[])', [game.primes.flatMap((p) => p.parts.map((x) => x.id))])
	]);
	return people.map(({ id, name, shown }) => ({ name, shown: GROUPS.map((g) => g.id).filter((g) => shown.includes(g)), known: { relics: relics.get(id), missions: missions.get(id), goals: Object.keys(goals.get(id) ?? {}), parts: parts.get(id) } }));
}
export const openGoals = (progress: ProgressMap) => Object.keys(progress).filter((ref) => progress[ref].goal && !isCrafted(progress[ref]));
