// Which relic to open and which reward to take. Pure, like stock.ts.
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

export interface OwnedRelic { name: string; rewards: { id: string; chance: number }[] }
export interface Suggested { name: string; reason: string }

/**
 * Which relics to open next: the best chance for what a goal is missing, then the most platinum on
 * average, then parts for uncrafted sets, then ducats. Chances are those of an intact relic.
 * Parts below the limit for selling count as no platinum, because they would not be sold.
 * `unsure` says that prices are missing which could change the answer.
 */
export function suggestRelics(relics: OwnedRelic[], parts: Map<string, Offered>, needed: Record<string, NeededFor>, prices: Record<string, Price | null | undefined>, threshold: number, count = 3): { list: Suggested[]; unsure: boolean } {
	const total = (list: { chance: number }[]) => list.reduce((n, x) => n + x.chance, 0);
	const percent = (n: number) => (n < 1 ? 'Under 1%' : `${Math.min(100, Math.round(n))}%`);
	const rows = relics.filter((r) => r.rewards.length).map((r) => {
		const rewards = r.rewards.map((x) => ({ ...x, ...parts.get(x.id)!, need: needed[x.id], price: prices[x.id]?.suggested ?? null }));
		const goals = rewards.filter((x) => x.need?.goal);
		const needs = rewards.filter((x) => x.need);
		const sells = rewards.filter((x) => advise(x.price, threshold) === 'sell').sort((a, b) => b.price! - a.price!);
		const platinum = sells.reduce((n, x) => n + (x.chance / 100) * x.price!, 0);
		const ducats = rewards.reduce((n, x) => n + (x.chance / 100) * x.ducats, 0);
		const reason = goals.length === 1 ? `${percent(goals[0].chance)} for ${goals[0].name}, ${goals[0].need.last ? 'the last part' : 'missing'} for your goal ${goals[0].need.set}`
			: goals.length ? `${percent(total(goals))} for one of ${goals.length} parts your goals need`
			: sells.length ? `${platinum < 1 ? 'Under 1 p' : `About ${Math.round(platinum)} p`} on average, up to ${sells[0].price} p for ${sells[0].name}`
			: needs.length ? `${percent(total(needs))} for ${needs.length === 1 ? `${needs[0].name}, which` : `one of ${needs.length} parts`} you still need`
			: `About ${Math.round(ducats)} ducats on average`;
		return { name: r.name, reason, goal: total(goals), platinum, needs: total(needs), ducats, unpriced: rewards.some((x) => x.price === null && !prices[x.id]) };
	});
	rows.sort((a, b) => b.goal - a.goal || b.platinum - a.platinum || b.needs - a.needs || b.ducats - a.ducats);
	const list = rows.slice(0, count);
	return { list: list.map(({ name, reason }) => ({ name, reason })), unsure: list.some((r) => !r.goal) && rows.some((r) => !r.goal && r.unpriced) };
}
