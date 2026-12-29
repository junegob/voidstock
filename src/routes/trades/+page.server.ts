import { itemIn } from '#lib/items.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getTrades } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const trades = await getTrades(needAccount(locals, url));
	const game = getGame();
	const { primes, craftables, extras = [] } = game;
	// Trades by hand only have a name.
	const images = new Map([...craftables.map((c) => [c.name, c.image] as const), ...primes.flatMap((p) => [`${p.name} Set`, ...p.parts.map((x) => x.name)].map((name) => [name, p.image] as const))]);
	return { trades: trades.map((t) => ({ ...t, image: (t.item && itemIn(game, t.item)?.image) || (images.get(t.name) ?? null) })), extras: extras.filter((x) => !x.unlisted).map(({ id, name, max, arcane }) => ({ id, name, max, arcane })), items: primes.flatMap((p) => [{ id: p.id, name: `${p.name} Set` }, ...p.parts.map((x) => ({ id: x.id, name: x.name }))]) };
}) satisfies PageServerLoad;
