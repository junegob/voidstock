import { getGame, pricesOf } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getParts, getProgress, getRelics, getRelicUse, getSales, getSettings } from '#lib/server/store.ts';
import { neededParts } from '#lib/rewards.ts';
import { copiesOnSale } from '#lib/stock.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { primes, relics } = getGame();
	const [owned, progress, mine, used, sales, settings] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getRelicUse(account), getSales(account), getSettings(account)]);
	const onSale = copiesOnSale(sales, primes);
	const parts = new Map(primes.flatMap((p) => p.parts.map((x) => [x.id, { id: x.id, name: x.name, ducats: x.ducats, image: p.image }] as const)));
	const pool = relics.filter((r) => mine[r.name]).flatMap((r) => r.rewards.map((x) => x.id)).filter((id) => parts.has(id));
	return {
		prices: pricesOf([...new Set(pool)]),
		threshold: settings.threshold,
		parts: [...parts.values()],
		needed: neededParts(primes, Object.fromEntries(Object.entries(owned).map(([id, n]) => [id, n - (onSale[id] ?? 0)])), progress),
		owned: Object.fromEntries(Object.entries(owned).filter(([id]) => parts.has(id))),
		// The ones in use first, then the biggest piles.
		relics: relics.map((r) => ({ name: r.name, owned: mine[r.name] ?? 0, used: used[r.name] ?? 0, rewards: [...r.rewards].sort((a, b) => b.chance - a.chance).filter((x) => parts.has(x.id)) }))
			.sort((a, b) => b.used - a.used || b.owned - a.owned)
	};
}) satisfies PageServerLoad;
