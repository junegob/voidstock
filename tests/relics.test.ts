import { describe, expect, it } from 'vitest';
import { byRelic, groupRelics } from '../src/lib/relics.ts';

describe('relic groups', () => {
	const relics = ['Requiem IV', 'Axi B10', 'Lith C1', 'Axi B2', 'Requiem I', 'Axi A1'].map((name) => ({ name })).sort(byRelic);
	const names = (eras: boolean, of = relics) => groupRelics(of, eras).map(([group, list]) => [group, ...list.map((r) => r.short)]);
	it('are by era, in the order of the game', () => expect(names(true)).toEqual([['Lith', 'C1'], ['Axi', 'A1', 'B2', 'B10'], ['Requiem', 'I', 'IV']]));
	it('are by letter within one era', () => {
		expect(names(false, relics.filter((r) => r.name.startsWith('Axi')))).toEqual([['A', 'A1'], ['B', 'B2', 'B10']]);
		expect(names(false, relics.filter((r) => r.name.startsWith('Req')))).toEqual([['', 'I', 'IV']]);
	});
});
