import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { NAME } from '#lib/names.ts';
import { query } from '#lib/server/db.ts';
import { needAccount } from '#lib/server/guard.ts';
import { safeReturn } from '#lib/server/login.ts';
import { unseal } from '#lib/server/seal.ts';
import type { PageServerLoad } from './$types';

/** The first thing people are asked, see hooks.server.ts. */
export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const to = safeReturn(url.searchParams.get('to') ?? '', url.origin) ?? resolve('/');
	if (locals.name) redirect(303, to);
	const [login] = await query<{ name: string }>('SELECT name FROM identities WHERE account_id = $1 AND name IS NOT NULL LIMIT 1', [account]);
	const known = login ? (unseal(login.name) ?? '') : '';
	return { to, idea: NAME.test(known) ? known : '' };
}) satisfies PageServerLoad;
