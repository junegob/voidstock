// Baro Ki'Teer: when he comes, and what of his stock somebody is missing. Pure, like stock.ts.
import { splitKey } from './items.ts';
import type { Counts, ProgressMap } from './stock.ts';
import type { GameData } from './types.ts';

/** Something he sells. `ref` is the game's own name for it. */
export interface Offer { ref: string; ducats: number; credits: number }
/** `offers` stays empty until he has arrived. */
export interface Visit { start: number; end: number; place: string; offers: Offer[] }
/** What the lists of prime parts, mods and weapons don't know: mostly cosmetics. */
export type Names = Record<string, { name: string; image: string | null }>;
export const GROUPS = ['Mods', 'Weapons', 'Relics', 'Other'] as const;
export interface Row extends Offer { group: (typeof GROUPS)[number]; name: string; image: string | null; about: string; /** Null for what Voidstock does not keep track of. */ missing: boolean | null; have: string }

interface RawTrader { Activation: { $date: { $numberLong: string } }; Expiry: { $date: { $numberLong: string } }; Node: string; Manifest?: { ItemType: string; PrimePrice?: number; RegularPrice?: number }[] }
const PLACES: Record<string, string> = {
	MercuryHUB: 'Larunda Relay, Mercury', VenusHUB: 'Vesper Relay, Venus', EarthHUB: 'Strata Relay, Earth', SaturnHUB: 'Kronia Relay, Saturn',
	EuropaHUB: 'Leonov Relay, Europa', ErisHUB: 'Kuiper Relay, Eris', PlutoHUB: 'Orcus Relay, Pluto'
};
/** The visit that is going on, or else the next one. Null if the game has not said when that is. */
export function readVisit(state: { VoidTraders?: RawTrader[] }, now: number): Visit | null {
	if (!Array.isArray(state.VoidTraders)) throw new Error('no trader in it');
	const visits = state.VoidTraders.map((t): Visit => ({
		start: Number(t.Activation.$date.$numberLong), end: Number(t.Expiry.$date.$numberLong), place: PLACES[t.Node] ?? 'a relay',
		offers: (t.Manifest ?? []).map((o) => ({ ref: o.ItemType.replace('/StoreItems/', '/'), ducats: o.PrimePrice ?? 0, credits: o.RegularPrice ?? 0 }))
	}));
	return visits.filter((v) => v.end > now).sort((a, b) => a.start - b.start)[0] ?? null;
}

/** For the few things that no list has. */
export const readable = (ref: string) => ref.split('/').pop()!.replace(/StoreItem$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/(\d)([A-Z])/g, '$1 $2');
type Game = Pick<GameData, 'extras' | 'craftables' | 'refs'>;
function lookup(game: Game) {
	const extras = new Map((game.extras ?? []).map((x) => [x.id, x]));
	const weapons = new Map(game.craftables.filter((c) => c.points).map((c) => [c.ref, c]));
	return (ref: string) => {
		const extra = extras.get(game.refs?.extras[ref] ?? '') ?? extras.get(`wf-${ref.split('/').pop()}`);
		return { extra, weapon: weapons.get(ref), relic: game.refs?.relics[ref] };
	};
}
/** What needs a name from elsewhere. */
export function unknownOf(game: Game, offers: Offer[]): string[] {
	const find = lookup(game);
	return offers.map((o) => o.ref).filter((ref) => !Object.values(find(ref)).some(Boolean));
}
/** What is missing comes first. */
export function stockFor(game: Game, offers: Offer[], names: Names, mine: { parts: Counts; relics: Counts; progress: ProgressMap }): Row[] {
	const find = lookup(game);
	const copies: Counts = {};
	for (const [key, n] of Object.entries(mine.parts)) { const id = splitKey(key)?.id ?? key; copies[id] = (copies[id] ?? 0) + n; }
	const counted = (n = 0) => ({ missing: !n, have: n ? `${n} owned` : '' });
	return offers.map((o): Row => {
		const { extra, weapon, relic } = find(o.ref);
		if (extra) return { ...o, group: 'Mods', name: extra.name, image: extra.image, about: [extra.rarity, extra.type].filter(Boolean).join(' · '), ...counted(copies[extra.id]) };
		if (weapon) {
			const p = mine.progress[weapon.ref];
			return { ...o, group: 'Weapons', name: weapon.name, image: weapon.image ?? null, about: [weapon.kind, weapon.mr && `MR ${weapon.mr}`].filter(Boolean).join(' · '), missing: !p?.mastered && !p?.crafted, have: p?.mastered ? 'Mastered' : p?.crafted ? 'Owned, not mastered' : '' };
		}
		if (relic) return { ...o, group: 'Relics', name: relic, image: null, about: 'Relic', ...counted(mine.relics[relic]) };
		return { ...o, group: 'Other', name: names[o.ref]?.name ?? readable(o.ref), image: names[o.ref]?.image ?? null, about: '', missing: null, have: '' };
	}).sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || Number(!!b.missing) - Number(!!a.missing) || a.name.localeCompare(b.name));
}

/** "9 d 5 h", "5 h 12 min" on the last day and "12 min 30 s" in the last hour. */
export function countdown(ms: number): string {
	const s = Math.max(0, Math.ceil(ms / 1000));
	const [d, h, m] = [Math.floor(s / 86_400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60];
	return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min ${s % 60} s`;
}
