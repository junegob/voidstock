import { describe, expect, it } from 'vitest';
import { advise, baseValue, display, fit, fitsWith, grade, problemWith, range, type EnteredStat } from '../src/lib/riven.ts';
import { findOptions } from '../src/lib/search.ts';
import type { RivenClass, RivenStat, WeaponStats } from '../src/lib/types.ts';

const DAMAGE = 'base_damage_/_melee_damage';
const shown = (slug: string, cls: RivenClass, buffs: number, curses: number, curse = false) => {
	const r = range(slug, cls, buffs, curses, curse)!;
	return [display(slug, r.low, curse), display(slug, r.high, curse)];
};
const buff = (slug: string, value: number): EnteredStat => ({ slug, value, curse: false });
const curse = (slug: string, value: number): EnteredStat => ({ slug, value, curse: true });

describe('ranges from the wiki', () => {
	it.each([
		// The three from the task: rifle, three buffs and a curse.
		[DAMAGE, 'rifle', 3, 1, false, '+167.1%', '+204.2%'],
		['critical_chance', 'rifle', 3, 1, false, '+151.9%', '+185.6%'],
		['multishot', 'rifle', 3, 1, false, '+91.1%', '+111.4%'],
		['critical_chance', 'rifle', 2, 1, false, '+200.5%', '+245.0%'],
		['critical_chance', 'rifle', 3, 0, false, '+121.5%', '+148.5%'],
		['critical_chance', 'rifle', 2, 0, false, '+160.4%', '+196.0%'],
		['critical_chance', 'rifle', 3, 1, true, '-121.5%', '-148.5%'],
		['critical_chance', 'rifle', 2, 1, true, '-80.2%', '-98.0%'],
		// Less recoil is the good one.
		['recoil', 'rifle', 3, 1, false, '-91.1%', '-111.4%'],
		['recoil', 'rifle', 3, 1, true, '+72.9%', '+89.1%'],
		['damage_vs_grineer', 'melee', 3, 1, false, 'x1.46', 'x1.56'],
		['damage_vs_grineer', 'melee', 2, 1, false, 'x1.60', 'x1.74'],
		['damage_vs_grineer', 'melee', 2, 1, true, 'x0.76', 'x0.71'],
		['weak_point_critical_chance', 'pistol', 3, 1, false, '+250.6%', '+306.3%'],
		['critical_chance', 'archgun', 3, 1, false, '+101.1%', '+123.6%'],
		['range', 'melee', 2, 0, false, '+2.1m', '+2.5m']
	] as [string, RivenClass, number, number, boolean, string, string][])('%s on %s, +%i -%i, curse %s', (slug, cls, b, c, isCurse, low, high) => {
		expect(shown(slug, cls, b, c, isCurse)).toEqual([low, high]);
	});
	it('gets smaller with the rank', () => {
		const full = range(DAMAGE, 'rifle', 3, 1, false, 8)!;
		expect(range(DAMAGE, 'rifle', 3, 1, false, 0)!.high).toBeCloseTo(full.high / 9);
	});
	it('has no value for a stat that does not exist there', () => {
		expect(baseValue('multishot', 'melee')).toBeNull();
		expect(baseValue('something_new', 'rifle')).toBeNull();
		expect(baseValue('toString', 'rifle')).toBeNull();
		expect(range('something_new', 'rifle', 2, 0, false)).toBeNull();
	});
});

describe('grades', () => {
	const rate = (stats: EnteredStat[], rank = 8, cls: RivenClass = 'rifle') => grade({ cls, rank, stats });
	it('goes from the worst to the best roll', () => {
		const [low, high] = rate([buff('critical_chance', 160.4), buff('multishot', 117.6)]);
		expect(low).toMatchObject({ status: 'ok', letter: 'F' });
		expect(low.quality).toBeCloseTo(0, 1);
		expect(high).toMatchObject({ status: 'ok', letter: 'S' });
	});
	it('likes small curses', () => {
		const g = rate([buff('critical_chance', 220), buff('multishot', 130), curse('zoom', -32.1)]);
		expect(g[2].quality).toBeGreaterThan(0.95);
	});
	it('reads factions and recoil whatever the sign', () => {
		const g = rate([buff('damage_vs_corpus', 1.67), buff('recoil', -133), curse('zoom', 35)]);
		expect(g.map((x) => x.status)).toEqual(['ok', 'ok', 'ok']);
		expect(g[0].quality).toBeCloseTo(0.5, 0);
		expect(rate([buff('multishot', 130), buff('critical_chance', 220), curse('damage_vs_corpus', 0.73)])[2].status).toBe('ok');
	});
	it('says so when a value is impossible or unknown, instead of grading it', () => {
		expect(rate([buff('critical_chance', 400), buff('mystery', 5)])).toMatchObject([{ status: 'outside', letter: null }, { status: 'no data', letter: null, range: null }]);
	});
	it('works unranked, and admits that rounding hides more there', () => {
		const [g] = rate([buff('multishot', 11.9), buff('critical_chance', 19.8)], 0);
		expect(g.status).toBe('ok');
		expect(g.margin).toBeGreaterThan(rate([buff('multishot', 107), buff('critical_chance', 180)])[0].margin * 5);
	});
	it('grades spliced stats', () => expect(rate([buff('viral', 107), buff('multishot', 107)])[0].status).toBe('ok'));
});

describe('impossible rivens', () => {
	const known = [DAMAGE, 'multishot', 'critical_chance', 'zoom', 'viral', 'gas', 'heat_damage', 'range', 'chance_to_gain_combo_count'].map((slug): RivenStat => ({
		slug, name: slug, only: slug === 'range' || slug === 'chance_to_gain_combo_count' ? ['melee', 'zaw'] : null, positiveOnly: slug === 'heat_damage', negativeOnly: slug === 'chance_to_gain_combo_count'
	}));
	const check = (stats: EnteredStat[], cls: RivenClass = 'rifle', rank = 8) => problemWith({ cls, rank, stats }, known);
	it('are refused', () => {
		const two = [buff('multishot', 100), buff('zoom', 60)];
		expect(check(two)).toBeNull();
		expect(check([two[0]])).toMatch(/two or three/);
		expect(check([...two, curse(DAMAGE, -90), curse('critical_chance', -90)])).toMatch(/at most one curse/);
		expect(check([two[0], two[0]])).toMatch(/only once/);
		expect(check([buff('viral', 90), buff('gas', 90)])).toMatch(/one spliced/);
		expect(check([...two, curse('viral', 90)])).toMatch(/never a curse/);
		expect(check([...two, curse('heat_damage', 90)])).toMatch(/never a curse/);
		expect(check([...two, curse('range', 1)])).toMatch(/does not exist/);
		expect(check([buff('range', 2), buff('chance_to_gain_combo_count', 90)], 'melee')).toMatch(/always a curse/);
		expect(check([buff('range', 2), buff('zoom', 60), curse(DAMAGE, -90)], 'melee')).toMatch(/never a curse/);
		expect(check(two, 'rifle', 9)).toMatch(/rank/);
	});
});

describe('advice', () => {
	const crit: WeaponStats = { name: 'Soma Prime', crit: 0.3, critDamage: 3, status: 0.1, rate: 15, magazine: 200, slash: 0.5 };
	const ask = (stats: EnteredStat[], rolls = 0, w: WeaponStats | null = crit) => advise({ cls: 'rifle', rank: 8, stats }, rolls, w, (s) => s);
	it('judges a stat by the weapon', () => {
		const f = (slug: string, cls: RivenClass, w: WeaponStats | null = crit) => fit(slug, cls, w)?.fit;
		expect([f('critical_damage', 'rifle'), f('critical_chance', 'rifle', null), f('toxin_damage', 'rifle'), f('cold_damage', 'shotgun'), f('zoom', 'rifle')]).toEqual([3, 2, 2, 1, 0]);
		expect([f('punch_through', 'pistol'), f('punch_through', 'rifle'), f('electric_damage', 'melee'), f('electric_damage', 'rifle'), f('toxin_damage', 'melee')]).toEqual([2, 1, 2, 1, 1]);
		expect([f('status_chance', 'shotgun'), f('status_chance', 'shotgun', { ...crit, crit: 0.05, status: 0.4 })]).toEqual([1, 2]);
		expect([f('range', 'melee'), f('range', 'melee', { ...crit, name: 'Glaive Prime' }), f('critical_chance', 'melee', { ...crit, name: 'Glaive Prime' })]).toEqual([3, 1, 3]);
		expect(f('something_new', 'rifle')).toBeUndefined();
	});
	it('has room between keeping and rolling again', () => {
		// The Steflos from the report: Multishot and Cold, both low, never rolled.
		const steflos = advise({ cls: 'shotgun', rank: 0, stats: [buff('cold_damage', 11.2), buff('multishot', 15)] }, 0, null, (s) => s);
		expect([steflos.verdict, steflos.short]).toEqual(['reroll', 'Only multishot suits this weapon']);
		const two = ask([buff('multishot', 107), buff('critical_chance', 180)]);
		expect([two.verdict, two.short]).toEqual(['better', 'Needs a third useful buff or a harmless curse']);
		expect(two.reasons.join(' ')).toContain('900 kuva');
		expect(ask([buff('multishot', 81), buff('critical_chance', 135), buff('critical_damage', 108)]).verdict).toBe('keep');
		expect(ask([buff('multishot', 73.5), buff('critical_chance', 122.5), buff('critical_damage', 98)])).toMatchObject({ verdict: 'better', short: 'Every number rolled low' });
	});
	it('keeps two good buffs with a harmless curse, and gives reasons', () => {
		const a = ask([buff('multishot', 130), buff('critical_chance', 220), curse('zoom', -35)]);
		expect(a.verdict).toBe('keep');
		expect(a.reasons.length).toBeGreaterThan(1);
	});
	it('rolls again for a harmful curse or bad buffs, and names the price', () => {
		expect(ask([buff('multishot', 130), buff('critical_chance', 220), curse('critical_damage', -70)]).verdict).toBe('reroll');
		const a = ask([buff('zoom', 70), buff('recoil', -100)], 9);
		expect(a.verdict).toBe('reroll');
		expect(a.reasons.join(' ')).toContain('3,500 kuva');
	});
	it('does not guess about stats it does not know', () => expect(ask([buff('multishot', 100), buff('something_new', 180)], 0).verdict).toBe('unsure'));
});

it('finds stats by parts of words and by what players call them', () => {
	const all = [{ id: 'c', name: 'Combo Critical', also: '' }, { id: 'cc', name: 'Critical Chance', also: 'cc' }, { id: 'cd', name: 'Critical Damage', also: 'cd' }, { id: 'm', name: 'Multishot', also: 'ms' }];
	const ids = (text: string) => findOptions(all, text).map((o) => o.id);
	expect([ids('cd'), ids('crit d'), ids('dam crit'), ids('crit'), ids('shot'), ids('zz')]).toEqual([['cd'], ['cd'], ['cd'], ['cc', 'cd', 'c'], ['m'], []]);
	expect(ids('')).toHaveLength(4);
});

it('knows which combinations a number fits', () => {
	expect(fitsWith('multishot', 'rifle', 105, false, 8)).toEqual(['two buffs', 'three buffs and a curse']);
	expect(fitsWith('multishot', 'rifle', 140, false, 8)).toEqual(['two buffs and a curse']);
	expect(fitsWith('multishot', 'rifle', 500, false, 8)).toEqual([]);
});
