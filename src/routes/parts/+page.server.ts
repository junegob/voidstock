import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

/** Prime sets moved under Farming. Old links and bookmarks still work. */
export const load: PageServerLoad = ({ url }) => redirect(308, resolve('/farm/sets') + url.search);
