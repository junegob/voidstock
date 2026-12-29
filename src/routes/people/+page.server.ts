import { redirect } from '@sveltejs/kit';
import { needAccount } from '#lib/server/guard.ts';
import { findPerson } from '#lib/server/people.ts';
import { getSharing } from '#lib/server/store.ts';
import { viewUrl } from '#lib/views.ts';
import type { PageServerLoad } from './$types';

/** Only the whole name finds somebody. There are no lists and no suggestions. */
export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const search = (url.searchParams.get('name') ?? '').trim();
	const person = search ? await findPerson(account, search) : null;
	if (person) redirect(303, viewUrl(person.name));
	return { open: (await getSharing(account)).public, search };
}) satisfies PageServerLoad;
