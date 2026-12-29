import { error, redirect } from '@sveltejs/kit';
import { isList, listUrl } from '#lib/lists.ts';
import type { PageServerLoad } from './$types';

/** The checklist became Inventory and Progress. Old links and bookmarks still work. */
export const load: PageServerLoad = ({ params }) => {
	const list = params.list ?? 'primes';
	if (!isList(list)) error(404, 'There is no such list.');
	redirect(308, listUrl(list));
};
