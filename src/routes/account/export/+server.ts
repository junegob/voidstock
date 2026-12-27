import { error } from '@sveltejs/kit';
import { unseal } from '#lib/server/seal.ts';
import { exportAccount } from '#lib/server/store.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals: { account } }) => {
	if (!account) error(401, 'Log in first.');
	return new Response(JSON.stringify(await exportAccount(account, unseal), null, '\t'), {
		headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="voidstock.json"', 'cache-control': 'private, no-store' }
	});
};
