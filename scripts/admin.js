// For the operator, inside the pod: node scripts/admin.js list | delete-account <id>
import pg from 'pg';
const [, , command, id] = process.argv;
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
	if (command === 'list') {
		// Counts only. Nobody needs to look into someone's collection.
		const { rows } = await client.query(`SELECT a.id, a.created_at::date::text AS created, a.last_seen_at::date::text AS seen,
			(SELECT string_agg(provider, '+') FROM identities i WHERE i.account_id = a.id) AS login,
			(SELECT count(*)::int FROM parts p WHERE p.account_id = a.id) AS parts, (SELECT count(*)::int FROM trades t WHERE t.account_id = a.id) AS trades
			FROM accounts a ORDER BY a.created_at`);
		console.table(rows);
	} else if (command === 'delete-account' && /^[0-9a-f-]{36}$/.test(id ?? '')) {
		const { rowCount } = await client.query('DELETE FROM accounts WHERE id = $1', [id]);
		console.log(rowCount ? 'Deleted, with everything in it.' : 'There is no such account.');
	} else {
		console.error('Usage: node scripts/admin.js list | delete-account <id>');
		process.exitCode = 1;
	}
} finally {
	await client.end();
}
