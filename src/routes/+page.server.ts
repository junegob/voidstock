import { completion, copiesOnSale, isCrafted } from '#lib/stock.ts';
import { getGame } from '#lib/server/catalog.ts';
import { providers } from '#lib/server/oauth.ts';
import { chartPoints, easiest, easyMastery, gist } from '#lib/mastery.ts';
import { getGear, getMissions, getRanks, getRelics, getResources } from '#lib/server/store.ts';
import { getStock, goalsOf } from '#lib/server/overview.ts';
import type { PageServerLoad } from './$types';

/** Each list of the overview is short. The pages behind them have the rest. */
const FEW = 4;

export const load = (async ({ locals: { account } }) => {
	if (!account) return { logins: providers(), mine: null, art: getGame().primes.filter((p) => p.kind === 'Warframe' && p.image).slice(-4).map((p) => p.image!) };
	const [{ rows, extras, sales, owned, progress, settings }, gear, ranks, missions, relics, resources] = await Promise.all([getStock(account), getGear(account), getRanks(account), getMissions(account), getRelics(account), getResources(account)]);
	const free = rows.filter((r) => r.free > 0);
	const sell = [...free, ...extras.filter((r) => r.free > 0)].filter((r) => r.advice === 'sell');
	const game = getGame();
	const { primes, craftables } = game;
	const onSale = copiesOnSale(sales, primes);
	const unsold = Object.fromEntries(Object.entries(owned).map(([id, n]) => [id, Math.max(0, n - (onSale[id] ?? 0))]));
	const ready = primes.filter((p) => completion(p, owned).sets > 0 && !isCrafted(progress[p.ref])).slice(0, FEW);
	const goals = goalsOf(game, owned, gear, progress).filter((g) => !g.done);
	const left = (g: (typeof goals)[number]) => (g.parts ? 1 - g.parts.have / g.parts.need : 1);
	const best = sell.sort((a, b) => b.price!.suggested! - a.price!.suggested!);
	const levelled = craftables.filter((c) => c.points);
	return {
		logins: [],
		// The most valuable things first, then anything else somebody has.
		art: [...new Set([...best, ...rows].flatMap((r) => r.image ?? []))].slice(0, 4),
		mine: {
			imported: settings.imported,
			threshold: settings.threshold,
			ids: [...rows, ...extras].map((r) => r.id),
			parts: rows.reduce((n, r) => n + r.owned, 0),
			ducats: free.filter((r) => r.advice === 'ducats').reduce((n, r) => n + r.ducats * r.free, 0),
			platinum: sell.reduce((n, r) => n + r.price!.suggested! * r.free, 0),
			unknown: free.filter((r) => r.advice === 'unknown').length,
			beaten: sales.filter((s) => s.better !== null),
			open: sales.length,
			complete: primes.filter((p) => completion(p, owned).sets > 0).length,
			best: best.slice(0, FEW),
			goals: goals.sort((a, b) => left(a) - left(b)).slice(0, FEW), moreGoals: Math.max(0, goals.length - FEW),
			easy: easiest(easyMastery(game, unsold, relics, resources, progress, gear, ranks, chartPoints(game.missions ?? [], missions)), FEW, new Set(ready.map((p) => p.ref)))
				.map(({ s, group }) => ({ ref: s.ref, name: s.name, image: s.image, points: s.points, text: group === 'level' ? 'Crafted, only needs levelling' : gist(s, group) })),
			crafted: { n: primes.filter((p) => isCrafted(progress[p.ref])).length, of: primes.length },
			mastered: { n: levelled.filter((c) => progress[c.ref]?.mastered).length, of: levelled.length },
			ready: ready.map((p) => ({ slug: p.slug, name: p.name, image: p.image }))
		}
	};
}) satisfies PageServerLoad;
