// What people can show others on a public profile. Everything else, like credits, resources, the trade history,
// notes, settings and logins, is never shown.
import type { IconName } from './components/Icon.svelte';

export const GROUPS = [
	{ id: 'inventory', name: 'Inventory', icon: 'box', about: 'Prime parts, blueprints, mods and arcanes' },
	{ id: 'relics', name: 'Relics', icon: 'relic', about: '' },
	{ id: 'rivens', name: 'Rivens', icon: 'riven', about: '' },
	{ id: 'progress', name: 'Progress', icon: 'list', about: 'Crafted, mastered, star chart, intrinsics and Helminth' },
	{ id: 'goals', name: 'Goals', icon: 'star', about: 'What you want to craft' },
	{ id: 'sales', name: 'For sale', icon: 'tag', about: 'What you have listed on Sell, with prices' }
] as const satisfies { id: string; name: string; icon: IconName; about: string }[];
export type Group = (typeof GROUPS)[number]['id'];
export const isGroup = (id: unknown): id is Group => GROUPS.some((g) => g.id === id);