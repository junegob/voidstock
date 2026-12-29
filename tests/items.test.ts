import { describe, expect, it } from 'vitest';
import { itemIn, keyOf, ranksOf, splitKey } from '../src/lib/items.ts';
import { compileExtras, type MarketItem } from '../src/lib/server/compile.ts';
import { game } from './database.ts';

const item = (name: string, tags: string[], rest: Partial<MarketItem> = {}): MarketItem => ({ id: name, slug: name, gameRef: '', tags, i18n: { en: { name, thumb: `a/${name}.png` } }, ...rest });

describe('mods and arcanes', () => {
	it('are taken from the market list, rarest first', () => {
		const found = compileExtras([
			item('Common', ['mod', 'common'], { maxRank: 5 }), item('Part', ['prime', 'component']), item('Primed', ['mod', 'legendary'], { maxRank: 10 }),
			item('Peculiar', ['mod', 'arcane_enhancement', 'rare'], { maxRank: 3 }), item('Veiled', ['mod', 'rare'], { subtypes: ['unrevealed', 'revealed'] })
		]);
		expect(found.map((x) => [x.name, x.kind, x.max, x.sub])).toEqual([['Primed', 'Mods', 10, undefined], ['Peculiar', 'Arcanes', 3, undefined], ['Veiled', 'Mods', 0, 'unrevealed'], ['Common', 'Mods', 5, undefined]]);
		expect(found[0].image).toBe('Primed.png');
	});
	it('have a key and a name for every rank', () => {
		expect([keyOf('flow', 0), keyOf('flow', 10)]).toEqual(['flow', 'flow@10']);
		expect([ranksOf({ max: 10 }), ranksOf({ max: 0 })]).toEqual([[0, 10], [0]]);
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
