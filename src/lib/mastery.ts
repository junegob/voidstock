// Which mastery points are easiest to get with what somebody already has. Pure, like stock.ts.
import { completion, isCrafted, type Counts, type ProgressMap } from './stock.ts';
import type { Craftable, GameData } from './types.ts';

/** The sections of the checklist, in the order of the codex. */
export const SECTIONS = ['Warframes', 'Archwings and Necramechs', 'Primary', 'Secondary', 'Kitguns', 'Melee', 'Zaws', 'Sentinels', 'Kubrows', 'Kavats', 'MOAs and Hounds', 'Predasites and Vulpaphylas', 'Companion weapons', 'Archguns', 'Archmelee', 'K-Drives', 'Amps'];
const place = (kind: string) => (SECTIONS.indexOf(kind) + 1 || SECTIONS.length + 1);
export const bySection = (a: string, b: string) => place(a) - place(b) || a.localeCompare(b);

export interface MissingPart { id: string; name: string; n: number; mine: { name: string; owned: number; chance: number }[]; farm: { relic: string; where: string } | null }
export interface MissingNeed { name: string; n: number; where: string | null }
export interface Suggestion { ref: string; name: string; points: number; slug: string | null; image: string | null; have: number; need: number; missing: MissingPart[]; needs: MissingNeed[]; /** Whether the game data lists any resources at all. */ knowsNeeds: boolean; credits: number; blueprint: number; hours: number; tooHigh: number | null }
export interface Suggestions { level: Suggestion[]; craft: Suggestion[]; finish: Suggestion[]; buy: Suggestion[] }

/** The lowest rank somebody must have: rank n takes 2,500 × n² points, and an item cannot be levelled below its own rank. */
export function rankAtLeast(craftables: Craftable[], progress: ProgressMap): number {
	const done = craftables.filter((c) => progress[c.ref]?.mastered);
	const points = done.reduce((sum, c) => sum + (c.points ?? 0), 0);
	return Math.max(Math.min(30, Math.floor(Math.sqrt(points / 2500))), ...done.map((c) => c.mr));
}

/** `free` is what is owned and not marked for sale. */
export function easyMastery(game: GameData, free: Counts, relics: Counts, resources: Counts, progress: ProgressMap): Suggestions {
	const result: Suggestions = { level: [], craft: [], finish: [], buy: [] };
	const where = game.where;
	if (!where) return result; // game data from an older version, replaced shortly
	const rank = rankAtLeast(game.craftables, progress);
	const primes = new Map(game.primes.map((p) => [p.ref, p]));
	const sources = new Map<string, { relic: GameData['relics'][number]; chance: number }[]>();
	for (const relic of game.relics) for (const r of relic.rewards) sources.set(r.id, [...(sources.get(r.id) ?? []), { relic, chance: r.chance }]);

	for (const c of game.craftables) {
		if (progress[c.ref]?.mastered) continue;
		const prime = primes.get(c.ref);
		const done = prime ? completion(prime, free) : null;
		const suggestion: Suggestion = {
			ref: c.ref, name: c.name, points: c.points ?? 0, slug: prime?.slug ?? null, image: prime?.image ?? null, have: done?.have ?? 0, need: done?.need ?? 0,
			missing: (done?.missing ?? []).map((p) => {
				const from = sources.get(p.id) ?? [];
				const farm = from.filter((s) => !s.relic.vaulted && s.relic.places.length).sort((a, b) => b.chance - a.chance)[0]?.relic;
				return {
					id: p.id, name: p.short, n: p.n,
					mine: from.filter((s) => relics[s.relic.name]).map((s) => ({ name: s.relic.name, owned: relics[s.relic.name], chance: s.chance })).sort((a, b) => b.chance - a.chance || b.owned - a.owned).slice(0, 3),
					farm: farm ? { relic: farm.name, where: farm.places[0].where } : null
				};
			}),
			needs: c.needs.filter((n) => (resources[n.ref] ?? 0) < n.n).map((n) => ({ name: n.name, n: n.n - (resources[n.ref] ?? 0), where: where[n.ref] ?? null })),
			knowsNeeds: c.needs.length > 0, credits: c.credits, blueprint: c.blueprint ?? 0, hours: c.hours, tooHigh: c.mr > rank ? c.mr : null
		};
		if (isCrafted(progress[c.ref])) result.level.push(suggestion);
		else if (done && !done.missing.length && done.need) result.craft.push(suggestion);
		else if (done && (done.have || inMyRelics(suggestion))) result.finish.push(suggestion);
		else if (!prime && c.blueprint) result.buy.push(suggestion);
	}
	const reachable = (s: Suggestion) => Number(s.tooHigh !== null);
	/** A part that only vaulted relics drop is as much trouble as three others. */
	const effort = (s: Suggestion) => s.missing.reduce((sum, m) => sum + m.n * (m.mine.length || m.farm ? 1 : 3), 0);
	const byPoints = (a: Suggestion, b: Suggestion) => reachable(a) - reachable(b) || b.points - a.points || a.name.localeCompare(b.name);
	result.level.sort(byPoints);
	result.craft.sort(byPoints);
	result.finish.sort((a, b) => reachable(a) - reachable(b) || Number(inMyRelics(b)) - Number(inMyRelics(a)) || effort(a) - effort(b) || b.points - a.points);
	result.buy.sort((a, b) => reachable(a) - reachable(b) || a.needs.length - b.needs.length || (a.tooHigh ?? 0) - (b.tooHigh ?? 0) || a.blueprint + a.credits - b.blueprint - b.credits || a.name.localeCompare(b.name));
	return { level: result.level.slice(0, 30), craft: result.craft.slice(0, 30), finish: result.finish.slice(0, 20), buy: result.buy.slice(0, 20) };
}

/** Whether relics somebody owns can drop everything that is missing. */
export const inMyRelics = (s: Suggestion) => s.missing.length > 0 && s.missing.every((m) => m.mine.length);
