import { listUrl } from '#lib/lists.ts';
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { countAttempt, isBlocked } from '#lib/server/limits.ts';
import { LOGIN_COOKIE, callbackUrl, clientAddress, safeReturn } from '#lib/server/login.ts';
import { finishLogin, isProvider } from '#lib/server/oauth.ts';
import { COOKIE_PATH, accountFor, logIn, type Identity } from '#lib/server/sessions.ts';
import { getSettings } from '#lib/server/store.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const { provider } = event.params;
	const { searchParams, origin } = event.url;
	event.setHeaders({ 'cache-control': 'no-store' });
	const back = (problem: string): never => redirect(303, `${resolve('/account')}?problem=${problem}`);

	let started: { provider?: string; state?: string; verifier?: string; to?: string } = {};
	try {
		started = JSON.parse(event.cookies.get(LOGIN_COOKIE) ?? '{}');
	} catch {
		// handled below
	}
	event.cookies.delete(LOGIN_COOKIE, { path: COOKIE_PATH });
	const code = searchParams.get('code');
	if (searchParams.has('error')) back('cancelled');
	// The state proves that this browser started this login.
	if (!isProvider(provider) || !code || !started.state || !started.verifier || started.provider !== provider || started.state !== searchParams.get('state')) return back('failed');
	const key = `login:${clientAddress(event)}`;
	if (isBlocked(key, 20)) return back('failed');
	countAttempt(key, 15 * 60_000);

	let identity: Identity;
	try {
		identity = await finishLogin(provider, callbackUrl(event, provider), code, started.verifier);
	} catch (e) {
		console.error('Login failed:', (e as Error).message);
		return back('failed');
	}
	const result = await logIn(event, identity);
	if (result !== 'done') return back(result);
	// New people start with the checklist.
	const { imported } = await getSettings((await accountFor(identity, event.locals.account)).account!);
	redirect(303, safeReturn(started.to ?? '', origin) ?? (imported ? resolve('/') : listUrl()));
};
