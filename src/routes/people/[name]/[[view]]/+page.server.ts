import { error } from '@sveltejs/kit';
import { itemIn } from '#lib/items.ts';
import { together } from '#lib/together.ts';
import { viewsOf } from '#lib/views.ts';
import { getGame } from '#lib/server/catalog.ts';
import { gameLists } from '#lib/server/lists.ts';
import { goalsOf } from '#lib/server/overview.ts';
import { findPerson, openGoals, readPerson } from '#lib/server/people.ts';
import { getMissions, getParts, getProgress, getRelics } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

/** Public profiles open without a login, for whoever has the link. Search engines are asked to leave them out. */
export const load = (async ({ locals, params, setHeaders, untrack }) => {
	setHeaders({ 'x-robots-tag': 'noindex, nofollow' });
	const account = untrack(() => locals.account);
	const person = await findPerson(account, params.name);
	if (!person) error(404, 'There is no public profile with this name.');
	// All pages of a profile come at once, so changing between them loads nothing.
	const view = untrack(() => params.view);
	if (view && !viewsOf(person.shown).some((v) => v.id === view)) error(404, 'This profile does not show that.');
	const game = getGame();
	const { parts, gear, relics, ranks, missions, progress, goals, rivens, sales } = await readPerson(account, person.id);
	const mine = person.id === account;
	let match = null;
	if (account && !mine) {
		const [parts2, relics2, missions2, progress2] = await Promise.all([getParts(account), getRelics(account), getMissions(account), getProgress(account)]);
		match = together(game, { parts: parts2, relics: relics2, missions: missions2, goals: openGoals(progress2) }, { parts, relics, missions, goals });
	}
	const used = new Set(rivens.map((r) => r.weapon));
	const counted = person.shown.includes('inventory');
	return {
		person: { name: person.name, public: person.public, shown: person.shown }, mine, match,
		lists: { ...gameLists(game), parts, gear, relics, ranks, done: missions, progress },
		rivens, weapons: game.weapons.filter((w) => used.has(w.slug)), stats: game.stats,
		// How much of a goal is there says something about the inventory.
		goals: goalsOf(game, parts, gear, Object.fromEntries(goals.map((ref) => [ref, { crafted: false, mastered: false, goal: true }]))).map((g) => (counted ? g : { ...g, parts: null })),
		sales: sales.flatMap(({ item: key, name, ...s }) => {
			const item = key ? itemIn(game, key) : null;
			return key && !item ? [] : [{ ...s, name: item?.name ?? name!, image: item?.image ?? null }];
		})
	};
}) satisfies PageServerLoad;
