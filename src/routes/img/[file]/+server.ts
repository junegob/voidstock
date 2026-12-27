import { error } from '@sveltejs/kit';
import { picture } from '#lib/server/catalog.ts';
import type { RequestHandler } from './$types';

/** Pictures come through our server, so that warframe.market does not see who is looking. */
export const GET: RequestHandler = async ({ params }) => {
	const found = await picture(params.file).catch(() => null);
	if (!found) error(404, 'There is no picture.');
	return new Response(new Uint8Array(found.bytes), { headers: { 'content-type': found.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
};
