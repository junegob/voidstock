// The lists of the checklist. Each has its own address and its own place in the menu.
import { resolve } from '$app/paths';
import type { IconName } from './components/Icon.svelte';

export const LISTS = [
	{ id: 'primes', name: 'Primes', icon: 'star' },
	{ id: 'blueprints', name: 'Blueprints', icon: 'hammer' },
	{ id: 'mastered', name: 'Mastered', icon: 'check' },
	{ id: 'ranks', name: 'Rank and intrinsics', icon: 'chart' },
	{ id: 'missions', name: 'Star chart', icon: 'planet' },
	{ id: 'helminth', name: 'Helminth', icon: 'jaws' },
	{ id: 'relics', name: 'Relics', icon: 'relic' }
] as const satisfies { id: string; name: string; icon: IconName }[];
export type ListId = (typeof LISTS)[number]['id'];
export const isList = (id: string): id is ListId => LISTS.some((l) => l.id === id);

export const listUrl = (id: ListId = 'primes') => resolve('/import/[[list]]', { list: id === 'primes' ? undefined : id });

/** The tabs of a list. Whatever is named nowhere goes to Other. */
const TABS: Record<string, string[]> = {
	Warframes: ['Warframes', 'Warframe', 'Archwings and Necramechs', 'Archwing'], Primary: ['Primary'], Secondary: ['Secondary', 'Kitguns'], Melee: ['Melee', 'Zaws'],
	Companions: ['Sentinels', 'Kubrows', 'Kavats', 'MOAs and Hounds', 'Predasites and Vulpaphylas', 'Companion weapons', 'Companion']
};
export const tabOf = (kind: string) => Object.keys(TABS).find((tab) => TABS[tab].includes(kind)) ?? 'Other';
const ORDER = [...Object.keys(TABS), 'Other'];
export const tabsOf = (kinds: string[]) => { const found = new Set(kinds.map(tabOf)); return ORDER.filter((tab) => found.has(tab)); };
