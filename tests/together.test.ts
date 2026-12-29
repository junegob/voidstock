import { describe, expect, it } from 'vitest';
import { matchScore, together } from '../src/lib/together.ts';
import { game } from './database.ts';

describe('what two people could do together', () => {
	it('finds relics for each other, with only the parts still missing', () => {
		const t = together(game, { goals: ['/fang'], parts: { blade: 1 }, relics: {} }, { relics: { 'Axi A1': 3 } });
		expect(t).toMatchObject({ forMe: [{ relic: 'Axi A1', part: 'Fang Prime blade' }], forThem: [], relics: [] });
		expect(together(game, { goals: ['/fang'], parts: { blade: 2 } }, { relics: { 'Axi A1': 3 } }).forMe).toEqual([]);
		expect(together(game, { relics: { 'Axi A1': 1 } }, { goals: ['/fang'], relics: { 'Axi A1': 3 } })).toMatchObject({ forThem: [{ relic: 'Axi A1' }], relics: ['Axi A1'] });
	});
	it('finds missions both miss, but only if both entered some', () => {
		expect(together(game, { missions: { E1: 1 } }, { missions: { E1: 1 } }).missions.map((m) => [m.id, m.steel])).toEqual([['E1', true], ['E2', false]]);
		expect(together(game, { missions: { E1: 2 } }, { missions: { E1: 1, E2: 1 } }).missions).toEqual([]);
		expect(together(game, { missions: { E1: 1 } }, {}).missions).toEqual([]);
	});
	it('knows goals both have, and puts those first who can help', () => {
		const [goal, relic] = [together(game, { goals: ['/fang', '/rhino'] }, { goals: ['/rhino'] }), together(game, { goals: ['/fang'] }, { relics: { 'Axi A1': 1 } })];
		expect(goal.goals).toEqual(['Rhino']);
		expect(matchScore(relic)).toBeGreaterThan(matchScore(goal));
		expect(matchScore(together(game, {}, {}))).toBe(0);
	});
});
