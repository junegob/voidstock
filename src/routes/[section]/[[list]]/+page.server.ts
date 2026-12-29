import { error } from '@sveltejs/kit';
import { listAt } from '#lib/lists.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { gameLists } from '#lib/server/lists.ts';
import { getGear, getParts, getProgress, getMissions, getRanks, getRelics, getSettings } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, params, untrack, url }) => {
	// All lists come at once, so changing between them loads nothing.
	if (untrack(() => !listAt(params.section, params.list))) error(404, 'There is no such page.');
	const account = untrack(() => needAccount(locals, url));
	const [parts, progress, owned, settings, gear, ranks, done] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getSettings(account), getGear(account), getRanks(account), getMissions(account)]);
	return { ...gameLists(getGame()), parts, progress, gear, ranks, done, relics: owned, imported: settings.imported };
}) satisfies PageServerLoad;
