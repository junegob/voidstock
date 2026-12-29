import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { useDatabase, type Query } from '../src/lib/server/db.ts';
import type { GameData } from '../src/lib/types.ts';

/** A real Postgres in memory, with the real migrations. */
export async function startDatabase() {
	const db = await PGlite.create();
	for (const f of readdirSync('migrations').sort()) await db.exec(readFileSync(`migrations/${f}`, 'utf8'));
	const query: Query = async (text, values) => (await db.query(text, values as unknown[])).rows as never;
	useDatabase({ query, transaction: (work) => db.transaction((tx) => work(async (text, values) => (await tx.query(text, values as unknown[])).rows as never)) });
	const account = async () => (await query<{ id: string }>('INSERT INTO accounts DEFAULT VALUES RETURNING id'))[0].id;
	return { db, query, account };
}
const part = (id: string, n = 1) => ({ id, slug: id, name: `Fang Prime ${id}`, short: id, ducats: 45, n });
export const game: GameData = {
	primes: [
		{ id: 'fang-set', slug: 'fang_prime_set', ref: '/fang', name: 'Fang Prime', image: null, kind: 'Melee', parts: [part('bp'), part('blade', 2)] },
		{ id: 'lex-set', slug: 'lex_prime_set', ref: '/lex', name: 'Lex Prime', image: null, kind: 'Secondary', parts: [part('barrel')] }
	],
	extras: [{ id: 'flow', slug: 'primed_flow', name: 'Primed Flow', kind: 'Mods', type: 'Warframe', rarity: 'Legendary', image: null, max: 10 }, { id: 'mercy', slug: 'swift_mercy', name: 'Swift Mercy', kind: 'Mods', type: 'Parazon', rarity: 'Common', image: null, max: 0 }],
	relics: [{ name: 'Axi A1', vaulted: true, rewards: [{ id: 'blade', chance: 11 }], places: [] }],
	craftables: [{ ref: '/fang', name: 'Fang Prime', kind: 'Melee', mr: 2, credits: 15000, hours: 12, needs: [{ ref: '/cell', name: 'Orokin Cell', n: 2 }] },
		{ ref: '/rhino', name: 'Rhino', kind: 'Warframes', mr: 0, credits: 0, hours: 72, needs: [], pieces: [{ id: '/rhino-bp', name: 'Blueprint', n: 1 }, { id: '/rhino-chassis', name: 'Chassis', n: 1 }] }],
	weapons: [], stats: [], missions: ['E1', 'E2'].map((id) => ({ id, name: id, planet: 'Earth', type: 'Capture', points: 16 }))
};
