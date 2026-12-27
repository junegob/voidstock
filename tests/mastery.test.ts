import { describe, expect, it } from 'vitest';
import { bySection, easyMastery, inMyRelics, rankAtLeast } from '../src/lib/mastery.ts';
import { compileCraftables, placeIn } from '../src/lib/server/compile.ts';
import type { Craftable, GameData } from '../src/lib/types.ts';

const part = (id: string, n = 1) => ({ id, slug: id, name: `Fang Prime ${id}`, short: id, ducats: 45, n });
const thing = (ref: string, more: Partial<Craftable> = {}): Craftable => ({ ref, name: ref.slice(1), kind: 'Melee', mr: 0, credits: 100, hours: 12, needs: [], points: 3000, ...more });
const game: GameData = {
	where: { '/morphics': 'Mars and Pluto' },
	primes: [{ id: 'set', slug: 'fang', ref: '/fang', name: 'fang', image: null, kind: 'Melee', parts: [part('bp'), part('blade', 2)] }],
	relics: [
		{ name: 'Axi A1', vaulted: true, rewards: [{ id: 'blade', chance: 11 }], places: [] },
		{ name: 'Lith B2', vaulted: false, rewards: [{ id: 'blade', chance: 2 }], places: [{ where: 'Hepit, Void', chance: 14 }] }
	],
	craftables: [thing('/fang'), thing('/bo', { blueprint: 15000, needs: [{ ref: '/morphics', name: 'Morphics', n: 3 }] }), thing('/dojo'), thing('/hard', { blueprint: 100, mr: 9 })],
	weapons: [], stats: []
};
const names = (s: ReturnType<typeof easyMastery>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.map((x: { name: string }) => x.name)]));

describe('easy mastery', () => {
	it('goes from levelling to crafting to missing parts', () => {
		expect(names(easyMastery(game, {}, {}, {}, { '/fang': { crafted: true } })).level).toEqual(['fang']);
		expect(names(easyMastery(game, { bp: 1, blade: 2 }, {}, {}, {})).craft).toEqual(['fang']);
		expect(names(easyMastery(game, { bp: 1, blade: 1 }, {}, {}, {})).finish).toEqual(['fang']);
		expect(names(easyMastery(game, {}, {}, {}, {})).finish).toEqual([]);
	});
	it('leaves out what is mastered', () => {
		const all = Object.fromEntries(game.craftables.map((c) => [c.ref, { mastered: true }]));
		expect(names(easyMastery(game, { bp: 1, blade: 2 }, {}, {}, all))).toEqual({ level: [], craft: [], finish: [], buy: [] });
	});
	it('names the relics somebody owns, and otherwise where to get one', () => {
		const [mine] = easyMastery(game, { bp: 1 }, { 'Axi A1': 3 }, {}, {}).finish;
		expect(mine.missing).toEqual([{ id: 'blade', name: 'blade', n: 2, mine: [{ name: 'Axi A1', owned: 3, chance: 11 }], farm: { relic: 'Lith B2', where: 'Hepit, Void' } }]);
		expect(inMyRelics(mine)).toBe(true);
		expect(inMyRelics(easyMastery(game, { bp: 1 }, {}, {}, {}).finish[0])).toBe(false);
	});
	it('suggests simple blueprints, with what is still needed and where', () => {
		const { buy } = easyMastery(game, {}, {}, { '/morphics': 1 }, {});
		expect(buy.map((b) => [b.name, b.tooHigh])).toEqual([['bo', null], ['hard', 9]]);
		expect(buy[0].needs).toEqual([{ name: 'Morphics', n: 2, where: 'Mars and Pluto' }]);
	});
	it('puts parts that only vaulted relics drop last', () => {
		const two = { ...game, primes: [...game.primes, { ...game.primes[0], id: 'set2', ref: '/dojo', name: 'dojo', parts: [part('x'), part('gone')] }], relics: [...game.relics, { name: 'Neo G1', vaulted: true, rewards: [{ id: 'gone', chance: 11 }], places: [] }] };
		expect(names(easyMastery(two, { bp: 1, x: 1 }, {}, {}, {})).finish).toEqual(['fang', 'dojo']); // two blades, but from a relic that drops
	});
	it('does not claim resources it knows nothing about', () => expect(easyMastery(game, { bp: 1, blade: 2 }, {}, {}, {}).craft[0].knowsNeeds).toBe(false));
	it('waits for new game data after an update', () => expect(names(easyMastery({ ...game, where: undefined }, { bp: 1 }, {}, {}, {})).finish).toEqual([]));
});

it('knows the lowest possible rank', () => {
	const ten = Array.from({ length: 10 }, (_, i) => thing(`/${i}`));
	expect(rankAtLeast(ten, {})).toBe(0);
	expect(rankAtLeast(ten, Object.fromEntries(ten.map((t) => [t.ref, { mastered: true }])))).toBe(3); // 30,000 points; rank 3 takes 22,500, rank 4 40,000
	expect(rankAtLeast([thing('/a', { mr: 8 })], { '/a': { mastered: true } })).toBe(8);
});

it('lists Sirius and Orion once, in the sections of the codex, and knows what the Helminth takes', () => {
	const item = (name: string, category: string, type: string, productCategory: string) => ({ uniqueName: '/' + name, name, category, type, productCategory, masterable: true });
	const items = [
		item('Smeeta Kavat', 'Pets', 'Pets', 'KubrowPets'), item('Helminth Charger', 'Pets', 'Pets', 'KubrowPets'), item('Para Moa', 'Pets', 'Pets', 'Pistols'),
		item('Bo', 'Melee', 'Melee', 'Melee'), item('Itzal', 'Archwing', 'Archwing', 'SpaceSuits'), item('Voidrig', 'Warframes', 'Necramech', 'MechSuits'),
		item('Sirius & Orion', 'Warframes', 'Warframe', 'Suits'), item('Orion & Sirius', 'Warframes', 'Warframe', 'SpecialItems'),
		item('Ash Prime', 'Warframes', 'Warframe', 'Suits'), item('Excalibur Umbra', 'Warframes', 'Warframe', 'Suits'), item('Sirocco', 'Primary', 'Pistol', 'OperatorAmps'), item('Akaten', 'Primary', 'Companion Weapon', 'SentinelWeapons')
	];
	const found = compileCraftables(items, [], new Map(), new Set());
	expect(found.filter((c) => c.helminth).map((c) => c.name)).toEqual(['Sirius & Orion']);
	expect(found.sort((a, b) => bySection(a.kind, b.kind)).map((c) => [c.kind, c.name])).toEqual([
		['Warframes', 'Ash Prime'], ['Warframes', 'Excalibur Umbra'], ['Warframes', 'Sirius & Orion'],
		['Archwings and Necramechs', 'Itzal'], ['Archwings and Necramechs', 'Voidrig'], ['Melee', 'Bo'],
		['Kubrows', 'Helminth Charger'], ['Kavats', 'Smeeta Kavat'], ['MOAs and Hounds', 'Para Moa'], ['Companion weapons', 'Akaten'], ['Amps', 'Sirocco']
	]);
});

it('reads places, points and simple blueprints from the game data', () => {
	expect(placeIn('Possibly Orokin technology.\n\nLocation: Mars, Europa, and Pluto')).toBe('Mars, Europa, and Pluto');
	expect(placeIn('No place here.')).toBeNull();
	const M = '/Lotus/Types/Items/MiscItems/';
	const items = [{ uniqueName: '/bo', name: 'Bo', category: 'Melee' }, { uniqueName: '/dera', name: 'Dera', category: 'Primary' }, { uniqueName: '/rhino', name: 'Rhino', category: 'Warframes' }, { uniqueName: '/board', name: 'Runway', category: 'Misc', type: 'K-Drive Component' }].map((i) => ({ ...i, masterable: true, bpCost: 15000 }));
	const recipes = [{ resultType: '/bo', ingredients: [{ ItemType: `${M}Morphic`, ItemCount: 1 }] }, { resultType: '/dera', ingredients: [{ ItemType: '/Lotus/Types/Items/Research/EnergyComponent', ItemCount: 2 }] }];
	const found = Object.fromEntries(compileCraftables(items, recipes, new Map(), new Set()).map((c) => [c.name, [c.points, c.blueprint]]));
	expect(found).toEqual({ Bo: [3000, 15000], Dera: [3000, undefined], Rhino: [6000, undefined], Runway: [6000, undefined] });
});
