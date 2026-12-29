import { describe, expect, it } from 'vitest';
import { itemIn, keyOf, ranksOf, splitKey } from '../src/lib/items.ts';
import { compileExtras, type MarketItem } from '../src/lib/server/compile.ts';
import { game } from './database.ts';

const item = (name: string, tags: string[], rest: Partial<MarketItem> = {}): MarketItem => ({ id: name, slug: name, gameRef: '', tags, i18n: { en: { name, thumb: `a/${name}.png` } }, ...rest });

describe('mods and arcanes', () => {
	it('are taken from the market list, rarest first', () => {
		const found = compileExtras([
			item('Common', ['mod', 'common'], { maxRank: 5 }), item('Locator', ['mod']), item('Part', ['prime', 'component']), item('Primed', ['mod', 'legendary'], { maxRank: 10 }),
			item('Peculiar', ['mod', 'arcane_enhancement', 'rare'], { maxRank: 3 }), item('Veiled', ['mod', 'rare'], { subtypes: ['unrevealed', 'revealed'] })
		]);
		expect(found.map((x) => [x.name, x.kind, x.max, x.sub])).toEqual([['Primed', 'Mods', 10, undefined], ['Veiled', 'Mods', 0, 'unrevealed'], ['Peculiar', 'Arcanes', 3, undefined], ['Common', 'Mods', 5, undefined], ['Locator', 'Mods', 0, undefined]]);
		expect(found.map((x) => x.rarity)).toEqual(['Legendary', 'Riven', 'Rare', 'Common', null]);
		expect(found[0].image).toBe('Primed.png');
	});
	it('are sorted like in the game, by its data or else by their tags', () => {
		const types = { a: 'Stance Mod', b: 'Plexus Mod', c: 'Bow Arcane', d: 'Rifle Riven Mod', e: 'K-Drive Mod', f: 'Arch-Gun Mod', g: 'Shotgun Riven Mod' };
		const facts = Object.fromEntries(Object.entries(types).map(([k, type]) => [k, { type }]));
		const typed = compileExtras(Object.keys(types).map((gameRef) => item(gameRef, ['mod'], { gameRef })), facts);
		expect(Object.fromEntries(typed.map((x) => [x.id, x.type]))).toEqual({ a: 'Melee', b: 'Railjack', c: 'Primary', d: 'Rivens', e: 'Other', f: 'Archwing', g: 'Rivens' });
		const tagged = compileExtras([item('Claw', ['mod', 'claws', 'melee']), item('Gun', ['mod', 'archgun', 'archwing', 'primary']), item('Aura', ['mod', 'aura']), item('Pack', ['mod', 'syndicate']), item('Veiled', ['mod'], { subtypes: ['unrevealed', 'revealed'] })]);
		expect(Object.fromEntries(tagged.map((x) => [x.id, x.type]))).toEqual({ Claw: 'Companion', Gun: 'Archwing', Aura: 'Warframe', Pack: 'Other', Veiled: 'Rivens' });
	});
	it('are as rare as the game says, which knows more than the market', () => {
		const found = compileExtras([item('Tempo', ['arcane_enhancement'], { gameRef: '/tempo' }), item('Wrong', ['mod', 'rare'], { gameRef: '/wrong' }), item('Unknown', ['mod', 'rare'])], { '/tempo': { rarity: 'Common' }, '/wrong': { rarity: 'Uncommon' } });
		expect(found.map((x) => [x.name, x.rarity])).toEqual([['Unknown', 'Rare'], ['Wrong', 'Uncommon'], ['Tempo', 'Common']]);
	});
	it('have a key and a name for every rank', () => {
		expect([keyOf('flow', 0), keyOf('flow', 10)]).toEqual(['flow', 'flow@10']);
		expect([ranksOf({ max: 10 }), ranksOf({ max: 0 })]).toEqual([[0, 10], [0]]);
		expect([ranksOf({ max: 3, kind: 'Arcanes' }), ranksOf({ max: 0, kind: 'Arcanes' })]).toEqual([[0, 1, 2, 3], [0]]);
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
