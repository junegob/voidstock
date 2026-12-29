import { matchScore, together } from '#lib/together.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { everyone, openGoals } from '#lib/server/people.ts';
import { getMissions, getParts, getProgress, getRelics, getSharing } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const game = getGame();
	const [people, parts, relics, missions, progress, sharing] = await Promise.all([everyone(account, game), getParts(account), getRelics(account), getMissions(account), getProgress(account), getSharing(account)]);
	const me = { parts, relics, missions, goals: openGoals(progress) };
	return {
		open: sharing.public,
		people: people.map(({ name, shown, known }) => {
			const t = together(game, me, known);
			const parts = (list: typeof t.forMe) => new Set(list.map((x) => x.part)).size;
			return { name, shown, score: matchScore(t), forMe: parts(t.forMe), forThem: parts(t.forThem), goals: t.goals.length, relics: t.relics.length, missions: t.missions.length };
		}).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
	};
}) satisfies PageServerLoad;
