import { json } from '@sveltejs/kit';
import { advise, fit, grade, problemWith, type EnteredStat } from '#lib/riven.ts';
import { estimateRiven, freshPrice, FRESH, FRESH_FOR_LISTS, getGame, isKnownItem, pricesOf, publicListings, wantPrices } from '#lib/server/catalog.ts';
import { countAttempt, isBlocked } from '#lib/server/limits.ts';
import * as store from '#lib/server/store.ts';
import type { RequestHandler } from './$types';

type Body = Record<string, unknown>;
type Work = (account: string, body: Body) => Promise<unknown>;
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const number = (v: unknown) => (typeof v === 'number' ? v : NaN);
const today = () => new Date().toISOString().slice(0, 10);

/** So that one person cannot fill the queue everyone shares. */
function limit(account: string, what: string, max: number, windowMs: number) {
	const key = `${what}:${account}`;
	if (isBlocked(key, max)) throw new store.Refused('That was a lot at once. Wait a moment.', 'limit');
	countAttempt(key, windowMs);
}
function readRiven(b: Body) {
	const game = getGame();
	const weapon = game.weapons.find((w) => w.slug === b.weapon);
	if (!weapon) throw new store.Refused('Choose a weapon from the list.');
	const stats: EnteredStat[] = (Array.isArray(b.stats) ? b.stats.slice(0, 5) : []).map((s) => ({ slug: text(s?.slug), value: number(s?.value), curse: s?.curse === true }));
	const riven = { cls: weapon.cls, rank: number(b.rank), stats };
	const problem = problemWith(riven, game.stats);
	if (problem) throw new store.Refused(problem);
	return { weapon, riven, rolls: number(b.rolls) };
}

const actions: Record<string, Work> = {
	save: (a, b) => store.saveChanges(a, { parts: b.parts, relics: b.relics, resources: b.resources, gear: b.gear, ranks: b.ranks, missions: b.missions, progress: b.progress } as store.Changes, getGame()),
	imported: (a) => store.finishImport(a),
	prices: async (a, b) => {
		limit(a, 'prices', 60, 60_000);
		const ids = (Array.isArray(b.ids) ? b.ids : []).filter((id): id is string => typeof id === 'string' && isKnownItem(id)).slice(0, 700);
		// Rewards of a relic have to be chosen within seconds, so those few go first.
		const now = b.now === true && ids.length <= 12;
		const waiting = wantPrices(ids, now || b.sales === true ? FRESH : FRESH_FOR_LISTS, now);
		return { prices: pricesOf(ids), waiting };
	},
	price: async (a, b) => {
		limit(a, 'price', 30, 60_000);
		return { price: isKnownItem(text(b.item)) ? await freshPrice(text(b.item)) : null };
	},
	sell: (a, b) => store.markForSale(a, { item: text(b.item), quantity: number(b.quantity), price: number(b.price), sure: b.sure === true }, getGame()),
	reprice: (a, b) => store.changePrice(a, text(b.id), number(b.price)),
	withdraw: (a, b) => store.withdrawSale(a, text(b.id)),
	sold: async (a, b) => ({ trade: await store.markSold(a, text(b.id), number(b.quantity), text(b.date) || today(), getGame()) }),
	trade: async (a, b) => ({ trade: await store.addTrade(a, { kind: b.kind as 'buy', item: text(b.item) || null, name: text(b.name), quantity: number(b.quantity), platinum: number(b.platinum), date: text(b.date), notes: text(b.notes), move: b.move === true }, getGame()) }),
	notes: (a, b) => store.changeNotes(a, text(b.id), text(b.notes)),
	undo: (a, b) => store.undoTrade(a, text(b.id), getGame()),
	open: (a, b) => store.openRelic(a, text(b.relic), text(b.item) || null, getGame()),
	close: (a, b) => store.closeRelic(a, text(b.relic), text(b.item) || null, b.used === true, getGame()),
	craft: (a, b) => store.craft(a, text(b.ref), { take: b.take === true, preview: b.preview === true }, getGame()),
	settings: (a, b) => {
		// A link to the profile is fine too.
		const name = text(b.marketName).trim().replace(/^https?:\/\/(www\.)?warframe\.market\/(\w\w\/)?profile\//, '').replace(/[/?#].*$/, '').toLowerCase();
		return store.saveSettings(a, number(b.threshold), name || null);
	},
	listings: async (a) => {
		limit(a, 'listings', 10, 60_000);
		const { marketName } = await store.getSettings(a);
		return { listings: marketName ? await publicListings(marketName) : null };
	},
	rate: async (_, b) => {
		const { weapon, riven, rolls } = readRiven(b);
		const names = (slug: string) => getGame().stats.find((s) => s.slug === slug)?.name ?? slug;
		return { grades: grade(riven), fits: riven.stats.map((s) => fit(s.slug, riven.cls, weapon.best)), advice: advise(riven, rolls, weapon.best, names), best: weapon.best };
	},
	riven: async (a, b) => {
		const { weapon, riven, rolls } = readRiven(b);
		return { id: await store.saveRiven(a, text(b.id) || null, { weapon: weapon.slug, rank: riven.rank, rolls, stats: riven.stats }) };
	},
	'riven-delete': (a, b) => store.deleteRiven(a, text(b.id)),
	estimate: async (a, b) => {
		limit(a, 'estimate', 10, 10 * 60_000);
		const { weapon, riven, rolls } = readRiven(b);
		return estimateRiven(weapon, riven.stats.filter((s) => !s.curse).map((s) => s.slug), rolls);
	}
};

export const POST: RequestHandler = async ({ locals: { account }, params, request }) => {
	const answer = (status: number, body: unknown) => json(body ?? {}, { status, headers: { 'cache-control': 'private, no-store' } });
	const work = Object.hasOwn(actions, params.action) ? actions[params.action] : null;
	if (!work) return answer(404, { message: 'There is nothing here.' });
	if (!account) return answer(401, { message: 'You are logged out. Log in again.' });
	if (!request.headers.get('content-type')?.startsWith('application/json')) return answer(415, { message: 'Send JSON.' });
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== 'object' || Array.isArray(body)) return answer(400, { message: 'Send JSON.' });
	try {
		const result = await work(account, body as Body);
		return answer(200, result && typeof result === 'object' && !Array.isArray(result) ? result : {});
	} catch (e) {
		if (e instanceof store.Refused) return answer(e.reason === 'limit' ? 429 : e.reason === 'missing' ? 404 : 400, { message: e.message, reason: e.reason });
		console.error(`${params.action} failed:`, (e as Error).message);
		return answer(500, { message: 'That did not work. Try again.' });
	}
};
