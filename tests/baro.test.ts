import { describe, expect, it } from 'vitest';
import { countdown, readVisit, stockFor, unknownOf } from '../src/lib/baro.ts';
import { compileRefs, type MarketItem } from '../src/lib/server/compile.ts';
import type { GameData } from '../src/lib/types.ts';

const HOUR = 3_600_000;
const date = (n: number) => ({ $date: { $numberLong: String(n) } });
const trader = (start: number, end: number, Manifest?: { ItemType: string; PrimePrice: number; RegularPrice: number }[]) => ({ Activation: date(start), Expiry: date(end), Node: 'PlutoHUB', Manifest });
const sells = (ItemType: string) => ({ ItemType, PrimePrice: 300, RegularPrice: 100_000 });

describe('a visit', () => {
	it('is the one going on, or else the next one', () => {
		const later = trader(50 * HOUR, 98 * HOUR), current = trader(0, 48 * HOUR, [sells('/Lotus/StoreItems/Upgrades/Flow')]);
		expect(readVisit({ VoidTraders: [later, current] }, HOUR)).toEqual({ start: 0, end: 48 * HOUR, place: 'Orcus Relay, Pluto', offers: [{ ref: '/Lotus/Upgrades/Flow', ducats: 300, credits: 100_000 }] });
		expect(readVisit({ VoidTraders: [later, current] }, 48 * HOUR)).toMatchObject({ start: 50 * HOUR, offers: [] });
		expect(readVisit({ VoidTraders: [current] }, 48 * HOUR)).toBeNull();
		expect(() => readVisit({}, 0)).toThrow();
	});
	it('counts down', () => expect([9 * 24 * HOUR + 5 * HOUR + 12 * 60_000, 2 * HOUR, 61_000, 0, -5].map(countdown)).toEqual(['9 d 5 h', '2 h 0 min', '1 min 1 s', '0 min 0 s', '0 min 0 s']));
});

describe('his stock', () => {
	const item = (id: string, gameRef: string) => ({ id, slug: id, gameRef, tags: ['mod'], i18n: { en: { name: id } } }) as MarketItem;
	const refs = compileRefs([item('flow', '/Up/Flow')], [{ uniqueName: '/Relic/Bronze', name: 'Axi A5 Intact', rewards: [] }, { uniqueName: '/Relic/Gold', name: 'Axi A5 Radiant', rewards: [] }]);
	const weapon = (ref: string) => ({ ref, name: ref.slice(3), kind: 'Primary', mr: 8, credits: 0, hours: 0, needs: [], points: 3000 });
	const mod = { slug: '', kind: 'Mods' as const, type: 'Warframe', rarity: 'Legendary', image: null, max: 10 };
	const game: Pick<GameData, 'extras' | 'craftables' | 'refs'> = { refs, extras: [{ ...mod, id: 'flow', name: 'Primed Flow' }, { ...mod, id: 'wf-Rare', name: 'Rare', unlisted: true }], craftables: [weapon('/W/Lenz'), weapon('/W/Gorgon'), weapon('/W/Tetra')] };
	const offers = ['/Up/Flow', '/Up/Rare', '/W/Gorgon', '/W/Lenz', '/W/Tetra', '/Relic/Bronze', '/Skins/BaroCape', '/Boosters/AffinityBooster3DayStoreItem'].map((ref) => ({ ref, ducats: 1, credits: 2 }));
	const mine = { parts: { 'flow@10': 1, flow: 2 }, relics: {}, progress: { '/W/Lenz': { crafted: true, mastered: true }, '/W/Gorgon': { crafted: true, mastered: false } } };
	it('says what is missing, and puts that first', () => {
		const rows = stockFor(game, offers, { '/Skins/BaroCape': { name: 'Ki’Teer Cape', image: 'cape.png' } }, mine);
		expect(rows.map((r) => [r.group, r.name, r.missing, r.have])).toEqual([
			['Mods', 'Rare', true, ''], ['Mods', 'Primed Flow', false, '3 owned'],
			['Weapons', 'Tetra', true, ''], ['Weapons', 'Gorgon', false, 'Owned, not mastered'], ['Weapons', 'Lenz', false, 'Mastered'],
			['Relics', 'Axi A5', true, ''],
			['Other', 'Affinity Booster 3 Day', null, ''], ['Other', 'Ki’Teer Cape', null, '']
		]);
	});
	it('needs names only for what is in no list', () => expect(unknownOf(game, offers)).toEqual(['/Skins/BaroCape', '/Boosters/AffinityBooster3DayStoreItem']));
});
