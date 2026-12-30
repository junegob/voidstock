// Runs the real migrations and then the production build, with stand-ins for every other site.
// Uses the Postgres in E2E_DATABASE_URL (must be empty), or else an in-memory one.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

/** @type {import('node:child_process').ChildProcess | undefined} */
let db;
if (process.env.E2E_DATABASE_URL) process.env.DATABASE_URL = process.env.E2E_DATABASE_URL;
else {
	db = spawn('node', ['scripts/dev-db.js', '54331'], { stdio: ['ignore', 'pipe', 'inherit'] });
	await once(/** @type {import('node:stream').Readable} */ (db.stdout), 'data');
	process.env.DATABASE_URL = 'postgres://postgres@127.0.0.1:54331/postgres';
	process.env.DB_POOL_MAX = '1'; // the stand-in mixes up simultaneous connections
}
if (spawnSync('node', ['scripts/migrate.js'], { stdio: 'inherit' }).status) process.exit(1);

const data = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkmPi/HgAEhAJ/wlseKgAAAABJRU5ErkJggg==', 'base64');
/** Cheap parts are worth 3 platinum, the others 20, and mods with a rank 90. Nobody sells what is called "... Handle". */
const price = (/** @type {string} */ slug, /** @type {string | null} */ rank) => (Number(rank) ? 90 : /handle/.test(slug) ? null : /blueprint/.test(slug) ? 3 : /set$/.test(slug) ? 60 : 20);

// Stands in for Discord, Google and warframe.market. The cookie `person` says who is at the browser.
/** @type {Map<string, { person: string, challenge: string, redirect: string }>} */
const codes = new Map();
const site = createServer(async (request, response) => {
	const url = new URL(request.url ?? '', 'http://localhost:4198');
	const [, provider, step, ...rest] = url.pathname.split('/');
	const answer = (/** @type {number} */ status, /** @type {unknown} */ body) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
	const market = (/** @type {unknown} */ body) => answer(200, { apiVersion: 'test', data: body, error: null });
	if (step === 'worldState.json') {
		const date = (/** @type {number} */ hours) => ({ $date: { $numberLong: String(Date.now() + hours * 3_600_000) } });
		return answer(200, { VoidTraders: [{ Activation: date(-1), Expiry: date(47), Node: 'PlutoHUB', Manifest: data.baro }] });
	}
	if (provider === 'data') return step === 'weekly.json' ? response.writeHead(200).end(data.weekly) : answer(200, data.files[step.replace('.json', '')] ?? []);
	if (provider === 'assets') return response.writeHead(200, { 'content-type': 'image/png' }).end(PNG);
	if (provider === 'v2') {
		if (!request.headers['user-agent']?.startsWith('Voidstock/')) return answer(403, {});
		if (step === 'items') return market(data.items);
		if (step === 'item') return market({ items: data.sets[rest[0]] });
		if (step === 'riven') return market(rest[0] === 'weapons' ? data.weapons : data.stats);
		if (step === 'orders' && rest[0] === 'user') return rest[1] === 'june' ? market([{ type: 'sell', platinum: 25, quantity: 1, itemId: data.items[0].id }, { type: 'sell', platinum: 88, quantity: 1, rank: 10, itemId: data.items.find((/** @type {{ slug: string }} */ i) => i.slug === 'primed_continuity').id }]) : answer(404, {});
		if (step === 'orders') { const p = price(rest[1], url.searchParams.get('rank')); return market({ sell: p ? [p, p + 1, p + 2].map((platinum) => ({ platinum, quantity: 1 })) : [], buy: [] }); }
	}
	if (provider === 'v1') return answer(200, { payload: { auctions: [100, 150, 200, 900].map((buyout_price) => ({ buyout_price, visible: true, closed: false })) } });
	if (step === 'authorize') {
		const get = (/** @type {string} */ name) => url.searchParams.get(name) ?? '';
		const person = /person=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1];
		const back = new URL(get('redirect_uri'));
		back.searchParams.set('state', get('state'));
		if (person) {
			const code = String(codes.size + 1);
			codes.set(code, { person, challenge: get('code_challenge'), redirect: get('redirect_uri') });
			back.searchParams.set('code', code);
		} else back.searchParams.set('error', 'access_denied');
		return response.writeHead(302, { location: back.href }).end();
	}
	if (step === 'token') {
		let body = '';
		for await (const part of request) body += part;
		const form = new URLSearchParams(body);
		const known = codes.get(form.get('code') ?? '');
		const proof = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
		if (!known || known.challenge !== proof || known.redirect !== form.get('redirect_uri') || form.get('client_secret') !== `${provider}-secret`) return answer(400, {});
		return answer(200, { access_token: known.person });
	}
	const person = request.headers.authorization?.replace('Bearer ', '');
	answer(200, provider === 'discord' ? { id: person, username: person } : { sub: person });
}).listen(4198);
const app = spawn('node', ['build'], { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM', 'exit']) process.on(signal, () => { app.kill(); db?.kill(); site.close(); if (signal !== 'exit') process.exit(); });
app.on('exit', () => process.exit());
