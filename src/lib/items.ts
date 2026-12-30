// Everything that can have a price: prime parts, sets, mods and arcanes. Pure, like stock.ts.
// A mod or arcane costs something else at each rank, so its rank is part of the key: `id` is rank 0, `id@10` is rank 10.
import type { Extra, GameData } from './types.ts';

export interface Item { slug: string; /** Without the rank, as warframe.market's search wants it. */ plain: string; name: string; image: string | null; set: boolean; /** Null for what has no ranks. */ rank: number | null; sub?: string; unlisted?: boolean }

export const keyOf = (id: string, rank: number) => (rank ? `${id}@${rank}` : id);
/** Null if it is not a key. */
export function splitKey(key: string): { id: string; rank: number } | null {
	const found = /^([^@]+)(?:@([1-9]\d?))?$/.exec(key);
	return found && { id: found[1], rank: Number(found[2] ?? 0) };
}
export const rankedName = (x: { name: string; max: number }, rank: number) => (x.max ? `${x.name}, rank ${rank}` : x.name);
/** What can be chosen. Arcanes are often kept half way, mods are traded at the lowest or highest rank. What has charges is worth something when it is full. */
export const ranksOf = (x: { max: number; arcane?: boolean; charges?: boolean }) => (x.charges ? [0] : x.arcane ? Array.from({ length: x.max + 1 }, (_, r) => r) : x.max ? [0, x.max] : [0]);

/** Nobody needs a mod without charges, so it is never suggested for sale. */
export const usedUp = (x: { max: number; charges?: boolean }, rank: number) => !!x.charges && rank >= x.max;

/** Mods for any companion are with the beasts and with the robotic ones, as in the game. */
export const fitsTab = (type: string, tab: string) => type === tab || (type === 'Companion' && (tab === 'Beast' || tab === 'Robotic'));

/** One copy of every mod and arcane is kept: the highest rank that is not marked for sale. Of those with charges, the fullest. */
export function lastCopies(extras: { id: string; charges?: boolean }[], owned: Record<string, number>, onSale: Record<string, number>): Record<string, number> {
	const known = new Map(extras.map((x) => [x.id, x]));
	const best = new Map<string, number>();
	for (const [key, n] of Object.entries(owned)) {
		const at = splitKey(key);
		const x = at && known.get(at.id);
		if (x && n > (onSale[key] ?? 0)) best.set(at.id, x.charges ? Math.min(at.rank, best.get(at.id) ?? at.rank) : Math.max(at.rank, best.get(at.id) ?? 0));
	}
	return Object.fromEntries([...best].map(([id, rank]) => [keyOf(id, rank), 1]));
}

const lookups = new WeakMap<GameData, Map<string, Item | Extra>>();
function lookup(game: GameData) {
	let all = lookups.get(game);
	if (!all) {
		all = new Map<string, Item | Extra>((game.extras ?? []).map((x) => [x.id, x]));
		for (const p of game.primes) {
			for (const x of p.parts) if (!all.has(x.id)) all.set(x.id, { slug: x.slug, plain: x.name, name: x.name, image: p.image, set: false, rank: null });
			all.set(p.id, { slug: p.slug, plain: `${p.name} Set`, name: `${p.name} Set`, image: p.image, set: true, rank: null });
		}
		lookups.set(game, all);
	}
	return all;
}
export function itemIn(game: GameData, key: string): Item | null {
	const at = splitKey(key);
	const found = at && lookup(game).get(at.id);
	if (!found) return null;
	if (!('max' in found)) return at.rank ? null : found;
	if (at.rank > found.max) return null;
	return { slug: found.slug, plain: found.name, name: rankedName(found, at.rank), image: found.image, set: false, rank: found.max ? at.rank : null, sub: found.sub, unlisted: found.unlisted };
}
