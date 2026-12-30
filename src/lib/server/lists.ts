import type { Counts, ProgressMap } from '#lib/stock.ts';
import type { GameData } from '#lib/types.ts';

/** What the lists of Inventory and Progress need to know about the game. */
export const gameLists = ({ primes, craftables, relics, missions = [], extras = [] }: GameData) => ({
	primes, missions,
	items: craftables.map(({ ref, name, kind, helminth, forty, points, image }) => ({ ref, name, kind, points, image: image ?? null, helminth: !!helminth, forty: !!forty })),
	blueprints: craftables.filter((c) => c.pieces).map(({ ref, name, kind, pieces }) => ({ ref, name, kind, parts: pieces! })),
	extras: extras.map(({ id, name, kind, arcane, charges, type = '', rarity = null, image, max, unlisted }) => ({ id, name, kind, arcane, charges, type, rarity, image, max, unlisted })),
	relicNames: relics.map((r) => ({ name: r.name, vaulted: r.vaulted }))
});
/** Together with what somebody has and did. */
export type ListData = ReturnType<typeof gameLists> & { parts: Counts; gear: Counts; relics: Counts; ranks: Counts; done: Counts; progress: ProgressMap; imported?: boolean };
