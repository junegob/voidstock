import { readAmount } from '../src/lib/amount.ts';
import { describe, expect, it } from 'vitest';
import { bySection, easyMastery, gist, inMyRelics, chartPoints, byPlanet, pieceName, placeOf, pointsOf, rankAtLeast, rankFor, rankName, resourceList, wayTo } from '../src/lib/mastery.ts';
import { compileMissions, compileCraftables, compileOrigins, compileRelics, placeIn, PLEXUS } from '../src/lib/server/compile.ts';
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
		expect(easyMastery(game, {}, {}, {}, { '/hard': { crafted: true } }).level[0].tooHigh).toBeNull();
		expect(names(easyMastery(game, { bp: 1, blade: 2 }, {}, {}, {})).craft).toEqual(['fang']);
		expect(names(easyMastery(game, { bp: 1, blade: 1 }, {}, {}, {})).finish).toEqual(['fang']);
		expect(names(easyMastery(game, {}, {}, {}, {})).finish).toEqual([]);
	});
	it('leaves out what is mastered', () => {
		const all = Object.fromEntries(game.craftables.map((c) => [c.ref, { mastered: true }]));
		expect(names(easyMastery(game, { bp: 1, blade: 2 }, {}, {}, all))).toEqual({ level: [], craft: [], finish: [], buy: [], frames: [], more: [] });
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
		expect(buy[0].needs).toEqual([{ name: 'Morphics', n: 2, rare: true, where: 'Mars and Pluto' }]);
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
	expect(rankAtLeast(ten, {}, { Piloting: 10, Combat: 5 })).toBe(3); // 22,500 points
	const forty = [thing('/k', { points: 7500, forty: true })];
	expect([rankAtLeast(forty, { '/k': { mastered: true } }), rankAtLeast(forty, { '/k': { mastered: true, maxed: true } })]).toEqual([1, 2]);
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

describe('regular gear', () => {
	it('has the places its blueprint and parts come from', () => {
		const origins = compileOrigins(
			[
				{ place: 'Venus/Fossa (<b>Assassination</b>)', item: 'Rhino Chassis Blueprint', chance: 38.72 }, { place: 'Venus/Fossa (<b>Assassination</b>)', item: 'Rhino Systems Blueprint', chance: '22.56' },
				{ place: 'Venus/Fossa (<b>Assassination</b>)', item: 'Rhino Prime Systems Blueprint', chance: 50 }, { place: 'Earth/Mantle (<b>Capture</b>)', item: 'Rhino Charge', chance: 5 },
				{ place: 'Elite Sanctuary Onslaught, Rotation A', item: 'Braton Vandal Barrel', chance: 2.51 }
			],
			{ '/ignis-bp': {} }, { '/Lotus/Shops/Zariman/ArchimedeanVoidEclipseManifest': { items: [{ storeItem: '/Lotus/StoreItems/Voruna' }] }, '/Lotus/Shops/Events/Party': { items: [{ storeItem: '/Lotus/StoreItems/Basmu' }] } }
		);
		const item = (name: string, category = 'Primary', more = {}) => ({ uniqueName: '/Lotus/' + name, name, category, masterable: true, ...more });
		const found = compileCraftables(
			[item('Rhino', 'Warframes', { bpCost: 35000, marketCost: 375 }), item('Vauban', 'Warframes', { bpCost: 35000, marketCost: 1 }), item('Ignis', 'Primary', { bpCost: 15000 }), item('Braton'), item('Braton Vandal'), item('Voruna', 'Warframes'), item('Basmu'), item('Kuva Hek')],
			[{ blueprint: '/ignis-bp', resultType: '/Lotus/Ignis', ingredients: [] }], new Map(), new Set(), origins
		);
		expect(Object.fromEntries(found.map((c) => [c.name, c.from!.map((f) => `${f.what}: ${f.where}${f.chance ? ` ${f.chance}` : ''}`)]))).toEqual({
			Rhino: ['Blueprint: market, 35,000 credits', 'Chassis, Systems: Fossa, Venus (Assassination) 22.56'],
			Vauban: ['Blueprint: market, 35,000 credits', 'Parts: see the wiki'],
			Ignis: ['Blueprint: clan research'], Braton: [], 'Braton Vandal': ['Barrel: Elite Sanctuary Onslaught, Rotation A 2.51'],
			Voruna: ['Sold: Archimedean Yonta on the Zariman'], Basmu: [], 'Kuva Hek': ['Reward: Kuva Liches']
		});
	});
	it('is suggested quickest first, but what can be crafted right now leads', () => {
		const market = [{ what: 'Blueprint', where: 'market, 1 credits' }];
		const all = { ...game, craftables: [
			thing('/far', { from: [{ what: 'Blueprint', where: 'x', chance: 2 }] }), thing('/near', { from: [{ what: 'Blueprint', where: 'x', chance: 50 }] }), thing('/unknown'),
			thing('/ready', { from: [{ what: 'Blueprint', where: 'x', chance: 1 }], needs: [{ ref: '/cell', name: 'Orokin Cell', n: 1 }] }),
			thing('/frame', { kind: 'Warframes', from: market }), thing('/gone', { name: 'Skana Prime' })
		] };
		const s = names(easyMastery(all, {}, {}, { '/cell': 1, credits: 100 }, {}));
		expect(s.more).toEqual(['ready', 'near', 'far', 'unknown']);
		expect(s.frames).toEqual(['frame']);
		expect(names(easyMastery(all, {}, {}, { '/cell': 1, credits: 99 }, {})).more).toEqual(['near', 'far', 'ready', 'unknown']); // one credit short
		expect(names(easyMastery(all, {}, {}, {}, { '/near': { crafted: true } })).level).toEqual(['near']);
	});
	it('knows the blueprint and parts, under the names players know', () => {
		const item = (name: string) => ({ uniqueName: '/' + name, name, category: 'Melee', masterable: true });
		const made = (resultType: string, ...refs: string[]) => ({ blueprint: resultType + 'Blueprint', resultType, ingredients: refs.map((r) => ({ ItemType: r[0] === '/' ? r : '/Lotus/Types/Recipes/Weapons/WeaponParts/' + r, ItemCount: 1 })) });
		const { drops } = compileOrigins([{ place: 'Earth/Plains (<b>Ghoul</b>)', item: 'Ghoulsaw Grip', chance: 5 }, { place: 'x', item: 'Ghoulsaw Blade', chance: 5 }, { place: 'Uranus/Angel (Skirmish)', item: 'Wrath Blade Blueprint', chance: 14 }], {}, {});
		const found = compileCraftables([item('Ghoulsaw'), item('Pride'), item('Wrath'), item('Volt'), item('Chroma'), item('Bo'), item('Fang Prime')], [
			made('/Ghoulsaw', 'GrnGhoulSawBlade', 'GrnGhoulSawHandle'), { ...made('/Pride', 'SiriusScytheBlade', 'OrionScytheBlade'), blueprint: '/SiriusScytheBlueprint' }, { ...made('/Wrath', 'OrionScytheBlade', 'SiriusScytheBlade'), blueprint: '/OrionScytheBlueprint' }, made('/Volt', 'VOLTHelmetComponent'), made('/Chroma', 'ChromaHelmetComponent', 'VOLTHelmetComponent'),
			made('/Bo', '/Lotus/Types/Items/MiscItems/Morphic'), made('/Fang Prime', 'FangPrimeBlade')
		], new Map(), new Set(), { ...compileOrigins([], {}, {}), drops });
		expect(Object.fromEntries(found.map((c) => [c.name, c.pieces?.map((p) => p.name).join(', ')]))).toEqual({
			Bo: 'Blueprint', Chroma: 'Blueprint, Neuroptics, Volt Neuroptics', 'Fang Prime': undefined, Ghoulsaw: 'Blueprint, Blade, Grip', Pride: 'Blueprint, Blade, Wrath Blade', Volt: 'Blueprint, Neuroptics', Wrath: 'Blueprint, Blade, Pride Blade'
		});
		const pride = found.find((c) => c.name === 'Pride')!;
		expect(pride.pieces!.map((p) => pieceName('Pride', p))).toEqual(['Pride Blueprint', 'Pride Blade', 'Wrath Blade']);
		expect(placeOf(pride, pride.pieces![2])).toBe('Angel, Uranus (Skirmish), 14%');
		expect(found.find((c) => c.name === 'Ghoulsaw')!.needs).toEqual([]);
	});
	it('lists the Grimoire once: the one with a blueprint', () => {
		const item = (uniqueName: string) => ({ uniqueName, name: 'Grimoire', category: 'Secondary', masterable: true });
		const found = compileCraftables([item('/TnDoppelgangerGrimoire'), item('/TnGrimoire')], [{ blueprint: '/b', resultType: '/TnGrimoire', ingredients: [] }], new Map(), new Set());
		expect(found.map((c) => c.ref)).toEqual(['/TnGrimoire']);
	});
	it('knows what the dataset forgets, and what goes to 40', () => {
		const item = (uniqueName: string, name: string, category: string, type: string, more = {}) => ({ uniqueName, name, category, type, masterable: false, ...more });
		const items = [
			item('/Lotus/Weapons/Corpus/OperatorAmplifiers/Set1/Barrel/CorpAmpSet1BarrelPartA', 'Cantic Prism', 'Misc', 'Amp'), item('/Lotus/Weapons/Corpus/OperatorAmplifiers/Set1/Grip/CorpAmpSet1GripPartC', 'Certus Brace', 'Misc', 'Amp'),
			item('/Lotus/Weapons/Infested/Pistols/InfKitGun/Barrels/InfBarrelEgg/InfModularBarrelEggPart', 'Sporelacer', 'Misc', 'Pistol'), item('/Khora', 'Khora', 'Warframes', 'Warframe', { masterable: true }),
			item('/Lotus/Powersuits/Khora/Kavat/KhoraKavatPowerSuit', 'Venari', 'Pets', 'Warframe', { productCategory: 'SpecialItems' }), PLEXUS,
			item('/Bramma', 'Kuva Bramma', 'Primary', 'Rifle', { masterable: true, maxLevelCap: 40 })
		];
		const found = compileCraftables(items, [], new Map(), new Set());
		expect(found.map((c) => [c.name, c.kind, c.points, !!c.forty])).toEqual([['Cantic Prism', 'Amps', 3000, false], ['Khora', 'Warframes', 6000, false], ['Kuva Bramma', 'Primary', 3000, true], ['Plexus', 'Railjack', 6000, false], ['Sporelacer', 'Kitguns', 3000, false], ['Venari', 'Kavats', 6000, false]]);
		const data = { ...game, craftables: found };
		expect(names(easyMastery(data, {}, {}, {}, {})).level).toEqual([]);
		expect(names(easyMastery(data, {}, {}, {}, { '/Khora': { crafted: true } })).level).toEqual(['Khora', 'Venari']);
	});
	it('calculates the rank, with missions', () => {
		expect([0, 2499, 2500, 2_249_999, 2_250_000, 2_397_500, 3_135_000].map(rankFor)).toEqual([0, 0, 1, 29, 30, 31, 36]);
		expect([rankName(30), rankName(32)]).toEqual(['Mastery Rank 30', 'Legendary 2']);
		const items = Array.from({ length: 30 }, (_, i) => ({ ref: `/${i}`, points: 3000 }));
		const all = Object.fromEntries(items.map((i) => [i.ref, { mastered: true }])); // 90,000 points, which is rank 6
		expect(pointsOf(items, all, { Piloting: 2 })).toBe(93_000);
		const word = { '/e': 'Earth', '/m': 'Mars', '/a': 'Mantle', '/b': 'Pacific', '/j': 'MARS JUNCTION', '/t': 'CAPTURE', '/s': 'Saya' };
		const chart = compileMissions({
			M1: { name: '/a', systemName: '/m', missionName: '/t', masteryExp: 24 }, J: { name: '/j', systemName: '/e', missionType: 'MT_JUNCTION', masteryExp: 0 },
			E1: { name: '/b', systemName: '/e', missionName: '/t', masteryExp: 16 }, E2: { name: '/s', systemName: '/e', masteryExp: 0 },
			H: { name: '/a', systemName: '/e', missionType: 'MT_PVP', nodeType: 3, nextNodes: ['B'] }, B: { name: '/a', systemName: '/v', missionName: '/t', hidden: true }, I: { name: '/a', systemName: '/e', nodeType: 1 }, X: { name: '/a', systemName: '/e', hidden: true },
			P: { name: '/a', systemName: '/v', missionName: '/t' }, Z: { name: '/a', systemName: '/h', missionName: '/t' }
		}, { ...word, '/v': 'Veil Proxima', '/h': 'Höllvania' });
		expect(byPlanet(chart).slice(2).map(([p, list]) => [p, list.length])).toEqual([['Duviri', 1], ['Höllvania, 1999', 1], ['Fornax, Tau', 6], ['Perita, Tau', 6], ['Veil Proxima', 2]]);
		// The patch notes: 1,000 for each region, and again on the Steel Path.
		expect(chartPoints(chart, Object.fromEntries(chart.filter((m) => m.planet.endsWith('Tau')).map((m) => [m.id, 2])))).toBe(4000);
		expect(compileMissions({}, {})).toEqual([]);
		expect(byPlanet(chart).slice(0, 2).map(([p, list]) => [p, list.map((m) => `${m.name} ${m.type} ${m.points}`)])).toEqual([['Earth', ['Pacific Capture 16', 'Saya Mission 0', 'Mars Junction Junction 1000']], ['Mars', ['Mantle Capture 24']]]);
		expect(chartPoints(chart, { E1: 1, J: 2, gone: 2 })).toBe(2016);
		expect(rankAtLeast([], {}, {}, 2500)).toBe(1);
	});
	it('uses the parts somebody has', () => {
		const pieces = [{ id: 'bp', name: 'Blueprint', n: 1 }, { id: 'ch', name: 'Chassis', n: 1 }];
		const all = { ...game, craftables: [thing('/rhino', { kind: 'Warframes', pieces, from: [{ what: 'Chassis, Systems', where: 'Fossa', chance: 22.6 }] })] };
		const s = (gear: Record<string, number>) => easyMastery(all, {}, {}, {}, {}, gear);
		expect(names(s({})).frames).toEqual(['rhino']);
		expect(s({ bp: 1 }).finish[0].missing).toEqual([{ id: 'ch', name: 'Chassis', n: 1, mine: [], farm: null, where: 'Fossa, 23%' }]);
		expect(names(s({ bp: 1, ch: 1 })).craft).toEqual(['rhino']);
	});
	it('counts what the next rank takes', () => {
		const all = easyMastery(game, { bp: 1, blade: 2 }, {}, {}, { '/bo': { crafted: true } }); // bo to level, fang to craft, dojo to find
		expect(wayTo(all, 3000)).toEqual({ n: 1, levelling: true });
		expect(wayTo(all, 3001)).toEqual({ n: 2, levelling: false });
		expect(wayTo(all, 9000)).toEqual({ n: 3, levelling: false });
		expect(wayTo(all, 9001)).toBeNull(); // the rank is too low for hard
	});
	it('is summed up in one line', () => {
		const first = (from: Craftable['from'], more: Partial<Craftable> = {}) => gist(easyMastery({ ...game, craftables: [thing('/a', { from, ...more })] }, {}, {}, {}, {}).more[0], 'more');
		const at = (what: string, where: string) => ({ what, where, chance: 5 });
		expect(first([{ what: 'Blueprint', where: 'market, 35,000 credits' }, at('Systems', 'Granum Void, Rotation C')], { needs: [{ ref: '/cell', name: 'Orokin Cell', n: 1 }] })).toBe('Granum Void · 1 resource missing');
		expect(first([at('Systems', 'Everview Arc, Rotation C'), at('Chassis', 'Oro Works, Rotation C'), at('Blueprint', 'Tuvul')], { mr: 9 })).toBe('Everview Arc and 2 other places · needs mastery rank 9');
		expect(first([{ what: 'Blueprint', where: 'market, 100 credits' }])).toBe('Market, 100 credits');
		expect(first([])).toBe('Source unknown, see the wiki');
		expect(gist(easyMastery(game, { bp: 1 }, { 'Axi A1': 3 }, {}, {}).finish[0], 'finish')).toBe('Blade missing · in your relics');
		expect(gist(easyMastery(game, {}, {}, {}, {}).buy[0], 'buy')).toBe('15,000 credits · 1 resource missing');
	});
	it('needs resources, not parts and other weapons', () => {
		const needs = [{ ref: '/bronco', name: 'Bronco', n: 2 }, { ref: '/x', name: 'Bronco Barrel', n: 1 }, { ref: '/cell', name: 'Orokin Cell', n: 1 }];
		expect(resourceList([thing('/bronco', { name: 'Bronco' }), thing('/ak', { needs })])).toEqual([{ ref: '/cell', name: 'Orokin Cell' }]);
	});
});

it('has Requiem Eterna, and counts the relics it replaced as vaulted', () => {
	const rewards = [{ chance: 9.5, item: { warframeMarket: { id: 'lohk' } } }];
	const { relics } = compileOrigins([{ place: 'Kuva Siphon', item: 'Requiem Eterna Relic', chance: 50 }, { place: 'Kuva Flood', item: 'Requiem Eterna Relic', chance: 100 }], {}, {});
	const found = compileRelics([{ uniqueName: '/1', name: 'Requiem I Intact', locations: [], rewards }, { uniqueName: '/1r', name: 'Requiem I Radiant', rewards }, { uniqueName: '/e', name: 'Requiem Eterna Relic', locations: [], rewards }, { uniqueName: '/x', name: 'Requiem Relic', rewards: [] }], relics);
	expect(found.map((r) => [r.name, r.vaulted, r.places])).toEqual([
		['Requiem Eterna', false, [{ where: 'Kuva Flood', chance: 100 }, { where: 'Kuva Siphon', chance: 50 }]], ['Requiem I', true, []]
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

it('reads amounts the way people type them', () => {
	expect(['250k', '1.5m', '1,5M', '250,000', '250.000', '1 200', '', '2b'].map((t) => readAmount(t, 7))).toEqual([250_000, 1_500_000, 1_500_000, 250_000, 250_000, 1200, 0, 2_000_000_000]);
	expect([readAmount('+500', 700), readAmount('-1k', 700), readAmount('99b')]).toEqual([1200, 0, 9_999_999_999]);
	expect(['abc', '5x', '1.2.3', '--5'].map((t) => readAmount(t))).toEqual([null, null, null, null]);
});
