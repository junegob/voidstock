import { describe, expect, it } from 'vitest';
import { neededParts, rankRewards, suggestRelics } from '../src/lib/rewards.ts';
import type { Price, Prime } from '../src/lib/types.ts';

const part = (id: string, n = 1) => ({ id, slug: id, name: id, short: id, ducats: 45, n });
const prime = (name: string, ...parts: ReturnType<typeof part>[]): Prime => ({ id: name, slug: name, ref: '/' + name, name, image: null, kind: 'Melee', parts });
const primes = [prime('Fang', part('fang-bp'), part('fang-blade', 2)), prime('Lex', part('lex-bp'), part('lex-barrel'))];
const at = (suggested: number | null): Price => ({ suggested, offers: [], at: 0 });
const offer = (id: string, ducats = 45) => ({ id, name: id, ducats });
const order = (...a: Parameters<typeof rankRewards>) => rankRewards(...a).list.map((r) => r.id);

describe('what is still missing', () => {
	it('counts copies, goals and the last part', () => {
		expect(neededParts(primes, { 'fang-bp': 1, 'fang-blade': 1 }, { '/Fang': { goal: true } })).toEqual({
			'fang-blade': { set: 'Fang', goal: true, last: true }, 'lex-bp': { set: 'Lex', goal: false, last: false }, 'lex-barrel': { set: 'Lex', goal: false, last: false }
		});
	});
	it('ignores what was crafted or mastered', () => expect(neededParts(primes, {}, { '/Fang': { crafted: true }, '/Lex': { mastered: true } })).toEqual({}));
	it('prefers the goal when two sets share a part', () => {
		const two = [prime('A', part('x')), prime('B', part('x'), part('y'))];
		expect(neededParts(two, {}, { '/B': { goal: true } }).x).toEqual({ set: 'B', goal: true, last: false });
	});
});

describe('which reward to take', () => {
	const goal = { 'fang-blade': { set: 'Fang', goal: true, last: true } };
	it('a goal beats platinum, platinum beats ducats', () => {
		const { list, unsure } = rankRewards([offer('junk', 100), offer('pricey'), offer('fang-blade')], goal, { junk: at(2), pricey: at(60), 'fang-blade': at(3) }, 5);
		expect(list.map((r) => [r.id, r.reason])).toEqual([['fang-blade', 'Worth 3 p, the last part for your goal Fang'], ['pricey', 'Worth 60 p'], ['junk', 'Worth 2 p, 100 ducats']]);
		expect(unsure).toEqual([]);
	});
	it('a set without a goal does not beat a better price', () => {
		const need = { a: { set: 'Lex', goal: false, last: false } };
		expect(order([offer('a'), offer('b')], need, { a: at(10), b: at(40) }, 5)).toEqual(['b', 'a']);
		expect(order([offer('b'), offer('a')], need, { a: at(40), b: at(40) }, 5)).toEqual(['a', 'b']);
	});
	it('below the limit a missing part comes first, then ducats', () => {
		expect(order([offer('x', 15), offer('y', 100), offer('z', 15)], { z: { set: 'Lex', goal: false, last: false } }, { x: at(4), y: at(1), z: at(1) }, 5)).toEqual(['z', 'y', 'x']);
	});
	it('says when a missing price could change the answer', () => {
		expect(rankRewards([offer('a'), offer('b')], {}, { a: at(20), b: at(null) }, 5).unsure).toEqual(['b']);
		expect(rankRewards([offer('a')], {}, {}, 5).list[0].reason).toBe('No price yet');
		expect(rankRewards([offer('fang-blade'), offer('b')], goal, {}, 5).unsure).toEqual([]);
	});
});

describe('which relic to open next', () => {
	const parts = new Map([offer('g1'), offer('g2'), offer('gold', 100), offer('need', 15), offer('junk', 15)].map((o) => [o.id, o]));
	const relic = (name: string, ...rewards: [string, number][]) => ({ name, rewards: rewards.map(([id, chance]) => ({ id, chance })) });
	const goal = (last = false) => ({ set: 'Fang', goal: true, last });
	const need = { need: { set: 'Lex', goal: false, last: false } };
	const prices = { g1: at(3), g2: at(3), gold: at(100), need: at(2), junk: at(1) };
	const pool = [relic('Junk', ['junk', 76]), relic('Need', ['need', 25]), relic('Gold', ['gold', 2], ['junk', 25]), relic('Goal', ['g1', 11])];
	it('goals, then platinum, then missing parts, then ducats', () => {
		expect(suggestRelics(pool, parts, { ...need, g1: goal(true) }, prices, 5, 4)).toEqual({ unsure: false, list: [
			{ name: 'Goal', reason: '11% for g1, the last part for your goal Fang' }, { name: 'Gold', reason: 'About 2 p on average, up to 100 p for gold' },
			{ name: 'Need', reason: '25% for need, which you still need' }, { name: 'Junk', reason: 'About 11 ducats on average' }] });
	});
	it('the better chance for a goal comes first, and chances add up', () => {
		const { list } = suggestRelics([relic('A', ['g1', 25]), relic('B', ['g1', 11], ['g2', 25])], parts, { g1: goal(), g2: goal() }, prices, 5);
		expect(list.map((r) => [r.name, r.reason])).toEqual([['B', '36% for one of 2 parts your goals need'], ['A', '25% for g1, missing for your goal Fang']]);
	});
	it('suggests three at most, and none without relics', () => {
		expect(suggestRelics(pool, parts, need, prices, 5).list).toHaveLength(3);
		expect(suggestRelics([], parts, need, prices, 5)).toEqual({ list: [], unsure: false });
	});
	it('says when prices are missing, but not when nobody sells it', () => {
		expect(suggestRelics(pool, parts, need, { ...prices, gold: undefined }, 5).unsure).toBe(true);
		expect(suggestRelics(pool, parts, need, { ...prices, gold: at(null) }, 5).unsure).toBe(false);
	});
});
