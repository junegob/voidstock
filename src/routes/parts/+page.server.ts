import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getStock } from '#lib/server/overview.ts';
import { getRelics } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { primes, relics } = getGame();
	const [{ owned, progress, rows, sales }, mine] = await Promise.all([getStock(account), getRelics(account)]);
	const open = primes.find((p) => p.slug === url.searchParams.get('set')) ?? null;
	const ids = new Set(open?.parts.map((p) => p.id));
	// Where each part can come from: the relics somebody has, the best chance first, and whether any can still be farmed.
	const inMine: Record<string, string[]> = {};
	for (const { x, r } of relics.filter((r) => mine[r.name]).flatMap((r) => r.rewards.map((x) => ({ x, r }))).sort((a, b) => b.x.chance - a.x.chance)) (inMine[x.id] ??= []).push(r.name);
	return {
		inMine, farmable: [...new Set(relics.filter((r) => !r.vaulted).flatMap((r) => r.rewards.map((x) => x.id)))],
		primes, owned, progress, sales: sales.map(({ item, quantity }) => ({ item, quantity })), open: open?.slug ?? null,
		prices: Object.fromEntries(rows.filter((r) => ids.has(r.id)).map((r) => [r.id, r.price])),
		sources: relics.flatMap((r) => r.rewards.filter((x) => ids.has(x.id)).map((x) => ({ part: x.id, relic: r.name, vaulted: r.vaulted, chance: x.chance, owned: mine[r.name] ?? 0 })))
			.sort((a, b) => b.owned - a.owned || Number(a.vaulted) - Number(b.vaulted) || b.chance - a.chance)
	};
}) satisfies PageServerLoad;
