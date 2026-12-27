import { completion } from '#lib/stock.ts';
import { getGame } from '#lib/server/catalog.ts';
import { providers } from '#lib/server/oauth.ts';
import { getStock } from '#lib/server/overview.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals: { account } }) => {
	if (!account) return { logins: providers(), mine: null };
	const { rows, sales, owned, progress, settings } = await getStock(account);
	const free = rows.filter((r) => r.free > 0);
	const sell = free.filter((r) => r.advice === 'sell');
	const primes = getGame().primes;
	return {
		logins: [],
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
			best: sell.sort((a, b) => b.price!.suggested! - a.price!.suggested!).slice(0, 6),
			ready: primes.filter((p) => { const c = progress[p.ref]; return completion(p, owned).sets > 0 && !c?.crafted && !c?.mastered; }).slice(0, 6).map((p) => ({ slug: p.slug, name: p.name, image: p.image }))
		}
	};
}) satisfies PageServerLoad;
