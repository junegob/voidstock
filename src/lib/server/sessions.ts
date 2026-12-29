import { createHash, randomBytes } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { query, transaction } from './db.ts';

const COOKIE = 'voidstock_session';
const HALF_YEAR = 180 * 86_400;
const DAY = 86_400_000;
export const COOKIE_PATH = '/voidstock'; // the same as `paths.base` in vite.config.ts

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export const cookieOptions = (event: RequestEvent, maxAge = HALF_YEAR) => ({
	path: COOKIE_PATH,
	httpOnly: true,
	secure: event.url.protocol === 'https:',
	sameSite: 'lax' as const,
	maxAge
});

/** Reads the login cookie. Called once per request, from the server hook. */
export async function readSession(event: RequestEvent): Promise<{ account: string; name: string | null } | null> {
	const token = event.cookies.get(COOKIE);
	if (!token) return null;
	const id = hash(token);
	const [session] = await query<{ last_seen_at: Date; account_id: string; name: string | null }>(
		"SELECT s.last_seen_at, s.account_id, a.name FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id_hash = $1 AND s.last_seen_at > now() - interval '180 days'",
		[id]
	);
	if (!session) return null;
	if (Date.now() - new Date(session.last_seen_at).getTime() > DAY) {
		await query('UPDATE sessions SET last_seen_at = now() WHERE id_hash = $1', [id]);
		await query('UPDATE accounts SET last_seen_at = now() WHERE id = $1', [session.account_id]);
		event.cookies.set(COOKIE, token, cookieOptions(event));
	}
	return { account: session.account_id, name: session.name };
}

/** Everything but the provider is encrypted, see seal.ts. */
export interface Identity { provider: 'discord' | 'google'; subject: string; name: string | null }
export type LoginResult = 'done' | 'taken' | 'different' | 'full';

/** 0 means no limit. */
const maxAccounts = () => Number(process.env.MAX_ACCOUNTS ?? 0);

/**
 * Finds or makes the account of someone at Discord or Google. Someone who is logged in already
 * connects a second way to log in instead: it can be `taken` by another account, or `different`
 * from the one of that site that is connected.
 */
export async function accountFor(who: Identity, current: string | null): Promise<{ result: LoginResult; account: string | null }> {
	return transaction(async (query) => {
		// New accounts wait for each other, so that the limit holds and nobody gets two.
		await query('SELECT pg_advisory_xact_lock(714002)');
		const [known] = await query<{ account_id: string }>('SELECT account_id FROM identities WHERE provider = $1 AND subject = $2', [who.provider, who.subject]);
		if (known) {
			if (current && known.account_id !== current) return { result: 'taken', account: current };
			await query('UPDATE identities SET name = $3 WHERE provider = $1 AND subject = $2', [who.provider, who.subject, who.name]);
			await query('UPDATE accounts SET last_seen_at = now() WHERE id = $1', [known.account_id]);
			return { result: 'done', account: known.account_id };
		}
		let account = current;
		if (!account) {
			const limit = maxAccounts();
			const [{ n }] = await query<{ n: number }>('SELECT count(*)::int AS n FROM accounts');
			if (limit && n >= limit) return { result: 'full', account: null };
			account = (await query<{ id: string }>('INSERT INTO accounts DEFAULT VALUES RETURNING id'))[0].id;
		}
		const added = await query(
			'INSERT INTO identities (provider, subject, account_id, name) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING 1',
			[who.provider, who.subject, account, who.name]
		);
		return { result: added.length ? 'done' : 'different', account };
	});
}

export async function logIn(event: RequestEvent, who: Identity): Promise<LoginResult> {
	const current = event.locals.account;
	const { result, account } = await accountFor(who, current);
	if (result === 'done' && !current) {
		const token = randomBytes(32).toString('base64url');
		await query('INSERT INTO sessions (id_hash, account_id) VALUES ($1, $2)', [hash(token), account]);
		event.cookies.set(COOKIE, token, cookieOptions(event));
	}
	return result;
}

export async function logOut(event: RequestEvent) {
	const token = event.cookies.get(COOKIE);
	if (token) await query('DELETE FROM sessions WHERE id_hash = $1', [hash(token)]);
	event.cookies.delete(COOKIE, { path: COOKIE_PATH });
	event.locals.account = null;
	event.locals.name = null;
}

/** Accounts unused for two years, and logins unused for half a year. */
export async function purge() {
	await query("DELETE FROM accounts WHERE last_seen_at < now() - interval '2 years'");
	await query("DELETE FROM sessions WHERE last_seen_at < now() - interval '180 days'");
}
