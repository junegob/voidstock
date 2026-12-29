import { describe, expect, it } from 'vitest';
import { neededParts, rankRewards } from '../src/lib/rewards.ts';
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
