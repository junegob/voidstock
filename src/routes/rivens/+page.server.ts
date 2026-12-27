import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getRivens } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const { weapons, stats } = getGame();
	return { rivens: await getRivens(needAccount(locals, url)), weapons: weapons.map(({ slug, name, cls }) => ({ slug, name, cls })), stats };
}) satisfies PageServerLoad;
