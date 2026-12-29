// The pages of a profile. They are the same as one's own, for reading only.
import { resolve } from '$app/paths';
import type { IconName } from './components/Icon.svelte';
import { LISTS, type ListId } from './lists.ts';
import type { Group } from './sharing.ts';

export type ViewId = ListId | 'rivens' | 'goals' | 'sales';
export interface View { id: ViewId; name: string; icon: IconName; group: Group }
const VIEWS: View[] = [
	...LISTS.map(({ id, name, icon, section }) => ({ id, name, icon, group: id === 'relics' ? ('relics' as const) : section })),
	{ id: 'rivens', name: 'Rivens', icon: 'riven', group: 'rivens' },
	{ id: 'goals', name: 'Goals', icon: 'star', group: 'goals' },
	{ id: 'sales', name: 'For sale', icon: 'tag', group: 'sales' }
];
export const viewsOf = (shown: Group[]) => VIEWS.filter((v) => shown.includes(v.group));
/** Without a view it is the first page of the profile. */
export const viewUrl = (name: string, view?: ViewId) => resolve('/people/[name]/[[view]]', { name, view });
