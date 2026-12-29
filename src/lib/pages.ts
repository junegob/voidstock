// The pages inside Trades and Farming. The lists of Inventory and Progress are in lists.ts.
import { resolve } from '$app/paths';
import type { IconName } from './components/Icon.svelte';

export const TRADES = [
	{ id: 'sell', name: 'Sell', icon: 'tag' },
	{ id: 'ducats', name: 'Ducats', icon: 'coin' },
	{ id: 'trades', name: 'History', icon: 'clock' }
] as const satisfies { id: string; name: string; icon: IconName }[];
export type TradesId = (typeof TRADES)[number]['id'];
export const tradesUrl = (id: TradesId) => resolve(`/${id}`);
export const tradesAt = (route: string | null) => TRADES.find((t) => `/${t.id}` === route)?.id;

/** Prime sets have a route of their own, the others share one. */
export const FARM = [
	{ id: 'mastery', name: 'Mastery', icon: 'laurel' },
	{ id: 'sets', name: 'Prime sets', icon: 'layers' },
	{ id: 'goals', name: 'Goals', icon: 'star' },
	{ id: 'relics', name: 'Relics to farm', icon: 'relic' },
	{ id: 'resources', name: 'Resources', icon: 'gem' }
] as const satisfies { id: string; name: string; icon: IconName }[];
export type FarmId = (typeof FARM)[number]['id'];
export const farmUrl = (id: FarmId) => (id === 'sets' ? resolve('/farm/sets') : id === 'mastery' ? resolve('/farm') : `${resolve('/farm')}?view=${id}`);
export function farmAt(route: string | null, view: string | null): FarmId | undefined {
	if (route === '/farm/sets') return 'sets';
	return route === '/farm' ? (FARM.find((f) => f.id === view && f.id !== 'sets')?.id ?? 'mastery') : undefined;
}
