import { describe, expect, it } from 'vitest';
import { advise, availableCopies, beatenBy, bestSales, completion, copiesOnSale, dealOf, fitCopies, pickDucats, pickPlatinum, protectedCopies, roomFor, suggestPrice } from '../src/lib/stock.ts';
import type { Prime } from '../src/lib/types.ts';

const part = (id: string, n = 1, ducats = 45) => ({ id, slug: id, name: id, short: id, ducats, n });
const prime = (id: string, parts: Prime['parts']): Prime => ({ id: `${id}-set`, slug: id, ref: `/ref/${id}`, name: id, image: null, kind: 'Melee', parts });
// Two blades per set, like Fang Prime.
const fang = prime('fang', [part('fang-bp'), part('fang-blade', 2)]);
const lex = prime('lex', [part('lex-bp'), part('lex-barrel')]);
const all = [fang, lex];
const free = (owned: Record<string, number>, progress = {}, sales: { item: string; quantity: number }[] = []) =>
	availableCopies(owned, copiesOnSale(sales, all), protectedCopies(all, owned, progress));

describe('protection', () => {
	it('keeps one full set, with the quantity each part needs', () => {
		expect(protectedCopies(all, { 'fang-bp': 3, 'fang-blade': 5 }, {})).toEqual({ 'fang-bp': 1, 'fang-blade': 2 });
		expect(free({ 'fang-bp': 3, 'fang-blade': 5 })).toEqual({ 'fang-bp': 2, 'fang-blade': 3 });
	});
	it('keeps parts of an incomplete set too, and never more than there are', () => {
		expect(protectedCopies(all, { 'fang-blade': 1 }, {})).toEqual({ 'fang-blade': 1 });
	});
	it('ends when it is crafted, even if not mastered', () => {
		expect(free({ 'fang-blade': 2 }, { '/ref/fang': { crafted: true, mastered: false } })).toEqual({ 'fang-blade': 2 });
	});
	it('treats mastered as crafted', () => {
		expect(free({ 'fang-blade': 2 }, { '/ref/fang': { crafted: false, mastered: true } })).toEqual({ 'fang-blade': 2 });
	});
	it('releases only the prime that was crafted', () => {
		expect(free({ 'fang-bp': 1, 'lex-bp': 1 }, { '/ref/fang': { crafted: true } })).toEqual({ 'fang-bp': 1, 'lex-bp': 0 });
	});
	it('adds up when two sets need the same part', () => {
		const pair = prime('pair', [part('lex-barrel', 2)]);
		expect(protectedCopies([lex, pair], { 'lex-barrel': 5 }, {})).toEqual({ 'lex-barrel': 3 });
	});
});

describe('ducat availability', () => {
	it('is owned minus for sale minus protected', () => {
		expect(free({ 'fang-blade': 7 }, {}, [{ item: 'fang-blade', quantity: 3 }])).toEqual({ 'fang-blade': 2 });
	});
	it('counts a set for sale as its parts', () => {
		expect(free({ 'fang-bp': 3, 'fang-blade': 6 }, {}, [{ item: 'fang-set', quantity: 1 }])).toEqual({ 'fang-bp': 1, 'fang-blade': 2 });
	});
	it('never goes below zero', () => {
		expect(free({ 'fang-blade': 2 }, {}, [{ item: 'fang-blade', quantity: 2 }])).toEqual({ 'fang-blade': 0 });
	});
});

describe('set completion', () => {
	it('needs the full quantity of each part', () => {
		expect(completion(fang, { 'fang-bp': 2, 'fang-blade': 3 })).toMatchObject({ sets: 1, have: 3, need: 3, missing: [] });
		const c = completion(fang, { 'fang-bp': 1, 'fang-blade': 1 });
		expect(c).toMatchObject({ sets: 0, have: 2, need: 3 });
		expect(c.missing).toEqual([{ ...part('fang-blade', 2), n: 1 }]);
	});
	it('is empty without parts', () => expect(completion(fang, {})).toMatchObject({ sets: 0, have: 0 }));
});

describe('prices', () => {
	const offers = (...p: number[]) => p.map((platinum) => ({ platinum, quantity: 1 }));
	it('suggests the lowest one, but skips a single extreme one', () => {
		expect(suggestPrice(offers(12, 10, 15))).toBe(10);
		expect(suggestPrice(offers(1, 30, 31, 32))).toBe(30);
		expect(suggestPrice(offers(1, 30))).toBe(1); // too few to tell
		expect(suggestPrice(offers(1, 1, 30))).toBe(1);
		expect(suggestPrice([])).toBeNull();
	});
	it('says ducats below the limit, selling from it on, and nothing without a price', () => {
		expect([4, 5, 6, null].map((p) => advise(p, 5))).toEqual(['ducats', 'sell', 'sell', 'unknown']);
	});
	it('proposes a new price only when someone is cheaper', () => {
		expect([beatenBy(20, 18), beatenBy(20, 20), beatenBy(20, 25), beatenBy(20, null)]).toEqual([18, null, null, null]);
	});
});

describe('picking parts for ducats', () => {
	const p = (id: string, ducats: number, free: number, platinum: number) => ({ id, ducats, free, platinum });
	it('gives up the least platinum, and then the fewest ducats', () => {
		expect(pickDucats(100, [p('gold', 100, 1, 4), p('silver', 45, 5, 1)])).toEqual({ silver: 3 });
		expect(pickDucats(100, [p('gold', 100, 1, 2), p('silver', 45, 5, 1)])).toEqual({ gold: 1 });
		expect(pickDucats(60, [p('gold', 100, 1, 2), p('silver', 65, 1, 2)])).toEqual({ silver: 1 });
	});
	it('says when there is not enough', () => {
		expect(pickDucats(100, [p('a', 45, 2, 1)])).toBeNull();
		expect(pickDucats(90, [p('a', 45, 2, 1), p('none', 0, 9, 0)])).toEqual({ a: 2 });
		expect(pickDucats(0, [])).toEqual({});
	});
	it('finds the same as trying everything', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		for (let round = 0; round < 150; round++) {
			const parts = ['a', 'b', 'c', 'd'].map((id) => p(id, [15, 25, 45, 65, 100][random(5)], random(5), 1 + random(5)));
			const target = 1 + random(400);
			let best: number[] | null = null;
			const go = (i: number, ducats: number, platinum: number) => {
				if (i === parts.length) return void (ducats >= target && (!best || platinum < best[0] || (platinum === best[0] && ducats < best[1])) && (best = [platinum, ducats]));
				for (let n = 0; n <= parts[i].free; n++) go(i + 1, ducats + n * parts[i].ducats, platinum + n * parts[i].platinum);
			};
			go(0, 0, 0);
			const found = pickDucats(target, parts);
			expect(found && [parts.reduce((s, x) => s + (found[x.id] ?? 0) * x.platinum, 0), parts.reduce((s, x) => s + (found[x.id] ?? 0) * x.ducats, 0)]).toEqual(best);
			for (const x of parts) expect(found?.[x.id] ?? 0).toBeLessThanOrEqual(x.free);
		}
	});
	it('is quick with a full inventory', () => {
		const many = Array.from({ length: 500 }, (_, i) => p(String(i), [15, 45, 65, 100][i % 4], 1 + (i % 30), 1 + (i % 5)));
		const start = performance.now();
		expect(pickDucats(20_000, many)).not.toBeNull();
		expect(performance.now() - start).toBeLessThan(2000);
	});
});

describe('choosing what to sell', () => {
	const sets = { set: { bp: 1, blade: 2 } };
	it('never uses a copy twice', () => {
		const { counts, left } = fitCopies({ set: 5, blade: 9 }, { bp: 1, blade: 3 }, sets);
		expect([counts, left]).toEqual([{ set: 1, blade: 1 }, { bp: 0, blade: 0 }]);
		expect([roomFor('set', { bp: 4, blade: 5 }, sets), roomFor('blade', { blade: 5 }, sets), roomFor('gone', {}, sets)]).toEqual([2, 5, 0]);
	});
	it('takes a set only where it brings at least as much as its parts', () => {
		const free = { bp: 2, blade: 5 };
		expect(bestSales({ set: 50, bp: 5, blade: 20 }, free, sets)).toEqual({ set: 2, blade: 1 });
		expect(bestSales({ set: 40, bp: 5, blade: 20 }, free, sets)).toEqual({ bp: 2, blade: 5 });
		expect(bestSales({ blade: 20 }, free, sets)).toEqual({ blade: 5 });
	});
	it('picks the fewest sales, and the cheapest last one that is enough', () => {
		const prices = { a: 50, b: 20, c: 10 };
		const counts = { a: 2, b: 2, c: 3 };
		expect(pickPlatinum(50, counts, prices)).toEqual({ a: 1 });
		expect(pickPlatinum(58, counts, prices)).toEqual({ a: 1, c: 1 });
		expect(pickPlatinum(15, counts, prices)).toEqual({ b: 1 });
		expect(pickPlatinum(105, counts, prices)).toEqual({ a: 2, c: 1 });
		expect(pickPlatinum(170, counts, prices)).toEqual(counts);
		expect(pickPlatinum(171, counts, prices)).toBeNull();
	});
});

it('rates a deal by the ducats for each platinum', () => {
	expect([[100, 4], [45, 3], [15, 3], [15, 4], [100, 0]].map(([d, p]) => dealOf(d, p).level)).toEqual([4, 3, 2, 1, 4]);
});
