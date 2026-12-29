import { error } from '@sveltejs/kit';
import { together } from '#lib/together.ts';
import { getGame } from '#lib/server/catalog.ts';
import { findPerson, openGoals, readPerson } from '#lib/server/people.ts';
import { getMissions, getParts, getProgress, getRelics } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

/** Public profiles open without a login, for whoever has the link. Search engines are asked to leave them out. */
export const load = (async ({ locals: { account }, params, setHeaders }) => {
	setHeaders({ 'x-robots-tag': 'noindex, nofollow' });
	const person = await findPerson(account, params.name);
	if (!person) error(404, 'There is no public profile with this name.');
	const game = getGame();
	const { profile, known } = await readPerson(account, person, game);
	const mine = person.id === account;
	let match = null;
	if (account && !mine) {
		const [parts, relics, missions, progress] = await Promise.all([getParts(account), getRelics(account), getMissions(account), getProgress(account)]);
		match = together(game, { parts, relics, missions, goals: openGoals(progress) }, known);
	}
	return { person: { name: person.name, public: person.public, shown: person.shown }, mine, profile, match };
}) satisfies PageServerLoad;
