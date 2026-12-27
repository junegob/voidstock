import type { RequestEvent } from '@sveltejs/kit';
import { COOKIE_PATH } from './sessions.ts';

/** Holds what belongs to one login attempt, for ten minutes. */
export const LOGIN_COOKIE = 'voidstock_login';
/** This exact address has to be entered at Discord and Google. */
export const callbackUrl = (event: RequestEvent, provider: string) => `${event.url.origin}${COOKIE_PATH}/account/login/${provider}/callback`;

/** Where to go after logging in: only to our own pages, never to another site. */
export function safeReturn(to: string, origin: string): string | null {
	try {
		const url = new URL(to, origin);
		return to.startsWith('/') && url.origin === origin && (url.pathname + '/').startsWith(COOKIE_PATH + '/') ? url.pathname + url.search + url.hash : null;
	} catch {
		return null;
	}
}

/** Only used in memory, to limit attempts. */
export function clientAddress(event: RequestEvent) {
	try {
		return event.getClientAddress();
	} catch {
		return 'unknown';
	}
}
