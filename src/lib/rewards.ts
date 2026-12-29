// Which reward of a relic to take. Pure, like stock.ts.
import { advise, isCrafted, type Counts, type ProgressMap } from './stock.ts';
import type { Price, Prime } from './types.ts';

/** What a part is still missing for. `last` means that it completes the set. */
export interface NeededFor { set: string; goal: boolean; last: boolean }
export interface Offered { id: string; name: string; ducats: number }
export interface Ranked extends Offered { reason: string; price: number | null }

/** `have` is what is owned and not marked for sale. */
export function neededParts(primes: Prime[], have: Counts, progress: ProgressMap): Record<string, NeededFor> {
	const result: Record<string, NeededFor> = {};
	for (const prime of primes) {
		if (isCrafted(progress[prime.ref])) continue;
		const missing = prime.parts.map((p) => ({ id: p.id, n: p.n - (have[p.id] ?? 0) })).filter((p) => p.n > 0);
		const last = missing.reduce((n, p) => n + p.n, 0) === 1;
		const goal = !!progress[prime.ref]?.goal;
		for (const { id } of missing) {
			const old = result[id];
			if (!old || Number(goal) * 2 + Number(last) > Number(old.goal) * 2 + Number(old.last)) result[id] = { set: prime.name, goal, last };
		}
	}
	return result;
}

/**
 * The best one first: what a goal is missing, then what is worth the most platinum. Below the limit for
 * selling, what an uncrafted set is missing goes first, then ducats.
 * `unsure` names those without a price that could be worth more than the first one.
 */
export function rankRewards(offered: Offered[], needed: Record<string, NeededFor>, prices: Record<string, Price | null | undefined>, threshold: number): { list: Ranked[]; unsure: string[] } {
	const rows = offered.map((o) => {
		const need = needed[o.id];
		const price = prices[o.id]?.suggested ?? null;
		const sells = advise(price, threshold) === 'sell';
		const worth = price === null ? 'No price yet' : `Worth ${price} p`;
		const missing = need && `${need.last ? 'the last part' : 'missing'} for ${need.goal ? 'your goal ' : ''}${need.set}`;
		const reason = missing ? `${worth}, ${missing}` : sells || price === null ? worth : `${worth}, ${o.ducats} ducats`;
		return { o, need, price, tier: need?.goal ? 2 : sells ? 1 : 0, reason };
	});
	rows.sort((a, b) =>
		b.tier - a.tier ||
		(a.tier > 0 ? (b.price ?? 0) - (a.price ?? 0) : 0) ||
		Number(!!b.need) - Number(!!a.need) || Number(!!b.need?.last) - Number(!!a.need?.last) ||
		b.o.ducats - a.o.ducats || (b.price ?? 0) - (a.price ?? 0)
	);
	const unsure = rows[0]?.tier === 2 ? [] : rows.filter((r) => r.price === null).map((r) => r.o.name);
	return { list: rows.map((r) => ({ ...r.o, reason: r.reason, price: r.price })), unsure };
}
