import { needAccount } from '#lib/server/guard.ts';
import { getStock } from '#lib/server/overview.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const { rows, settings } = await getStock(needAccount(locals, url));
	return { rows: rows.filter((r) => r.free > 0), threshold: settings.threshold };
}) satisfies PageServerLoad;
