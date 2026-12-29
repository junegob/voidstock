// Which mastery points are easiest to get with what somebody already has. Pure, like stock.ts.
import { completion, isCrafted, type Counts, type ProgressMap } from './stock.ts';
import type { Craftable, GameData, Mission, Piece, Source } from './types.ts';

/** The sections of the mastery list, in the order of the codex. */
export const SECTIONS = ['Warframes', 'Archwings and Necramechs', 'Primary', 'Secondary', 'Kitguns', 'Melee', 'Zaws', 'Sentinels', 'Kubrows', 'Kavats', 'MOAs and Hounds', 'Predasites and Vulpaphylas', 'Companion weapons', 'Archguns', 'Archmelee', 'K-Drives', 'Amps', 'Railjack'];
/** Their ranks are typed in, from 0 to 10. The Mastery Rank is calculated. */
export const INTRINSICS: Record<string, string[]> = { 'Railjack intrinsics': ['Tactical', 'Piloting', 'Gunnery', 'Engineering', 'Command'], 'Drifter intrinsics (Duviri)': ['Combat', 'Riding', 'Opportunity', 'Endurance'] };
export const RANKS = Object.values(INTRINSICS).flat();
export const HIGHEST_RANK = 10;
const place = (kind: string) => (SECTIONS.indexOf(kind) + 1 || SECTIONS.length + 1);
export const bySection = (a: string, b: string) => place(a) - place(b) || a.localeCompare(b);

/** Resources that ordinary missions give. Clan research, Forma, Nitain and open world materials take more effort. */
export const COMMON = new Set(['Salvage', 'AlloyPlate', 'Ferrite', 'PolymerBundle', 'Plastids', 'Rubedo', 'Nanospores', 'Circuits', 'Morphic', 'Gallium', 'Cryotic', 'OxiumAlloy', 'Neurode', 'NeuralSensor', 'OrokinCell', 'ControlModule'].map((n) => `/Lotus/Types/Items/MiscItems/${n}`));
/** Credits are stored with the resources, under this name. */
export const CREDITS = 'credits';
/** Everything regular that something is crafted from, without parts and other weapons. */
export function resourceList(craftables: Craftable[]): { ref: string; name: string }[] {
	const made = new Set(craftables.map((c) => c.ref));
	const named = new Set(craftables.map((c) => c.name));
	// "Cortege Barrel" is a part of the Cortege, not a resource.
	const belongs = (name: string) => name.split(' ').some((_, i, words) => i > 0 && named.has(words.slice(0, i).join(' ')));
	const all = new Map(craftables.flatMap((c) => c.needs).filter((n) => !made.has(n.ref) && !isPart(n.ref) && !belongs(n.name)).map((n) => [n.ref, n.name]));
	return [...all].map(([ref, name]) => ({ ref, name })).sort((a, b) => a.name.localeCompare(b.name));
}
/** How the resources are sorted: by the way people get them. */
export const RESOURCE_GROUPS = ['From missions', 'Special', 'Gems and alloys', 'Fish'] as const;
export const resourceGroup = (ref: string, type = ''): (typeof RESOURCE_GROUPS)[number] =>
	COMMON.has(ref) || ref === CREDITS ? 'From missions' : /Gem|Alloy/.test(type) ? 'Gems and alloys' : /Fish/.test(type) ? 'Fish' : 'Special';
const isPart = (ref: string) => /\/(Recipes|Weapons|WeaponParts)\//.test(ref);

export interface MissingPart { id: string; name: string; n: number; mine: { name: string; owned: number; chance: number }[]; farm: { relic: string; where: string } | null; /** Only for what is not a prime: its place, or null if nobody knows. */ where?: string | null }
export interface MissingNeed { name: string; n: number; /** Whether it takes more than ordinary missions. */ rare: boolean; where: string | null }
export interface Suggestion { ref: string; name: string; points: number; slug: string | null; image: string | null; have: number; need: number; missing: MissingPart[]; needs: MissingNeed[]; /** Whether the game data lists any resources at all. */ knowsNeeds: boolean; from: Source[]; /** Everything it is crafted from is there. */ ready: boolean; credits: number; blueprint: number; hours: number; tooHigh: number | null }
export interface Suggestions { level: Suggestion[]; craft: Suggestion[]; finish: Suggestion[]; buy: Suggestion[]; frames: Suggestion[]; more: Suggestion[] }

/** Longer lists are cut off here. */
export const LIMITS: Record<keyof Suggestions, number> = { level: 30, craft: 30, finish: 20, buy: 20, frames: 30, more: 60 };

type Scored = Pick<Craftable, 'ref' | 'points' | 'forty'>;
/** What everything marked as mastered, the intrinsics and `chart`, the points from missions, add up to. */
export function pointsOf(items: Scored[], progress: ProgressMap, ranks: Counts, chart = 0): number {
	const levelled = items.reduce((sum, c) => sum + (progress[c.ref]?.mastered ? (c.points ?? 0) * (c.forty && progress[c.ref]?.maxed ? 4 / 3 : 1) : 0), 0);
	return chart + Math.round(levelled) + Object.values(INTRINSICS).flat().reduce((sum, name) => sum + (ranks[name] ?? 0) * 1500, 0);
}
/** Rank n takes 2,500 × n² points up to 30, and every Legendary rank 147,500 more. */
export const pointsAt = (rank: number) => 2500 * Math.min(rank, 30) ** 2 + 147_500 * Math.max(0, rank - 30);
export const rankFor = (points: number) => (points < pointsAt(30) ? Math.floor(Math.sqrt(points / 2500)) : 30 + Math.floor((points - pointsAt(30)) / 147_500));
export const rankName = (rank: number) => (rank > 30 ? `Legendary ${rank - 30}` : `Mastery Rank ${rank}`);

/** What the completed missions give. The Steel Path gives the same again. */
export const chartPoints = (missions: Mission[], done: Counts) => Math.round(missions.reduce((sum, m) => sum + m.points * (done[m.id] ?? 0), 0));
const PLANETS = ['Earth', 'Venus', 'Mercury', 'Mars', 'Deimos', 'Phobos', 'Ceres', 'Jupiter', 'Europa', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Eris', 'Sedna', 'Void', 'Lua', 'Kuva Fortress', 'Zariman', 'Duviri', 'Höllvania, 1999', 'Dark Refractory', 'Fornax, Tau', 'Perita, Tau', 'Earth Proxima', 'Venus Proxima', 'Saturn Proxima', 'Uranus Proxima', 'Neptune Proxima', 'Pluto Proxima', 'Veil Proxima'];
/** In the order people travel. Junctions come last. */
export function byPlanet(missions: Mission[]): [string, Mission[]][] {
	const at = (p: string) => (PLANETS.indexOf(p) + 1 || PLANETS.length + 1);
	const last = (m: Mission) => Number(m.type === 'Junction');
	return [...new Set(missions.map((m) => m.planet))].sort((a, b) => at(a) - at(b) || a.localeCompare(b))
		.map((p) => [p, missions.filter((m) => m.planet === p).sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name))]);
}

/** The lowest rank somebody must have. An item cannot be levelled below its own rank. */
export const rankAtLeast = (craftables: Craftable[], progress: ProgressMap, ranks: Counts = {}, chart = 0): number =>
	Math.max(rankFor(pointsOf(craftables, progress, ranks, chart)), ...craftables.filter((c) => progress[c.ref]?.mastered).map((c) => c.mr));

/** "Pride Handle", and "Wrath Blade" for the one Pride takes from Wrath. */
export const pieceName = (item: string, p: { name: string; other?: boolean }) => p.other ? p.name : `${item} ${p.name}`;
/** Where one blueprint or part comes from. */
export function placeOf(c: Craftable, piece: Piece): string | null {
	const f = piece.from ?? c.from?.find((s) => s.what.split(', ').includes(piece.name));
	return f ? f.where + (f.chance && f.chance < 100 ? `, ${f.chance < 1 ? 'under 1' : Math.round(f.chance)}%` : '') : null;
}

/** `free` is what is owned and not marked for sale, `gear` the blueprints and parts of what is not a prime. */
export function easyMastery(game: GameData, free: Counts, relics: Counts, resources: Counts, progress: ProgressMap, gear: Counts = {}, ranks: Counts = {}, chart = 0): Suggestions {
	const result: Suggestions = { level: [], craft: [], finish: [], buy: [], frames: [], more: [] };
	const where = game.where;
	if (!where) return result; // game data from an older version, replaced shortly
	const rank = rankAtLeast(game.craftables, progress, ranks, chart);
	const primes = new Map(game.primes.map((p) => [p.ref, p]));
	const sources = new Map<string, { relic: GameData['relics'][number]; chance: number }[]>();
	for (const relic of game.relics) for (const r of relic.rewards) sources.set(r.id, [...(sources.get(r.id) ?? []), { relic, chance: r.chance }]);

	const made = new Set(game.craftables.map((c) => c.ref));
	for (const c of game.craftables) {
		if (progress[c.ref]?.mastered) continue;
		const prime = primes.get(c.ref);
		const mine = prime ? null : c.pieces?.length ? completion({ parts: c.pieces }, gear) : null;
		const wanted = prime ? completion(prime, free) : null;
		const done = wanted ?? mine;
		const needs = c.needs.filter((n) => (resources[n.ref] ?? 0) < n.n);
		const suggestion: Suggestion = {
			ref: c.ref, name: c.name, points: c.points ?? 0, slug: prime?.slug ?? null, image: prime?.image ?? c.image ?? null, have: done?.have ?? 0, need: done?.need ?? 0,
			missing: mine ? mine.missing.map((p) => ({ id: p.id, name: p.name, n: p.n, mine: [], farm: null, where: placeOf(c, p) })) : (wanted?.missing ?? []).map((p) => {
				const from = sources.get(p.id) ?? [];
				const farm = from.filter((s) => !s.relic.vaulted && s.relic.places.length).sort((a, b) => b.chance - a.chance)[0]?.relic;
				return {
					id: p.id, name: p.short, n: p.n,
					mine: from.filter((s) => relics[s.relic.name]).map((s) => ({ name: s.relic.name, owned: relics[s.relic.name], chance: s.chance })).sort((a, b) => b.chance - a.chance || b.owned - a.owned).slice(0, 3),
					farm: farm ? { relic: farm.name, where: farm.places[0].where } : null
				};
			}),
			needs: needs.filter((n) => prime || !isPart(n.ref) || made.has(n.ref)).map((n) => ({ name: n.name, n: n.n - (resources[n.ref] ?? 0), rare: !COMMON.has(n.ref), where: where[n.ref] ?? null })),
			knowsNeeds: c.needs.length > 0, from: c.from ?? [],
			ready: c.needs.length > 0 && !needs.length && (resources[CREDITS] ?? 0) >= c.credits + (c.blueprint ?? 0), credits: c.credits, blueprint: c.blueprint ?? 0, hours: c.hours, tooHigh: c.mr > rank ? c.mr : null
		};
		if (isCrafted(progress[c.ref]) || (c.with && isCrafted(progress[c.with]))) result.level.push({ ...suggestion, tooHigh: null }); // nobody can craft what their rank is too low for
		else if (done && !done.missing.length && done.need) result.craft.push(suggestion);
		else if (done && (done.have || inMyRelics(suggestion))) result.finish.push(suggestion);
		else if (prime || / Prime$/.test(c.name)) continue; // nothing of it is there, or it is not to be had any more
		else if (c.blueprint) result.buy.push(suggestion);
		else (c.kind === 'Warframes' ? result.frames : result.more).push(suggestion);
	}
	const reachable = (s: Suggestion) => Number(s.tooHigh !== null);
	/** A part that only vaulted relics drop is as much trouble as three others. */
	const effort = (s: Suggestion) => s.missing.reduce((sum, m) => sum + m.n * (m.mine.length || m.farm || m.where ? 1 : 3), 0);
	const byPoints = (a: Suggestion, b: Suggestion) => reachable(a) - reachable(b) || b.points - a.points || a.name.localeCompare(b.name);
	const byReady = (a: Suggestion, b: Suggestion) => reachable(a) - reachable(b) || Number(b.ready) - Number(a.ready);
	const byWork = (a: Suggestion, b: Suggestion) => byReady(a, b) || work(a) - work(b) || a.name.localeCompare(b.name);
	result.level.sort(byPoints);
	result.craft.sort((a, b) => byReady(a, b) || byPoints(a, b));
	result.frames.sort(byWork);
	result.more.sort(byWork);
	result.finish.sort((a, b) => reachable(a) - reachable(b) || Number(inMyRelics(b)) - Number(inMyRelics(a)) || effort(a) - effort(b) || b.points - a.points);
	result.buy.sort((a, b) => byReady(a, b) || a.needs.length - b.needs.length || (a.tooHigh ?? 0) - (b.tooHigh ?? 0) || a.blueprint + a.credits - b.blueprint - b.credits || a.name.localeCompare(b.name));
	for (const group of Object.keys(LIMITS) as (keyof Suggestions)[]) result[group] = result[group].slice(0, LIMITS[group]);
	return result;
}

/** Roughly how many missions something takes. What nobody knows a source for goes last. */
function work(s: Suggestion): number {
	const runs = s.from.reduce((sum, f) => sum + (f.chance && f.chance < 100 ? 100 / f.chance : f.where.startsWith('market') ? 0 : f.what === 'Reward' || f.what === 'Parts' ? 40 : 5), 0);
	return (s.from.length ? runs : 1000) + s.needs.reduce((sum, n) => sum + (n.rare ? 8 : 0.5), 0);
}

/** Whether relics somebody owns can drop everything that is missing. */
export const inMyRelics = (s: Suggestion) => s.missing.length > 0 && s.missing.every((m) => m.mine.length);

/** The easiest ones of all groups, for a short list: levelling before crafting, crafting before farming. Nothing somebody's rank is too low for. */
export const easiest = (all: Suggestions, count: number, without: Set<string> = new Set()): { s: Suggestion; group: keyof Suggestions }[] =>
	(['level', 'craft', 'finish', 'buy', 'frames', 'more'] as const).flatMap((group) => all[group].filter((s) => s.tooHigh === null && !without.has(s.ref)).map((s) => ({ s, group }))).slice(0, count);

/** How many of the easiest things bring at least `points`, and whether levelling is enough. Null if all of them together don't. */
export function wayTo(all: Suggestions, points: number): { n: number; levelling: boolean } | null {
	let left = points;
	const list = easiest(all, Infinity);
	const last = list.findIndex(({ s }) => (left -= s.points) <= 0);
	return last < 0 ? null : { n: last + 1, levelling: list[last].group === 'level' };
}

/** The one line that says whether something is worth a closer look. */
export function gist(s: Suggestion, group: keyof Suggestions): string {
	const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
	const facts: string[] = [];
	if (group === 'finish') facts.push(`${s.missing.length === 1 ? s.missing[0].name : many(s.missing.length, 'part')} missing`, ...(inMyRelics(s) ? ['in your relics'] : []));
	else if (group === 'buy') facts.push(`${s.blueprint.toLocaleString('en')} credits`);
	else if (group !== 'craft') {
		// The market is no trip, so it only counts when there is nothing else.
		const trips = s.from.filter((f) => !f.where.startsWith('market'));
		const places = [...new Set((trips.length ? trips : s.from).map((f) => f.where.replace(/, Rotation \w+$/, '')))];
		facts.push(!places.length ? 'Source unknown, see the wiki' : places.length === 1 ? places[0].replace(/^market/, 'Market') : `${places[0]} and ${many(places.length - 1, 'other place')}`);
	}
	if (s.knowsNeeds && group !== 'finish') facts.push(s.needs.length ? `${many(s.needs.length, 'resource')} missing` : 'you have the resources');
	if (s.tooHigh) facts.push(`needs mastery rank ${s.tooHigh}`);
	const text = facts.join(' · ');
	return text.charAt(0).toUpperCase() + text.slice(1);
}
