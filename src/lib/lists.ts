// What somebody owns and what they have done, as lists. Each has its own address and its own place in the menu.
import { resolve } from '$app/paths';
import type { IconName } from './components/Icon.svelte';
import type { ExtraKind } from './types.ts';

export const SECTIONS = [
	{ id: 'inventory', name: 'Inventory', icon: 'box' },
	{ id: 'progress', name: 'Progress', icon: 'list' }
] as const satisfies { id: string; name: string; icon: IconName }[];
export type SectionId = (typeof SECTIONS)[number]['id'];

/** The first list of a section opens with the section. */
export const LISTS = [
	{ id: 'primes', section: 'inventory', name: 'Primes', icon: 'star' },
	{ id: 'blueprints', section: 'inventory', name: 'Blueprints', icon: 'hammer' },
	{ id: 'relics', section: 'inventory', name: 'Relics', icon: 'relic' },
	{ id: 'mods', section: 'inventory', name: 'Mods', icon: 'groups' },
	{ id: 'arcanes', section: 'inventory', name: 'Arcanes', icon: 'gem' },
	{ id: 'artifacts', section: 'inventory', name: 'Tektolyst artifacts', icon: 'layers' },
	{ id: 'mastered', section: 'progress', name: 'Mastered', icon: 'check' },
	{ id: 'missions', section: 'progress', name: 'Star chart', icon: 'planet' },
	{ id: 'ranks', section: 'progress', name: 'Intrinsics', icon: 'chart' },
	{ id: 'helminth', section: 'progress', name: 'Helminth', icon: 'jaws' }
] as const satisfies { id: string; section: SectionId; name: string; icon: IconName }[];
export type ListId = (typeof LISTS)[number]['id'];
export const isList = (id: string): id is ListId => LISTS.some((l) => l.id === id);
export const listsOf = (section: string) => LISTS.filter((l) => l.section === section);
/** The list at an address, or undefined if there is none. */
export const listAt = (section = '', list?: string) => (list ? listsOf(section).find((l) => l.id === list) : listsOf(section)[0]);

export function listUrl(id: ListId = 'primes') {
	const { section } = LISTS.find((l) => l.id === id)!;
	return resolve('/[section]/[[list]]', { section, list: listsOf(section)[0].id === id ? undefined : id });
}

/** As the game sorts them. */
const MOD_TABS = ['Warframe', 'Primary', 'Secondary', 'Melee', 'Companion', 'Archwing', 'Necramech', 'Railjack', 'Parazon', 'Rivens', 'Other'];
const ARCANE_TABS = ['Warframe', 'Operator', 'Amp', 'Primary', 'Secondary', 'Melee', 'Kitgun', 'Zaw', 'Other'];
/** The lists of mods and arcanes. */
export const EXTRA_LISTS: Partial<Record<ListId, { kind: ExtraKind; tabs: string[] }>> = {
	mods: { kind: 'Mods', tabs: MOD_TABS }, arcanes: { kind: 'Arcanes', tabs: ARCANE_TABS }, artifacts: { kind: 'Tektolyst artifacts', tabs: ['Mods', 'Arcanes'] }
};

/** The tabs of a list. Whatever is named nowhere goes to Other. */
const TABS: Record<string, string[]> = {
	Warframes: ['Warframes', 'Warframe', 'Archwings and Necramechs', 'Archwing'], Primary: ['Primary'], Secondary: ['Secondary', 'Kitguns'], Melee: ['Melee', 'Zaws'],
	Companions: ['Sentinels', 'Kubrows', 'Kavats', 'MOAs and Hounds', 'Predasites and Vulpaphylas', 'Companion weapons', 'Companion']
};
export const tabOf = (kind: string) => Object.keys(TABS).find((tab) => TABS[tab].includes(kind)) ?? 'Other';
const ORDER = [...Object.keys(TABS), 'Other'];
export const tabsOf = (kinds: string[]) => { const found = new Set(kinds.map(tabOf)); return ORDER.filter((tab) => found.has(tab)); };
