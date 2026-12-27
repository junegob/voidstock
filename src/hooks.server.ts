import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { startCatalog } from '#lib/server/catalog.ts';
import { purge, readSession } from '#lib/server/sessions.ts';

export const init: ServerInit = async () => {
	const run = () => purge().catch((e) => console.error('Clean-up failed:', e.message));
	void run();
	setInterval(run, 86_400_000).unref();
	// The first deployment may start before the tables exist.
	const start = (): Promise<void> => startCatalog().catch((e) => {
		console.error('Loading the stored data failed:', e.message);
		setTimeout(start, 5000).unref();
	});
	void start();
};

export const handle: Handle = async ({ event, resolve }) => {
	// Another site can make a browser send requests with its cookies, but not hide where they come from.
	const { method } = event.request;
	if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && event.request.headers.get('origin') !== event.url.origin) {
		return new Response('This request came from another site.', { status: 403 });
	}
	const anonymous = event.route.id === '/healthz' || event.route.id === '/readyz' || event.route.id === '/img/[file]';
	event.locals.account = anonymous ? null : await readSession(event);
	const response = await resolve(event);
	if (!anonymous && !response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
	return response;
};
