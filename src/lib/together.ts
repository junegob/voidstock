// What two people could do together. Pure, like stock.ts.
import { byRelic } from './relics.ts';
import type { Counts } from './stock.ts';
import type { GameData } from './types.ts';

/** What is known about somebody. What they don't show is missing. */
export interface Known { /** Refs of what they want to craft and haven't yet. */ goals?: string[]; parts?: Counts; relics?: Counts; missions?: Counts }
export interface RelicFor { relic: string; part: string }
export interface Together {
	/** Relics both have, to open in one squad. */ relics: string[];
	/** Their relics with a part I miss, and mine with one they miss. */ forMe: RelicFor[]; forThem: RelicFor[];
	/** Missions neither has done, or both only without the Steel Path. */ missions: { id: string; name: string; planet: string; steel: boolean }[];
	/** Names of what both want to craft. */ goals: string[];
}

/** The parts somebody's goals still need, by id. Only primes come from relics. */
function wanted(game: GameData, { goals = [], parts = {} }: Known): Map<string, string> {
	const refs = new Set(goals);
	return new Map(game.primes.filter((p) => refs.has(p.ref)).flatMap((p) => p.parts.filter((x) => (parts[x.id] ?? 0) < x.n).map((x) => [x.id, x.name] as const)));
}
function relicsFor(game: GameData, relics: Counts = {}, parts: Map<string, string>): RelicFor[] {
	if (!parts.size) return [];
	return game.relics.filter((r) => relics[r.name]).sort(byRelic).flatMap((r) => r.rewards.filter((x) => parts.has(x.id)).map((x) => ({ relic: r.name, part: parts.get(x.id)! })));
}

export function together(game: GameData, me: Known, them: Known): Together {
	const [mine, theirs] = [me.missions ?? {}, them.missions ?? {}];
	// Somebody who marked nothing has not done nothing. They just didn't enter it.
	const charted = Object.keys(mine).length && Object.keys(theirs).length;
	const both = new Set(me.goals?.filter((ref) => them.goals?.includes(ref)));
	return {
		relics: game.relics.filter((r) => me.relics?.[r.name] && them.relics?.[r.name]).sort(byRelic).map((r) => r.name),
		forMe: relicsFor(game, them.relics, wanted(game, me)),
		forThem: relicsFor(game, me.relics, wanted(game, them)),
		missions: charted ? (game.missions ?? []).filter((m) => (mine[m.id] ?? 0) === (theirs[m.id] ?? 0) && (mine[m.id] ?? 0) < 2).map((m) => ({ id: m.id, name: m.name, planet: m.planet, steel: !!mine[m.id] })) : [],
		goals: game.craftables.filter((c) => both.has(c.ref)).map((c) => c.name)
	};
}
const upTo = (list: unknown[]) => Math.min(list.length, 10);
/** Who comes first. Parts somebody needs count most, and a long list of one thing doesn't outweigh the rest. */
export const matchScore = (t: Together) => 3 * (upTo(t.forMe) + upTo(t.forThem)) + 2 * upTo(t.goals) + upTo(t.relics) + upTo(t.missions);
