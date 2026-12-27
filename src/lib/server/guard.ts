import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';

/** The account, or off to the login page and back here afterwards. */
export function needAccount(locals: App.Locals, url: URL): string {
	if (!locals.account) redirect(303, `${resolve('/account')}?to=${encodeURIComponent(url.pathname + url.search)}`);
	return locals.account;
}
