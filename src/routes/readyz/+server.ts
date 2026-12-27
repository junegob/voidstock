import { query } from '#lib/server/db.ts';

export async function GET() {
	try {
		// Name the newest table, so that this version only gets visitors once its migration ran.
		await query('SELECT id FROM rivens LIMIT 1');
		return new Response('ok');
	} catch {
		return new Response('database not ready', { status: 503 });
	}
}
