import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getParts, getProgress, getRelics, getSettings } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { primes, craftables, relics } = getGame();
	const [parts, progress, owned, settings] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getSettings(account)]);
	return {
		primes, parts, progress, relics: owned, imported: settings.imported,
		items: craftables.map(({ ref, name, kind, helminth }) => ({ ref, name, kind, helminth: !!helminth })),
		relicNames: relics.map((r) => ({ name: r.name, vaulted: r.vaulted }))
	};
}) satisfies PageServerLoad;
