import pg from 'pg';

export type Query = <T = Record<string, unknown>>(text: string, values?: unknown[]) => Promise<T[]>;
export interface Database {
	query: Query;
	transaction: <T>(work: (query: Query) => Promise<T>) => Promise<T>;
}

let pool: pg.Pool | undefined;
function getPool() {
	if (!pool) {
		if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
		pool = new pg.Pool({
			connectionString: process.env.DATABASE_URL,
			max: Number(process.env.DB_POOL_MAX ?? 5),
			connectionTimeoutMillis: 5000
		});
		pool.on('error', (e) => console.error('Database connection lost:', e.message));
	}
	return pool;
}

const postgres: Database = {
	query: async (text, values) => (await getPool().query(text, values)).rows,
	async transaction(work) {
		const client = await getPool().connect();
		try {
			await client.query('BEGIN');
			const result = await work(async (text, values) => (await client.query(text, values)).rows);
			await client.query('COMMIT');
			return result;
		} catch (error) {
			await client.query('ROLLBACK').catch(() => {});
			throw error;
		} finally {
			client.release();
		}
	}
};

let database = postgres;
/** The tests put an in-memory Postgres here. */
export const useDatabase = (other: Database) => void (database = other);

export const query: Query = (text, values) => database.query(text, values);
export const transaction: Database['transaction'] = (work) => database.transaction(work);
