import { getGame, priceOf } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getStock } from '#lib/server/overview.ts';
import { availableCopies, copiesOnSale, protectedCopies } from '#lib/stock.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { rows, extras, sales, settings, owned, progress } = await getStock(account);
	const { primes, extras: known = [] } = getGame();
	const free = availableCopies(owned, copiesOnSale(sales, primes), protectedCopies(primes, owned, progress));
	// Whole sets that are free are often worth more than their parts.
	const sets = primes.flatMap((p) => {
		const n = Math.min(...p.parts.map((x) => Math.floor((free[x.id] ?? 0) / x.n)));
		return n > 0 ? [{ kind: 'Prime parts' as const, id: p.id, slug: p.slug, name: `${p.name} Set`, image: p.image, free: n, price: priceOf(p.id) }] : [];
	});
	const contents = Object.fromEntries(primes.filter((p) => sets.some((s) => s.id === p.id)).map((p) => [p.id, Object.fromEntries(p.parts.map((x) => [x.id, x.n]))]));
	const all: { id: string; slug: string; name: string; max?: number; arcane?: boolean }[] = primes.flatMap((p) => [{ id: p.id, slug: p.slug, name: `${p.name} Set` }, ...p.parts.map((x) => ({ id: x.id, slug: x.slug, name: x.name }))]).concat(known.filter((x) => !x.unlisted).map(({ id, slug, name, max, arcane }) => ({ id, slug, name, max, arcane })));
	return { rows: [...rows, ...extras], sales, sets, contents, all, threshold: settings.threshold, marketName: settings.marketName };
}) satisfies PageServerLoad;
