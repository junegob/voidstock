import { getGame, getGameAge } from '#lib/server/catalog.ts';
import type { LayoutServerLoad } from './$types';

export const load = (({ locals }) => ({
	signedIn: !!locals.account,
	ready: getGame().primes.length > 0,
	gameAt: getGameAge()
})) satisfies LayoutServerLoad;
