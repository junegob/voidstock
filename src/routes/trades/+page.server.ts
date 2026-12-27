import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getTrades } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const trades = await getTrades(needAccount(locals, url));
	return { trades, items: getGame().primes.flatMap((p) => [{ id: p.id, name: `${p.name} Set` }, ...p.parts.map((x) => ({ id: x.id, name: x.name }))]) };
}) satisfies PageServerLoad;
