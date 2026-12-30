// Game data and prices, shared by everyone. The database keeps the last copy, so that a restart
// or an outage of another site never leaves the pages empty.
import { resourceList } from '#lib/mastery.ts';
import { version } from '../../../package.json';
import { itemIn, keyOf } from '#lib/items.ts';
import { suggestPrice } from '#lib/stock.ts';
import type { GameData, Offer, Price, RivenWeapon } from '#lib/types.ts';
import { drawFramed, FLAT, symbolOf, type Picture } from './framed.ts';
import * as c from './compile.ts';
import { query } from './db.ts';
import { MarketQueue } from './queue.ts';

const env = process.env;
const MARKET = env.TEST_ONLY_MARKET_URL ?? 'https://api.warframe.market';
const ASSETS = env.TEST_ONLY_MARKET_URL ? `${MARKET}/assets/` : 'https://warframe.market/static/assets/';
export const WFCD = env.TEST_ONLY_DATA_URL ?? 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json';
/** Pictures of everything that is not only at warframe.market. */
const PICTURES = env.TEST_ONLY_MARKET_URL ? `${MARKET}/assets/` : 'https://cdn.warframestat.us/img/';
const RECIPES = env.TEST_ONLY_DATA_URL ? `${WFCD}/ExportRecipes.json` : 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/senpai/ExportRecipes.json';
const PLUS = env.TEST_ONLY_DATA_URL ? WFCD : 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/senpai';
const DROPS = env.TEST_ONLY_DATA_URL ? `${WFCD}/all.slim.json` : 'https://raw.githubusercontent.com/WFCD/warframe-drop-data/main/data/all.slim.json';
const WEEKLY = env.TEST_ONLY_DATA_URL ? `${WFCD}/weekly.json` : 'https://www-static.warframe.com/repos/weeklyRivensPC.json';
export const USER_AGENT = `Voidstock/${version} (+https://junegob.eu/voidstock; privacy@junegob.eu)`;

const MINUTE = 60_000;
const DAY = 86_400_000;
/** Raise this when compile.ts changes, so that stored game data is replaced right after an update. */
const GAME_SHAPE = 30;
export const FRESH = 10 * MINUTE;
/** The long list of parts does not need prices to the minute, and asking for all of them that often would be rude. */
export const FRESH_FOR_LISTS = 6 * 60 * MINUTE;

export const queue = new MarketQueue({
	userAgent: USER_AGENT, onPause: (reason, ms) => console.error(`Pausing warframe.market for ${Math.round(ms / 1000)} s: ${reason}`),
	 gapMs: env.TEST_ONLY_MARKET_URL ? 5 : 500, searchGapMs: env.TEST_ONLY_MARKET_URL ? 5 : 10_000
});
const market = async <T>(path: string, options = {}): Promise<T> =>
	queue.get(`${MARKET}${path}`, async (r) => {
		const body = (await r.json()) as { data: T | null; error: unknown };
		if (body.data == null) throw new Error('warframe.market sent no data');
		return body.data;
	}, options);

const EMPTY: GameData = { primes: [], relics: [], craftables: [], weapons: [], stats: [] };
let game = EMPTY;
let gameAt = 0;
let weekly: { at: number; rows: c.WeeklyRiven[] } = { at: 0, rows: [] };
let images = new Map<string, string>(); // file name -> address
const prices = new Map<string, { offers: Offer[]; at: number }>();
/** Pictures of mods and arcanes. There are too many to fetch before somebody looks at them. */
let later = new Set<string>();

export const getGame = () => game;
export const getGameAge = () => gameAt;
export const getWeekly = () => weekly;

export async function stored<T>(key: string): Promise<{ data: T; at: number } | null> {
	const [row] = await query<{ data: T; fetched_at: Date }>('SELECT data, fetched_at FROM catalog WHERE key = $1', [key]);
	return row ? { data: row.data, at: new Date(row.fetched_at).getTime() } : null;
}
export const store = (key: string, data: unknown) =>
	query('INSERT INTO catalog (key, data) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET data = excluded.data, fetched_at = now()', [key, JSON.stringify(data)]);

/** The stored copy while it is young enough. If a new one cannot be had, the old one. */
async function cached<T>(key: string, maxAge: number, load: () => Promise<T>): Promise<T> {
	const old = await stored<T>(key);
	if (old && Date.now() - old.at < maxAge) return old.data;
	try {
		const fresh = await load();
		await store(key, fresh);
		return fresh;
	} catch (e) {
		if (!old) throw e;
		console.error(`Kept the old ${key}:`, (e as Error).message);
		return old.data;
	}
}

function use(data: GameData, items: c.MarketItem[], at: number) {
	game = data;
	gameAt = at;
	images = new Map(items.filter(c.isPrimeSet).flatMap((i) => (i.i18n.en.thumb ? [[i.i18n.en.thumb.split('/').pop()!, ASSETS + i.i18n.en.thumb] as [string, string]] : [])));
	for (const { image } of [...data.craftables, ...data.weapons, ...Object.values(data.resources ?? {})]) if (image && !images.has(image)) images.set(image, PICTURES + encodeURIComponent(image));
	later = new Set();
	for (const { i18n: { en: { thumb } } } of items.filter(c.isExtra)) {
		const file = thumb?.split('/').pop();
		if (!file || images.has(file)) continue;
		images.set(file, ASSETS + thumb);
		later.add(file);
	}
	for (const { image, unlisted } of data.extras ?? []) {
		const from = image && (symbolOf(image) ?? (unlisted && !images.has(image) ? image : null));
		if (!from) continue;
		images.set(image, PICTURES + encodeURIComponent(from));
		later.add(image);
	}
	usePictures(baros);
}
/** Pictures of what Baro sells. They are fetched when somebody looks at them. */
let baros: string[] = [];
export function usePictures(files: string[]) {
	baros = files;
	for (const file of files) {
		if (images.has(file)) continue;
		images.set(file, PICTURES + encodeURIComponent(file));
		later.add(file);
	}
}
/** Only what is on warframe.market. */
export const itemOf = (id: string) => { const item = itemIn(game, id); return item?.unlisted ? null : item; };
export const isKnownItem = (id: string) => !!itemOf(id);

export async function outside(url: string): Promise<Response> {
	const r = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(90_000) });
	if (!r.ok) throw new Error(`${new URL(url).host} answered with ${r.status}`);
	return r;
}
const FILES = ['Warframes', 'Primary', 'Secondary', 'Melee', 'Sentinels', 'SentinelWeapons', 'Archwing', 'Arch-Gun', 'Arch-Melee', 'Pets', 'Misc', 'Resources', 'Gear', 'Fish'];

/** Only slim items are kept, one file after the other, so that memory stays low. */
async function loadWfcd(origins: c.Origins) {
	const items: c.WfcdItem[] = [];
	const names: [string, string][] = [];
	const where: Record<string, string> = {};
	const stuff: NonNullable<GameData['resources']> = {};
	for (const file of FILES) {
		for (const i of (await (await outside(`${WFCD}/${file}.json`)).json()) as c.WfcdItem[]) {
			if (i.name) names.push([i.uniqueName, i.name]);
			const place = file === 'Resources' || file === 'Misc' ? c.placeIn(i.description) : null;
			if (place) where[i.uniqueName] = place;
			if (file === 'Resources' || file === 'Misc') stuff[i.uniqueName] = { image: i.imageName, type: i.type };
			if (!c.givesMastery(i) && i.criticalChance === undefined) continue;
			const { uniqueName, name, category, type, productCategory, masterable, masteryReq, bpCost, marketCost, criticalChance, criticalMultiplier, procChance, fireRate, magazineSize, damagePerShot, maxLevelCap, imageName } = i;
			items.push({ uniqueName, name, category, type, productCategory, masterable, masteryReq, bpCost, marketCost, criticalChance, criticalMultiplier, procChance, fireRate, magazineSize, damagePerShot, maxLevelCap, imageName });
		}
	}
	items.push(c.PLEXUS);
	const all = (await (await outside(`${WFCD}/Relics.json`)).json()) as c.WfcdRelic[];
	const relics = c.compileRelics(all, origins.relics);
	const refs = c.compileRefs([], all).relics;
	const recipes = Object.entries((await (await outside(RECIPES)).json()) as Record<string, c.Recipe>).map(([blueprint, { resultType, buildPrice, buildTime, ingredients }]) => ({ blueprint, resultType, buildPrice, buildTime, ingredients }));
	return { items, names, where, stuff, relics, refs, recipes };
}

/** Where things come from. Nice to have: without it the suggestions only say less. */
const loadOrigins = () =>
	cached('origins', DAY, async () => {
		const drops = await (await outside(DROPS)).json();
		const { research } = await (await outside(`${PLUS}/ExportDojoRecipes.json`)).json();
		return c.compileOrigins(drops, research ?? {}, await (await outside(`${PLUS}/ExportVendors.json`)).json());
	}).catch((e) => {
		console.error('No sources for blueprints:', e.message);
		return c.NO_ORIGINS;
	});

/** What the game says about mods and arcanes. Without it their tags have to do. */
const loadModFacts = () =>
	cached('mod-facts-5', DAY, async () => {
		const facts: Record<string, c.ModFacts> = { ...c.RETIRED };
		for (const file of ['Mods', 'Arcanes']) for (const mod of (await (await outside(`${WFCD}/${file}.json`)).json()) as c.WfcdMod[]) facts[mod.uniqueName] = c.modFacts(mod);
		return facts;
	}).catch((e) => {
		console.error('No facts about mods:', e.message);
		return {};
	});

/** The star chart. Without it that list is empty, and everything else works. */
const loadMissions = () =>
	cached('missions-3', DAY, async () => {
		const missions = c.compileMissions(await (await outside(`${PLUS}/ExportRegions.json`)).json(), await (await outside(`${PLUS}/dict.en.json`)).json());
		if (!missions.length) throw new Error('no missions in it');
		return missions;
	}).catch((e) => {
		console.error('No star chart:', e.message);
		return [];
	});

/** What each set is made of. That hardly ever changes, so every answer is kept for 90 days. */
async function loadSets(items: c.MarketItem[]) {
	const sets = (await stored<Record<string, { at: number; parts: c.SetPart[] }>>('sets'))?.data ?? {};
	let changed = 0;
	for (const item of items.filter(c.isPrimeSet)) {
		if (Date.now() - (sets[item.slug]?.at ?? 0) < 90 * DAY) continue;
		try {
			const { items: found } = await market<{ items: { id: string; slug: string; setRoot?: boolean; quantityInSet?: number; ducats?: number; i18n: { en: { name: string } } }[] }>(`/v2/item/${encodeURIComponent(item.slug)}/set`);
			const parts = found.filter((p) => !p.setRoot).map((p) => ({ id: p.id, slug: p.slug, name: p.i18n.en.name, ducats: p.ducats ?? 0, n: p.quantityInSet ?? 1 }));
			sets[item.slug] = { at: Date.now(), parts };
			if (++changed % 25 === 0) await store('sets', sets);
		} catch (e) {
			console.error(`No parts for ${item.slug}:`, (e as Error).message);
			if (queue.pausedUntil) break;
		}
	}
	if (changed) await store('sets', sets);
	return Object.fromEntries(Object.entries(sets).map(([slug, s]) => [slug, s.parts]));
}

export async function refreshGame() {
	const items = await cached('items-2', DAY, () => market<c.MarketItem[]>('/v2/items').then((all) => all.filter((i) => i.tags.includes('prime') || c.isExtra(i)).map(({ id, slug, gameRef, tags, ducats, maxRank, subtypes, i18n }) => ({ id, slug, gameRef, tags, ducats, maxRank, subtypes, i18n: { en: { name: i18n.en.name, thumb: i18n.en.thumb } } }))));
	const sets = await loadSets(items);
	const marketWeapons = await cached('riven-weapons', DAY, () => market<c.MarketWeapon[]>('/v2/riven/weapons'));
	const marketStats = await cached('riven-stats', DAY, () => market<c.MarketStat[]>('/v2/riven/attributes'));
	const rows = await cached('weekly-rivens', DAY, async () => c.parseWeekly(await (await outside(WEEKLY)).text()));
	weekly = { rows, at: (await stored('weekly-rivens'))!.at };
	const origins = await loadOrigins();
	const missions = await loadMissions();
	const facts = await loadModFacts();
	const wfcd = await loadWfcd(origins);
	const official = new Map(rows.flatMap((r) => (r.weapon ? [[r.weapon, r.type] as [string, string]] : [])));
	const primes = c.compilePrimes(items, sets);
	const craftables = c.compileCraftables(wfcd.items, wfcd.recipes, new Map(wfcd.names), new Set(primes.map((p) => p.ref)), origins);
	const data: GameData = {
		shape: GAME_SHAPE,
		where: wfcd.where,
		primes,
		extras: c.compileExtras(items, facts),
		relics: wfcd.relics,
		refs: { extras: c.compileRefs(items, []).extras, relics: wfcd.refs },
		craftables,
		resources: Object.fromEntries(resourceList(craftables).flatMap(({ ref }) => (wfcd.stuff[ref] ? [[ref, wfcd.stuff[ref]]] : []))),
		weapons: c.compileWeapons(marketWeapons, wfcd.items, official),
		stats: c.compileStats(marketStats),
		missions
	};
	if (!data.primes.length || !data.relics.length || !data.craftables.length || !data.weapons.length) throw new Error('The new game data is incomplete');
	await store('game', data);
	use(data, items, Date.now());
	console.log(`Game data: ${data.primes.length} primes, ${data.relics.length} relics, ${data.craftables.length} items, ${data.weapons.length} riven weapons`);
}

export async function startCatalog() {
	const saved = await stored<GameData>('game');
	// Versions before 0.16 stored the prime items only. Those do until the new ones are there.
	const items = (await stored<c.MarketItem[]>('items-2')) ?? (await stored<c.MarketItem[]>('items'));
	if (saved && items) use(saved.data, items.data, saved.at);
	const rivens = await stored<c.WeeklyRiven[]>('weekly-rivens');
	if (rivens) weekly = { rows: rivens.data, at: rivens.at };
	for (const p of await query<{ item_id: string; offers: Offer[]; fetched_at: Date }>('SELECT item_id, offers, fetched_at FROM prices')) {
		prices.set(p.item_id, { offers: p.offers, at: new Date(p.fetched_at).getTime() });
	}
	let next = 0;
	let working = false;
	const tick = async () => {
		if (working || Date.now() < next) return;
		working = true;
		try {
			if (Date.now() - gameAt > DAY || game.shape !== GAME_SHAPE) await refreshGame();
			await loadPictures();
			next = Date.now() + (queue.pausedUntil ? 1 : 60) * MINUTE;
		} catch (e) {
			console.error('Updating the game data failed:', (e as Error).message);
			next = Date.now() + (game.shape === GAME_SHAPE ? 60 : 1) * MINUTE;
		} finally {
			working = false;
		}
	};
	void tick();
	setInterval(tick, MINUTE).unref();
	setInterval(() => void refreshOpenSales().catch((e) => console.error('Checking sales failed:', e.message)), 30 * MINUTE).unref();
}

/** Prices of what is for sale, for people who were here in the last week. */
async function refreshOpenSales() {
	const rows = await query<{ item_id: string }>("SELECT DISTINCT s.item_id FROM sales s JOIN accounts a ON a.id = s.account_id WHERE s.trade_id IS NULL AND a.last_seen_at > now() - interval '7 days'");
	wantPrices(rows.map((r) => r.item_id), 25 * MINUTE);
}

export function priceOf(id: string): Price | null {
	const p = prices.get(id);
	return p ? { suggested: suggestPrice(p.offers), offers: p.offers, at: p.at } : null;
}
export const pricesOf = (ids: string[]) => Object.fromEntries(ids.flatMap((id) => { const p = priceOf(id); return p ? [[id, p]] : []; })) as Record<string, Price>;

async function fetchPrice(id: string, urgent: boolean) {
	const item = itemOf(id);
	if (!item) return;
	const which = new URLSearchParams({ ...(item.rank !== null && { rank: String(item.rank) }), ...(item.sub && { subtype: item.sub }) });
	const { sell } = await market<{ sell: { platinum: number; quantity: number }[] }>(`/v2/orders/item/${encodeURIComponent(item.slug)}/top${which.size ? `?${which}` : ''}`, { urgent });
	const offers = sell.map((o) => ({ platinum: o.platinum, quantity: o.quantity }));
	prices.set(id, { offers, at: Date.now() });
	await query('INSERT INTO prices (item_id, offers) VALUES ($1, $2) ON CONFLICT (item_id) DO UPDATE SET offers = excluded.offers, fetched_at = now()', [id, JSON.stringify(offers)]);
}
/** Asks for prices older than `maxAge` in the background. Says how many are on the way. */
export function wantPrices(ids: string[], maxAge: number, urgent = false): number {
	const old = ids.filter((id) => isKnownItem(id) && Date.now() - (prices.get(id)?.at ?? 0) > maxAge);
	for (const id of old) fetchPrice(id, urgent).catch(() => {}); // the stored price and its age stay visible
	return queue.pausedUntil ? 0 : old.length;
}
/** Waits for a price that is at most ten minutes old. If there is none to be had, the last one. */
export async function freshPrice(id: string): Promise<Price | null> {
	if (Date.now() - (prices.get(id)?.at ?? 0) > FRESH) await fetchPrice(id, true).catch(() => {});
	return priceOf(id);
}

export interface Listing { item: string; name: string; platinum: number; quantity: number }
const listings = new Map<string, { at: number; list: Listing[] }>();
/** The offers someone shows publicly at warframe.market. Kept in memory only. */
export async function publicListings(name: string): Promise<{ at: number; list: Listing[] } | 'missing' | null> {
	const old = listings.get(name);
	if (old && Date.now() - old.at < FRESH) return old;
	try {
		const orders = await market<{ type: string; platinum: number; quantity: number; itemId: string; rank?: number; subtype?: string }[]>(`/v2/orders/user/${encodeURIComponent(name)}`, { urgent: true });
		const list = orders.filter((o) => o.type === 'sell').flatMap((o) => { const item = keyOf(o.itemId, o.rank ?? 0); const i = itemOf(item); return i && (!i.sub || !o.subtype || i.sub === o.subtype) ? [{ item, name: i.name, platinum: o.platinum, quantity: o.quantity }] : []; });
		if (listings.size > 500) listings.clear();
		listings.set(name, { at: Date.now(), list });
		return listings.get(name)!;
	} catch (e) {
		return (e as { status?: number }).status === 404 ? 'missing' : (old ?? null);
	}
}

export interface RivenEstimate { asking: { low: number; middle: number; count: number; at: number } | null; problem: string | null; trades: { median: number; min: number; max: number; rerolled: boolean; at: number } | null }
const searches = new Map<string, { at: number; asking: number[] }>();
/**
 * Asking prices come from the old v1 search, which the documentation does not describe: v2 has none.
 * Trade prices are Digital Extremes' own weekly numbers, for the weapon as a whole.
 */
export async function estimateRiven(weapon: RivenWeapon, buffs: string[], rolls: number): Promise<RivenEstimate> {
	const row = weekly.rows.find((r) => r.weapon === weapon.name.toUpperCase() && r.rerolled === rolls > 0);
	const trades = row ? { median: row.median, min: row.min, max: row.max, rerolled: row.rerolled, at: weekly.at } : null;
	const url = `${MARKET}/v1/auctions/search?${new URLSearchParams({ type: 'riven', weapon_url_name: weapon.slug, positive_stats: [...buffs].sort().join(','), buyout_policy: 'direct', sort_by: 'price_asc' })}`;
	let found = searches.get(url);
	let problem: string | null = null;
	if (!found || Date.now() - found.at > 60 * MINUTE) {
		try {
			const asking = await queue.get(url, async (r) => {
				const body = (await r.json()) as { payload?: { auctions?: { buyout_price: number | null; visible: boolean; closed: boolean }[] } };
				if (!Array.isArray(body.payload?.auctions)) throw new Error('unknown answer');
				return body.payload.auctions.flatMap((a) => (a.visible && !a.closed && a.buyout_price ? [a.buyout_price] : [])).sort((a, b) => a - b);
			}, { search: true, urgent: true });
			if (searches.size > 500) searches.clear();
			searches.set(url, (found = { at: Date.now(), asking }));
		} catch {
			problem = 'Asking prices are not available right now.';
		}
	}
	if (!found) return { asking: null, problem, trades };
	// The cheaper half is what a buyer looks at. Dream prices at the end say nothing.
	const cheap = found.asking.slice(0, Math.max(3, Math.ceil(found.asking.length / 2)));
	if (found.asking.length < 3) return { asking: null, problem: 'Fewer than three similar rivens are listed, too few for an estimate.', trades };
	return { asking: { low: cheap[0], middle: cheap[Math.floor(cheap.length / 2)], count: found.asking.length, at: found.at }, problem, trades };
}

async function readPicture(r: Response): Promise<Picture> {
	const type = r.headers.get('content-type')?.split(';')[0] ?? '';
	const bytes = Buffer.from(await r.arrayBuffer());
	if (!['image/png', 'image/webp', 'image/jpeg'].includes(type) || bytes.length > 300_000) throw new Error('not a small picture');
	return { type, bytes };
}
/** What does not come from warframe.market has a line of its own, one at a time, so that prices don't wait for it. */
let line: Promise<unknown> = Promise.resolve();
const asked = new Map<string, Promise<Picture>>();
function fromElsewhere(url: string): Promise<Picture> {
	const old = asked.get(url);
	if (old) return old;
	const next = line.then(() => outside(url)).then(readPicture).finally(() => asked.delete(url));
	line = next.catch(() => {});
	asked.set(url, next);
	return next;
}
/** A small picture, fetched once and then kept. Browsers and Cloudflare keep it for a year. */
export async function picture(file: string): Promise<Picture | null> {
	const url = images.get(file);
	if (!url) return null;
	const [have] = await query<Picture>('SELECT type, bytes FROM pictures WHERE file = $1', [file]);
	if (have) return have;
	let fresh = await (url.startsWith(ASSETS) ? queue.get(url, readPicture) : fromElsewhere(url));
	if (symbolOf(file)) {
		const frames = await Promise.all(FLAT.map(picture));
		fresh = drawFramed(frames.filter((f) => !!f), fresh);
	}
	await query('INSERT INTO pictures (file, type, bytes) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [file, fresh.type, fresh.bytes]);
	return fresh;
}
/** One after the other, so that prices people are waiting for get their turn in between. */
async function loadPictures() {
	const have = new Set((await query<{ file: string }>('SELECT file FROM pictures')).map((p) => p.file));
	for (const [file, url] of images) {
		if (have.has(file) || later.has(file)) continue;
		if (url.startsWith(ASSETS) && queue.pausedUntil) return;
		if (!url.startsWith(ASSETS)) await new Promise((go) => setTimeout(go, 500)); // no hurry
		await picture(file).catch((e) => console.error(`No picture ${file}:`, e.message));
	}
	const old = [...have].filter((f) => !images.has(f));
	if (old.length) await query('DELETE FROM pictures WHERE file = ANY($1)', [old]);
}
