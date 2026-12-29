import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { query, transaction } from '#lib/server/db.ts';
import { safeReturn } from '#lib/server/login.ts';
import { canLogIn, providers } from '#lib/server/oauth.ts';
import { unseal } from '#lib/server/seal.ts';
import { logOut } from '#lib/server/sessions.ts';
import { deleteAccount, getSettings, getSharing, nameChangesLeft } from '#lib/server/store.ts';
import type { Actions, PageServerLoad } from './$types';

const PROBLEMS: Record<string, string> = {
	cancelled: 'The login was cancelled.',
	failed: 'That did not work. Try again.',
	taken: 'That login already belongs to another account. Delete the other account to connect it here.',
	different: 'You are logged in there as someone else than the one connected here. Nothing was changed.',
	full: 'New accounts are closed at the moment.'
};

export const load = (async ({ locals: { account, name }, url }) => {
	if (!canLogIn()) error(404, 'Logging in is not available yet.');
	const identities = account ? await query<{ provider: string; name: string | null }>('SELECT provider, name FROM identities WHERE account_id = $1', [account]) : [];
	return {
		logins: providers().map((p) => {
			const mine = identities.find((i) => i.provider === p.id);
			return { ...p, connected: !!mine, user: mine ? unseal(mine.name) : null };
		}),
		settings: account ? await getSettings(account) : null,
		sharing: account ? await getSharing(account) : null,
		name: name ?? '',
		changesLeft: account ? await nameChangesLeft(account) : 0,
		to: safeReturn(url.searchParams.get('to') ?? '', url.origin),
		problem: PROBLEMS[url.searchParams.get('problem') ?? ''] ?? null
	};
}) satisfies PageServerLoad;

export const actions = {
	logout: async (event) => {
		await logOut(event);
		redirect(303, resolve('/'));
	},
	disconnect: async ({ locals: { account }, request }) => {
		if (!account) return fail(401, { problem: 'Log in first.' });
		const provider = String((await request.formData()).get('provider'));
		const removed = await transaction(async (q) => {
			await q('SELECT 1 FROM accounts WHERE id = $1 FOR UPDATE', [account]);
			return q('DELETE FROM identities WHERE account_id = $1 AND provider = $2 AND (SELECT count(*) FROM identities WHERE account_id = $1) > 1 RETURNING 1', [account, provider]);
		});
		return removed.length ? { problem: null } : fail(409, { problem: 'This is your only way to log in.' });
	},
	delete: async (event) => {
		const { account } = event.locals;
		await logOut(event);
		if (account) await deleteAccount(account);
		redirect(303, resolve('/'));
	}
} satisfies Actions;
