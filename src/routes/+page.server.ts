import { completion, isCrafted } from '#lib/stock.ts';
import { getGame } from '#lib/server/catalog.ts';
import { providers } from '#lib/server/oauth.ts';
import { getStock } from '#lib/server/overview.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals: { account } }) => {
	if (!account) return { logins: providers(), mine: null, art: getGame().primes.filter((p) => p.kind === 'Warframe' && p.image).slice(-4).map((p) => p.image!) };
	const { rows, sales, owned, progress, settings } = await getStock(account);
	const free = rows.filter((r) => r.free > 0);
	const sell = free.filter((r) => r.advice === 'sell');
	const { primes, craftables } = getGame();
	const best = sell.sort((a, b) => b.price!.suggested! - a.price!.suggested!);
	const levelled = craftables.filter((c) => c.points);
	return {
		logins: [],
		// The most valuable things first, then anything else somebody has.
		art: [...new Set([...best, ...rows].flatMap((r) => r.image ?? []))].slice(0, 4),
		mine: {
			imported: settings.imported,
			threshold: settings.threshold,
			ids: rows.map((r) => r.id),
			parts: rows.reduce((n, r) => n + r.owned, 0),
			ducats: free.filter((r) => r.advice === 'ducats').reduce((n, r) => n + r.ducats * r.free, 0),
			platinum: sell.reduce((n, r) => n + r.price!.suggested! * r.free, 0),
			unknown: free.filter((r) => r.advice === 'unknown').length,
			beaten: sales.filter((s) => s.better !== null),
			open: sales.length,
			complete: primes.filter((p) => completion(p, owned).sets > 0).length,
			best: best.slice(0, 6),
			crafted: { n: primes.filter((p) => isCrafted(progress[p.ref])).length, of: primes.length },
			mastered: { n: levelled.filter((c) => progress[c.ref]?.mastered).length, of: levelled.length },
			ready: primes.filter((p) => { const c = progress[p.ref]; return completion(p, owned).sets > 0 && !c?.crafted && !c?.mastered; }).slice(0, 6).map((p) => ({ slug: p.slug, name: p.name, image: p.image }))
		}
	};
}) satisfies PageServerLoad;
