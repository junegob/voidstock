import { error } from '@sveltejs/kit';
import { isList } from '#lib/lists.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getGear, getParts, getProgress, getRanks, getRelics, getSettings } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, params, untrack, url }) => {
	// All lists come at once, so changing between them loads nothing.
	const account = untrack(() => needAccount(locals, url));
	if (untrack(() => params.list && !isList(params.list))) error(404, 'There is no such list.');
	const { primes, craftables, relics } = getGame();
	const [parts, progress, owned, settings, gear, ranks] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getSettings(account), getGear(account), getRanks(account)]);
	return {
		primes, parts, progress, gear, ranks, relics: owned, imported: settings.imported,
		items: craftables.map(({ ref, name, kind, helminth, forty, points, image }) => ({ ref, name, kind, points, image: image ?? null, helminth: !!helminth, forty: !!forty })),
		blueprints: craftables.filter((c) => c.pieces).map(({ ref, name, kind, pieces }) => ({ ref, name, kind, parts: pieces! })),
		relicNames: relics.map((r) => ({ name: r.name, vaulted: r.vaulted }))
	};
}) satisfies PageServerLoad;
