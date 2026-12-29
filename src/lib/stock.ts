// The rules for prime parts. Pure functions, used by the server and the pages alike.
import type { Offer, Prime } from './types.ts';

export type Counts = Record<string, number>;
export interface Progress { crafted?: boolean; mastered?: boolean; goal?: boolean; /** Given to the Helminth. */ helminth?: boolean; /** Levelled to 40. Only with `mastered`. */ maxed?: boolean }
export type ProgressMap = Record<string, Progress>;

/** Something mastered was crafted once, even if it is gone by now. */
export const isCrafted = (p: Progress | undefined) => !!(p?.crafted || p?.mastered);

/** What selling or buying `item` moves: a set is all of its parts. */
export function contents(item: string, primes: Prime[]): Counts {
	const set = primes.find((p) => p.id === item);
	return set ? Object.fromEntries(set.parts.map((p) => [p.id, p.n])) : { [item]: 1 };
}

/** One full set of every prime that is not crafted yet, as far as it is there. */
export function protectedCopies(primes: Prime[], owned: Counts, progress: ProgressMap): Counts {
	const wanted: Counts = {};
	for (const prime of primes) {
		if (isCrafted(progress[prime.ref])) continue;
		// A part can belong to two sets, and then both need theirs.
		for (const part of prime.parts) wanted[part.id] = (wanted[part.id] ?? 0) + part.n;
	}
	const result: Counts = {};
	for (const [id, n] of Object.entries(wanted)) if (owned[id]) result[id] = Math.min(n, owned[id]);
	return result;
}

/** How many of each part are marked for sale. Sets count as their parts. */
export function copiesOnSale(sales: { item: string; quantity: number }[], primes: Prime[]): Counts {
	const result: Counts = {};
	for (const sale of sales) {
		for (const [id, n] of Object.entries(contents(sale.item, primes))) result[id] = (result[id] ?? 0) + n * sale.quantity;
	}
	return result;
}

/** Available = owned - marked for sale - protected. */
export function availableCopies(owned: Counts, onSale: Counts, kept: Counts): Counts {
	const result: Counts = {};
	for (const [id, n] of Object.entries(owned)) result[id] = Math.max(0, n - (onSale[id] ?? 0) - (kept[id] ?? 0));
	return result;
}

export function completion<P extends { id: string; n: number }>(prime: { parts: P[] }, owned: Counts) {
	const need = prime.parts.reduce((sum, p) => sum + p.n, 0);
	const have = prime.parts.reduce((sum, p) => sum + Math.min(p.n, owned[p.id] ?? 0), 0);
	return {
		have,
		need,
		sets: prime.parts.length ? Math.min(...prime.parts.map((p) => Math.floor((owned[p.id] ?? 0) / p.n))) : 0,
		missing: prime.parts.filter((p) => (owned[p.id] ?? 0) < p.n).map((p) => ({ ...p, n: p.n - (owned[p.id] ?? 0) }))
	};
}

/** The lowest online price. One offer below half of the next is taken for a mistake, if there are at least three. */
export function suggestPrice(offers: Offer[]): number | null {
	const prices = offers.map((o) => o.platinum).filter((p) => p > 0).sort((a, b) => a - b);
	if (!prices.length) return null;
	return prices.length >= 3 && prices[0] * 2 < prices[1] ? prices[1] : prices[0];
}

/** Below the user's limit ducats are better, at or above it platinum. Without a price nobody can say. */
export const advise = (price: number | null | undefined, threshold: number): 'sell' | 'ducats' | 'unknown' =>
	price == null ? 'unknown' : price < threshold ? 'ducats' : 'sell';

/** The new price to propose when someone sells for less, or null. */
export const beatenBy = (price: number, suggested: number | null | undefined): number | null =>
	suggested != null && suggested < price ? suggested : null;
