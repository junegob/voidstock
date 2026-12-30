import { stockFor } from '#lib/baro.ts';
import { getBaro } from '#lib/server/baro.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getParts, getProgress, getRelics } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { visit, names, at } = getBaro();
	const now = Date.now();
	if (!visit || visit.end <= now) return { now, at, visit: null, stock: [] };
	const { start, end, place, offers } = visit;
	const [parts, relics, progress] = await Promise.all([getParts(account), getRelics(account), getProgress(account)]);
	return { now, at, visit: { start, end, place }, stock: start <= now ? stockFor(getGame(), offers, names, { parts, relics, progress }) : [] };
}) satisfies PageServerLoad;
