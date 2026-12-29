import { error } from '@sveltejs/kit';
import { listAt } from '#lib/lists.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getGear, getParts, getProgress, getMissions, getRanks, getRelics, getSettings } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, params, untrack, url }) => {
	// All lists come at once, so changing between them loads nothing.
	if (untrack(() => !listAt(params.section, params.list))) error(404, 'There is no such page.');
	const account = untrack(() => needAccount(locals, url));
	const { primes, craftables, relics, missions = [], extras = [] } = getGame();
	const [parts, progress, owned, settings, gear, ranks, done] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getSettings(account), getGear(account), getRanks(account), getMissions(account)]);
	return {
		primes, parts, progress, gear, ranks, missions, done, relics: owned, imported: settings.imported,
		items: craftables.map(({ ref, name, kind, helminth, forty, points, image }) => ({ ref, name, kind, points, image: image ?? null, helminth: !!helminth, forty: !!forty })),
		blueprints: craftables.filter((c) => c.pieces).map(({ ref, name, kind, pieces }) => ({ ref, name, kind, parts: pieces! })),
		extras: extras.map(({ id, name, kind, arcane, type = 'Other', rarity = null, image, max, unlisted }) => ({ id, name, kind, arcane, type, rarity, image, max, unlisted })),
		relicNames: relics.map((r) => ({ name: r.name, vaulted: r.vaulted }))
	};
}) satisfies PageServerLoad;
