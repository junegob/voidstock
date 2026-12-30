import { FLAT, symbolOf } from '../src/lib/server/framed.ts';
import { describe, expect, it } from 'vitest';
import { fitsTab, lastCopies, itemIn, keyOf, ranksOf, splitKey, usedUp } from '../src/lib/items.ts';
import { RETIRED, compileExtras, type MarketItem, modFacts, type WfcdMod } from '../src/lib/server/compile.ts';
import { game } from './database.ts';

const item = (name: string, tags: string[], rest: Partial<MarketItem> = {}): MarketItem => ({ id: name, slug: name, gameRef: '', tags, i18n: { en: { name, thumb: `a/${name}.png` } }, ...rest });

describe('mods and arcanes', () => {
	it('are taken from the market list, rarest first', () => {
		const found = compileExtras([
			item('Common', ['mod', 'common'], { maxRank: 5 }), item('Locator', ['mod']), item('Part', ['prime', 'component']), item('Primed', ['mod', 'legendary'], { maxRank: 10 }),
			item('Energize', ['arcane_enhancement', 'rare'], { maxRank: 3 }), item('Veiled', ['mod', 'rare'], { subtypes: ['unrevealed', 'revealed'] })
		]);
		expect(found.map((x) => [x.name, x.kind, x.max, x.sub])).toEqual([['Primed', 'Mods', 10, undefined], ['Veiled', 'Mods', 0, 'unrevealed'], ['Energize', 'Arcanes', 3, undefined], ['Common', 'Mods', 5, undefined], ['Locator', 'Mods', 0, undefined]]);
		expect(found.map((x) => x.rarity)).toEqual(['Legendary', 'Riven', 'Rare', 'Common', null]);
		expect(found[0].image).toBe('Primed.png');
	});
	it('are sorted like in the game, by its data or else by their tags', () => {
		const types = { a: 'Stance Mod', b: 'Plexus Mod', c: 'Bow Arcane', d: 'Rifle Riven Mod', e: 'K-Drive Mod', f: 'Arch-Gun Mod', g: 'Shotgun Riven Mod', h: 'Arch-Melee Mod', i: 'Archwing Mod', j: 'Necramech Mod' };
		const facts = Object.fromEntries(Object.entries(types).map(([k, type]) => [k, { type }]));
		const typed = compileExtras(Object.keys(types).map((gameRef) => item(gameRef, ['mod'], { gameRef })), facts);
		expect(Object.fromEntries(typed.map((x) => [x.id, x.type]))).toEqual({ a: 'Melee', b: 'Railjack', c: 'Primary', d: 'Rivens', e: 'Vehicles', f: 'Archgun', h: 'Archmelee', i: 'Vehicles', j: 'Vehicles', g: 'Rivens' });
		const tagged = compileExtras([item('Claw', ['mod', 'claws', 'melee']), item('Gun', ['mod', 'archgun', 'archwing', 'primary']), item('Aura', ['mod', 'aura']), item('Pack', ['mod', 'syndicate'], { gameRef: '/pack' }), item('Veiled', ['mod'], { subtypes: ['unrevealed', 'revealed'] })]);
		expect(Object.fromEntries(tagged.map((x) => [x.id, x.type]))).toEqual({ Claw: 'Beast', Gun: 'Archgun', Aura: 'Warframe', Pack: '', Veiled: 'Rivens' });
	});
	it('are as rare as the game says, which knows more than the market', () => {
		const found = compileExtras([item('Tempo', ['arcane_enhancement'], { gameRef: '/tempo' }), item('Wrong', ['mod', 'rare'], { gameRef: '/wrong' }), item('Unknown', ['mod', 'rare'])], { '/tempo': { rarity: 'Common' }, '/wrong': { rarity: 'Uncommon' } });
		expect(found.map((x) => [x.name, x.rarity])).toEqual([['Unknown', 'Rare'], ['Wrong', 'Uncommon'], ['Tempo', 'Common']]);
	});
	it('tell Antique mods from Tektolyst arcanes, and know that Peculiars are mods', () => {
		const found = compileExtras([
			item('Bloom', ['mod', 'arcane_enhancement', 'warframe'], { gameRef: '/bloom' }), item('Ubri', ['mod', 'any'], { gameRef: '/Upgrades/Mods/Antiques/X' }),
			item('Zid-an', ['arcane_enhancement'], { gameRef: '/Upgrades/CosmeticEnhancers/Antiques/Y' })
		], { '/bloom': { type: 'Peculiar Mod' } });
		expect(found.map((x) => [x.name, x.kind, x.type, !!x.arcane])).toEqual([['Bloom', 'Mods', 'Warframe', false], ['Ubri', 'Mods', 'Antique', false], ['Zid-an', 'Arcanes', 'Tektolyst artifacts', true]]);
	});
	it('include mods that are not on the market, but only real ones', () => {
		const mod = (name: string, rest: Partial<WfcdMod> = {}): WfcdMod => ({ uniqueName: `/Lotus/Upgrades/Mods/${name}`, name, type: 'Warframe Mod', rarity: 'Legendary', imageName: `${name}.jpg`, fusionLimit: 10, introduced: { name: 'Update 23.0' }, ...rest });
		const mods = [mod('Umbral Fiber'), mod('Flow'), mod('Hidden', { excludeFromCodex: true }), mod('Later', { introduced: { name: 'TBA' } }), mod('Never', { introduced: undefined }), mod('Umbra', { type: 'Mod Set Mod' })];
		const found = compileExtras([item('Flow', ['mod', 'rare'])], Object.fromEntries(mods.map((m) => [m.uniqueName, modFacts(m)])));
		expect(found.map((x) => [x.name, x.type, x.max, !!x.unlisted])).toEqual([['Umbral Fiber', 'Warframe', 10, true], ['Flow', '', 0, false]]);
	});
	it('tell beasts from robotic companions, and know what fits both', () => {
		const pets = { Swipe: 'Kavat Claws', Hunt: 'Huras Kubrow', Recovery: 'BEAST', Trample: 'Helminth Charger', Case: 'Carrier', Array: 'ROBOTIC', Audit: 'Hound', Vitality: 'COMPANION' };
		const facts = { ...Object.fromEntries(Object.entries(pets).map(([k, pet]) => [k, { type: 'Companion Mod', pet }])), Frenzied: { type: 'Posture Mod' } };
		const found = Object.fromEntries(compileExtras(Object.keys(facts).map((gameRef) => item(gameRef, ['mod'], { gameRef })), facts).map((x) => [x.id, x.type]));
		expect(found).toEqual({ Swipe: 'Beast', Hunt: 'Beast', Recovery: 'Beast', Trample: 'Beast', Case: 'Robotic', Array: 'Robotic', Audit: 'Robotic', Vitality: 'Companion', Frenzied: 'Beast' });
		expect(['Beast', 'Robotic', 'Melee'].map((tab) => fitsTab('Companion', tab))).toEqual([true, true, false]);
	});
	it('put the Peculiar mods among the legendary ones', () => {
		const found = compileExtras([item('Primed Flow', ['mod', 'legendary']), item('Rare', ['mod', 'rare']), item('Peculiar Bloom', ['mod', 'arcane_enhancement'], { gameRef: '/CosmeticEnhancers/Peculiars/X' }), item('Archon Vitality', ['mod', 'legendary'])]);
		expect(found.map((x) => [x.name, x.rarity])).toEqual([['Archon Vitality', 'Legendary'], ['Peculiar Bloom', 'Peculiar'], ['Primed Flow', 'Legendary'], ['Rare', 'Rare']]);
	});
	it('start with the galvanized and amalgam mods, as in the game', () => {
		const found = compileExtras([item('Primed Shred', ['mod', 'legendary']), item('Vital Sense', ['mod', 'rare']), item('Amalgam Serration', ['mod', 'rare']), item('Galvanized Chamber', ['mod', 'rare'])]);
		expect(found.map((x) => x.name)).toEqual(['Galvanized Chamber', 'Amalgam Serration', 'Primed Shred', 'Vital Sense']);
	});
	it('keep the retired sentinel mods', () => {
		expect(compileExtras([], RETIRED).map((x) => [x.id, x.name, x.type, x.rarity, x.max, x.unlisted])).toEqual([
			['wf-Retarget', 'Retarget', 'Robotic', 'Common', 5, true], ['wf-Striker', 'Striker', 'Robotic', 'Common', 5, true],
			['wf-SwiftDeth', 'Swift Deth', 'Robotic', 'Common', 5, true], ['wf-Warrior', 'Warrior', 'Robotic', 'Common', 5, true]
		]);
	});
	it('know Scan Aquatic Lifeforms, which the game data leaves out, and correct it', () => {
		const [found] = compileExtras([item('Scan Aquatic Lifeforms', ['mod'], { gameRef: '/Lotus/Types/Sentinels/SentinelPrecepts/LocateCreatures' })]);
		expect([found.type, found.rarity]).toEqual(['Robotic', 'Common']);
		const ref = '/Lotus/Types/Sentinels/SentinelPrecepts/GhostAugmentCard'; // filed under Warframe there
		expect(compileExtras([item('Ambush', ['mod'], { gameRef: ref })], { [ref]: { type: 'Warframe Mod', rarity: 'Rare' } })[0]).toMatchObject({ type: 'Robotic', rarity: 'Rare' });
		const shells = '/Lotus/Upgrades/Mods/Rifle/Event/CorpusArena/SupraCorpusArenaMod'; // for the Detron, but filed under Primary there
		expect(compileExtras([item('Thermagnetic Shells', ['mod'], { gameRef: shells })], { [shells]: { type: 'Primary Mod' } })[0].type).toBe('Secondary');
		expect(compileExtras([item('Galvanized Elementalist', ['mod', 'primary', 'shotgun'], { gameRef: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeStatusChanceSPSubMod' })])[0].type).toBe('Melee');
	});
	it('keep one copy, of the highest rank that is not for sale', () => {
		const extras = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
		expect(lastCopies(extras, { a: 3, 'a@5': 2, b: 1, blade: 4 }, {})).toEqual({ 'a@5': 1, b: 1 });
		expect(lastCopies(extras, { a: 3, 'a@5': 2, b: 1 }, { 'a@5': 2, b: 1 })).toEqual({ a: 1 });
	});
	it('know that Requiem and antivirus mods are full at rank 0', () => {
		const ref = '/Lotus/Upgrades/Mods/';
		const made = compileExtras([item('Khra', ['mod'], { gameRef: ref + 'Immortal/ImmortalEightMod', maxRank: 3 }), item('Quick Correct', ['mod'], { gameRef: ref + 'DataSpike/Potency/GainAntivirusSmallOnSingleUseMod', maxRank: 3 }), item('Untraceable', ['mod'], { gameRef: ref + 'DataSpike/Cipher/OnHackInvisMod' }), item('Flow', ['mod'], { gameRef: ref + 'Warframe/Flow', maxRank: 5 })]);
		expect(Object.fromEntries(made.map((x) => [x.name, [!!x.charges, ranksOf(x)]]))).toEqual({ Khra: [true, [0]], 'Quick Correct': [true, [0]], Untraceable: [false, [0]], Flow: [false, [0, 5]] });
		const khra = made.find((x) => x.name === 'Khra')!;
		expect([0, 2, 3].map((r) => usedUp(khra, r))).toEqual([false, false, true]);
		expect(lastCopies([{ id: 'k', charges: true }], { k: 2, 'k@1': 1, 'k@3': 4 }, {})).toEqual({ k: 1 });
		expect(lastCopies([{ id: 'k', charges: true }], { k: 2, 'k@1': 1, 'k@3': 4 }, { k: 2 })).toEqual({ 'k@1': 1 });
	});
	it('leave out what is not one mod', () => expect(compileExtras([item('Grendel Chassis Locator', ['mod', 'locator'], { gameRef: '/GrendelKeyA' }), item('Arbiters of Hexis Augment Mod', ['syndicate', 'mod', 'rare'], { gameRef: '' })])).toEqual([]));
	it('get the symbol from the game when the picture on the market is outdated', () => {
		const pic = (name: string, thumb: string) => { const i = item(name, ['arcane_enhancement'], { gameRef: '/' + name }); return { ...i, i18n: { en: { ...i.i18n.en, thumb: 'thumbs/' + thumb } } }; };
		const old = 'secondary_merciless.3269867879aabaa2cb4c47af6302ea4e.128x128.png';
		const facts = { '/Merciless': { imageName: 'WarcrimesA.png' }, '/New': { imageName: 'New.png' } };
		const all = [pic('Merciless', old), pic('New', 'new.0123.128x128.png'), ...FLAT.map((f) => pic(f, f))];
		const image = (items: typeof all, about = facts as Record<string, { imageName: string }>, name = 'Merciless') => compileExtras(items, about).find((x) => x.name === name)?.image;
		expect([image(all), image(all, facts, 'New')]).toEqual(['framed-WarcrimesA.png.svg', 'new.0123.128x128.png']);
		expect(symbolOf(image(all)!)).toBe('WarcrimesA.png');
		// Without the symbol or the frame, the old picture has to do.
		expect([image(all, {}), image(all.slice(0, 3)), image(all, { '/Merciless': { imageName: '../x".png' } })]).toEqual([old, old, old]);
	});
	it('have a key and a name for every rank', () => {
		expect([keyOf('flow', 0), keyOf('flow', 10)]).toEqual(['flow', 'flow@10']);
		expect([ranksOf({ max: 10 }), ranksOf({ max: 0 })]).toEqual([[0, 10], [0]]);
		expect([ranksOf({ max: 3, arcane: true }), ranksOf({ max: 0, arcane: true })]).toEqual([[0, 1, 2, 3], [0]]);
		expect(itemIn(game, 'flow')).toMatchObject({ name: 'Primed Flow, rank 0', plain: 'Primed Flow', rank: 0, set: false });
		expect(itemIn(game, 'flow@10')).toMatchObject({ name: 'Primed Flow, rank 10', plain: 'Primed Flow', rank: 10 });
		expect(itemIn(game, 'mercy')).toMatchObject({ name: 'Swift Mercy', rank: null });
	});
	it('have one key only, and no rank that does not exist', () => {
		for (const key of ['flow@0', 'flow@01', 'flow@11', 'flow@', 'flow@x', '@5', '', 'mercy@1', 'blade@1', 'fang-set@1', 'nothing']) expect(itemIn(game, key), key).toBeNull();
		expect(splitKey('a@b@1')).toBeNull();
	});
	it('are found next to prime parts and sets', () => {
		expect(itemIn(game, 'blade')).toMatchObject({ name: 'Fang Prime blade', set: false, rank: null });
		expect(itemIn(game, 'fang-set')).toMatchObject({ name: 'Fang Prime Set', set: true });
	});
});
