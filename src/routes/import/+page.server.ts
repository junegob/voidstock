import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getGear, getParts, getProgress, getRelics, getSettings } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const { primes, craftables, relics } = getGame();
	const [parts, progress, owned, settings, gear] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getSettings(account), getGear(account)]);
	return {
		primes, parts, progress, gear, relics: owned, imported: settings.imported,
		items: craftables.map(({ ref, name, kind, helminth }) => ({ ref, name, kind, helminth: !!helminth })),
		blueprints: craftables.filter((c) => c.pieces).map(({ ref, name, kind, pieces }) => ({ ref, name, kind, parts: pieces! })),
		relicNames: relics.map((r) => ({ name: r.name, vaulted: r.vaulted }))
	};
}) satisfies PageServerLoad;
