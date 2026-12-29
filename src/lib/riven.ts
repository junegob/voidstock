// Riven maths, from https://wiki.warframe.com/w/Riven_Mods as of 27 December 2026.
// Every weapon has a disposition of 1.2. Nothing is guessed: a stat that is not in BASE gets no grade.
import type { RivenClass, RivenStat, RivenWeapon, WeaponStats } from './types.ts';

const DISPOSITION = 1.2;
export const MAX_RANK = 8;
const CLASSES: RivenClass[] = ['rifle', 'shotgun', 'pistol', 'archgun', 'melee'];
type Row = [number | null, number | null, number | null, number | null, number | null];
const all = (n: number): Row => [n, n, n, n, n];
const guns = (n: number): Row => [n, n, n, n, null];
const melee = (n: number): Row => [null, null, null, null, n];

/** The wiki's "Base Values" at rank 8, in the order of CLASSES. Factions as 0.45, meaning x0.45. */
const BASE: Record<string, Row> = {
	chance_to_gain_extra_combo_count: melee(58.77),
	chance_to_gain_combo_count: melee(104.85),
	ammo_maximum: [49.95, 90, 90, 99.9, null],
	damage_vs_corpus: all(0.45),
	damage_vs_grineer: all(0.45),
	damage_vs_infested: all(0.45),
	cold_damage: [90, 90, 90, 119.7, 90],
	electric_damage: [90, 90, 90, 119.7, 90],
	heat_damage: [90, 90, 90, 119.7, 90],
	toxin_damage: [90, 90, 90, 119.7, 90],
	combo_duration: melee(8.1),
	critical_chance: [149.994, 90, 149.994, 99.9, 180],
	critical_chance_on_slide_attack: melee(120.006),
	critical_damage: [119.997, 90, 90, 80.1, 90],
	'base_damage_/_melee_damage': [164.9997, 164.7, 219.6, 99.9, 164.7],
	finisher_damage: melee(119.7),
	'fire_rate_/_attack_speed': [60.03, 90, 74.7, 60.03, 54.9],
	projectile_speed: [90, 90, 90, null, null],
	channeling_damage: melee(24.5016),
	impact_damage: all(180),
	puncture_damage: all(180),
	slash_damage: all(180),
	magazine_capacity: [49.995, 49.995, 49.995, 60.3, null],
	channeling_efficiency: melee(73.44),
	multishot: [90, 119.7, 119.7, 60.3, null],
	punch_through: guns(2.7),
	reload_speed: [49.995, 49.995, 49.995, 99.9, null],
	range: melee(1.9422),
	status_chance: [90, 90, 90, 60.3, 90],
	status_duration: all(99.99),
	recoil: guns(90),
	zoom: [59.994, 41.994, 80.1, 59.994, null],
	// Spliced
	ammo_efficiency: guns(45),
	blast: all(90),
	corrosive: all(90),
	gas: all(90),
	magnetic: all(90),
	radiation: all(90),
	viral: all(90),
	status_damage: all(90),
	damage_to_orokin: all(0.45),
	damage_to_scaldra: all(0.45),
	damage_to_techrot: all(0.45),
	heavy_attack_wind_up_speed: melee(119.7),
	melee_damage_on_heavy_attack: melee(119.7),
	slam_attack_damage: melee(119.7),
	parry_angle: melee(81),
	magazine_reloaded_s_when_holstered: [90, 90, 90, null, null],
	weak_point_damage: guns(225),
	weak_point_critical_chance: guns(247.5)
};
const SPLICED = new Set(Object.keys(BASE).slice(Object.keys(BASE).indexOf('ammo_efficiency')));
/** Never a curse, whatever warframe.market says. */
const NEVER_CURSE = new Set(['cold_damage', 'electric_damage', 'heat_damage', 'toxin_damage', 'channeling_damage', 'punch_through', 'chance_to_gain_extra_combo_count']);
export const isSpliced = (slug: string) => SPLICED.has(slug);
export const isFaction = (slug: string) => slug.startsWith('damage_vs_') || /^damage_to_(orokin|scaldra|techrot)$/.test(slug);
/** The game shows less recoil, which is good, with a minus. */
export const isReversed = (slug: string) => slug === 'recoil';
export const unitOf = (slug: string) =>
	isFaction(slug) ? 'x' : slug === 'combo_duration' ? 's' : slug === 'punch_through' || slug === 'range' ? 'm' : slug === 'channeling_damage' ? '' : '%';

export const baseValue = (slug: string, cls: RivenClass): number | null =>
	Object.hasOwn(BASE, slug) ? BASE[slug][CLASSES.indexOf(cls)] : null;

/** Whether a stat can be on a weapon of this kind, as a buff or as a curse. */
export function usableOn(stat: RivenStat, cls: RivenClass, curse: boolean): boolean {
	if (!onClass(stat, cls)) return false;
	return curse ? !(stat.positiveOnly || isSpliced(stat.slug) || NEVER_CURSE.has(stat.slug) || (cls === 'melee' && stat.slug === 'base_damage_/_melee_damage')) : !stat.negativeOnly;
}
const onClass = (stat: RivenStat, cls: RivenClass) => !stat.only || stat.only.some((t) => (cls === 'pistol' ? ['pistol', 'kitgun'] : cls === 'melee' ? ['melee', 'zaw'] : [cls]).includes(t));
/** What players call these, for searching. */
export const ALSO: Record<string, string> = {
	critical_chance: 'cc', critical_damage: 'cd', multishot: 'ms', 'base_damage_/_melee_damage': 'dmg', 'fire_rate_/_attack_speed': 'fr as', status_chance: 'sc', status_duration: 'sd',
	electric_damage: 'electricity', punch_through: 'pt', reload_speed: 'rs', magazine_capacity: 'mag', channeling_damage: 'ic', projectile_speed: 'pfs flight', weak_point_damage: 'headshot', weak_point_critical_chance: 'headshot',
	damage_vs_corpus: 'faction', damage_vs_grineer: 'faction', damage_vs_infested: 'faction', damage_to_orokin: 'faction', damage_to_scaldra: 'faction', damage_to_techrot: 'faction'
};

export interface EnteredStat { slug: string; value: number; curse: boolean }
export interface EnteredRiven { cls: RivenClass; rank: number; stats: EnteredStat[] }

const LAYOUT: Record<string, { buff: number; curse: number }> = {
	'2-0': { buff: 0.99, curse: 0 },
	'2-1': { buff: 1.2375, curse: 0.495 },
	'3-0': { buff: 0.75, curse: 0 },
	'3-1': { buff: 0.9375, curse: 0.75 }
};

/** The size of a stat between its worst and best roll, without a sign. */
export function range(slug: string, cls: RivenClass, buffs: number, curses: number, curse: boolean, rank = MAX_RANK) {
	const base = baseValue(slug, cls);
	const layout = LAYOUT[`${buffs}-${curses}`];
	if (base === null || !layout || (curse && !curses)) return null;
	const middle = base * DISPOSITION * (curse ? layout.curse : layout.buff) * ((rank + 1) / (MAX_RANK + 1));
	return { low: middle * 0.9, high: middle * 1.1 };
}

/** What the game shows for a size: "x1.46", "-91.1%", "2.7m". */
export function display(slug: string, size: number, curse: boolean): string {
	if (isFaction(slug)) return `x${(1 + (curse ? -size : size)).toFixed(2)}`;
	const minus = curse !== isReversed(slug);
	return `${minus ? '-' : '+'}${size.toFixed(1)}${unitOf(slug)}`;
}
/** Back from the number someone reads in the game. The sign does not matter, buff or curse is known already. */
export const sizeOf = (slug: string, value: number) => (isFaction(slug) ? Math.abs(Math.abs(value) - 1) : Math.abs(value));

/** Why these stats cannot be on one riven, or null. */
export function problemWith({ cls, rank, stats }: EnteredRiven, known: RivenStat[]): string | null {
	const buffs = stats.filter((s) => !s.curse);
	const curses = stats.filter((s) => s.curse);
	if (!Number.isInteger(rank) || rank < 0 || rank > MAX_RANK) return 'The rank goes from 0 to 8.';
	if (buffs.length < 2 || buffs.length > 3 || curses.length > 1) return 'A riven has two or three buffs, and at most one curse.';
	if (new Set(stats.map((s) => s.slug)).size !== stats.length) return 'Every stat can be there only once.';
	if (stats.filter((s) => isSpliced(s.slug)).length > 1) return 'A riven has at most one spliced stat.';
	for (const s of stats) {
		const stat = known.find((k) => k.slug === s.slug);
		if (!stat) return 'Choose a stat from the list.';
		if (!Number.isFinite(s.value) || s.value === 0 || Math.abs(s.value) > 10_000) return `Enter the number for ${stat.name}.`;
		if (!onClass(stat, cls)) return `${stat.name} does not exist on this weapon.`;
		if (s.curse && !usableOn(stat, cls, true)) return `${stat.name} is never a curse.`;
		if (!s.curse && stat.negativeOnly) return `${stat.name} is always a curse.`;
	}
	return null;
}

export interface Grade {
	slug: string;
	curse: boolean;
	status: 'ok' | 'outside' | 'no data';
	/** 0 is the worst roll, 1 the best. For a curse, 1 is the smallest one. */
	quality: number | null;
	/** How far rounding in the game can move the quality. Large at low ranks. */
	margin: number;
	letter: string | null;
	range: [string, string] | null;
}
export const letterFor = (q: number) => (q >= 0.95 ? 'S' : q >= 0.8 ? 'A' : q >= 0.6 ? 'B' : q >= 0.4 ? 'C' : q >= 0.2 ? 'D' : 'F');

export function grade({ cls, rank, stats }: EnteredRiven): Grade[] {
	const buffs = stats.filter((s) => !s.curse).length;
	return stats.map(({ slug, value, curse }) => {
		const r = range(slug, cls, buffs, stats.length - buffs, curse, rank);
		if (!r) return { slug, curse, status: 'no data', quality: null, margin: 0, letter: null, range: null };
		const size = sizeOf(slug, value);
		const step = isFaction(slug) ? 0.005 : 0.05;
		const shown: [string, string] = [display(slug, r.low, curse), display(slug, r.high, curse)];
		const slack = step + r.high * 0.002; // rounding, and the wiki's own rounding of base values
		if (size < r.low - slack || size > r.high + slack) return { slug, curse, status: 'outside', quality: null, margin: 0, letter: null, range: shown };
		const roll = Math.min(1, Math.max(0, (size - r.low) / (r.high - r.low)));
		const quality = curse ? 1 - roll : roll;
		return { slug, curse, status: 'ok', quality, margin: Math.min(0.5, step / (r.high - r.low)), letter: letterFor(quality), range: shown };
	});
}

/** Which combinations a number is possible with. Ranges depend on them, so before everything is entered a right number can look wrong. */
export function fitsWith(slug: string, cls: RivenClass, value: number, curse: boolean, rank: number): string[] {
	const size = sizeOf(slug, value);
	return Object.keys(LAYOUT).filter((k) => {
		const [buffs, curses] = k.split('-').map(Number);
		const r = range(slug, cls, buffs, curses, curse, rank);
		return r && size >= r.low * 0.995 && size <= r.high * 1.005;
	}).map((k) => ({ '2-0': 'two buffs', '2-1': 'two buffs and a curse', '3-0': 'three buffs', '3-1': 'three buffs and a curse' })[k]!);
}

export type Fit = 0 | 1 | 2 | 3;
export const FIT_NAMES = ['Useless', 'Weak', 'Good', 'Great'];
const percent = (n: number) => `${Math.round(n * 1000) / 10}%`;

/** Thrown melee weapons live from their heavy attack, which turns the usual order around. */
const THROWN = /\b(Cerata|Falcor|Glaive|Halikar|Kestrel|Orvius|Pathocyst|Xoris)\b/;
/**
 * How much people want a stat on this weapon. Checked in December 2026 against a community guide to good rolls (44bananas, update 44.1.2)
 * and against how often stats are found together on warframe.market. What works everywhere needs no data about the weapon.
 */
export function fit(slug: string, cls: RivenClass, w: WeaponStats | null): { fit: Fit; why: string } | null {
	const of = (f: Fit, why: string) => ({ fit: f, why });
	const melee = cls === 'melee';
	const thrown = melee && !!w && THROWN.test(w.name);
	/** Guns that cause status effects far more often than they crit. */
	const statusGun = !melee && !!w && w.status >= 0.3 && w.status > w.crit;
	const HEAVY = 'Only for heavy attack builds';
	switch (slug) {
		case 'critical_damage': return thrown ? of(2, 'Raises heavy attacks that crit') : of(3, 'The most wanted stat on almost every weapon');
		case 'multishot': return of(3, 'More shots raise damage and status at once');
		case 'critical_chance': return thrown ? of(3, 'Thrown heavy attacks depend on it') : of(2, w ? `Wanted on most weapons. This one has ${percent(w.crit)}` : 'Wanted on most weapons');
		case 'base_damage_/_melee_damage': return !melee || thrown ? of(2, 'Always works') : of(1, 'Melee mods and combo give plenty already');
		case 'fire_rate_/_attack_speed': return thrown ? of(1, 'Does little for thrown attacks') : melee ? of(3, 'Faster attacks raise all damage') : of(2, 'More shots per second raise all damage');
		case 'range': return thrown ? of(1, 'Does little for thrown attacks') : of(3, 'Hits more enemies per swing');
		case 'viral': case 'corrosive': return melee ? of(1, 'Other mods give this on melee') : of(2, 'Two elements in one stat, strong against most enemies');
		case 'toxin_damage': return melee ? of(1, 'Other mods give this on melee') : of(2, 'The most wanted single element on guns');
		case 'electric_damage': return melee ? of(2, 'Spreads status effects with Melee Influence') : of(1, 'Normal mods give this too');
		case 'cold_damage': case 'heat_damage': case 'radiation': case 'magnetic': case 'gas': case 'blast': return of(1, 'Normal mods give this too');
		case 'weak_point_damage': case 'weak_point_critical_chance': return of(cls === 'archgun' ? 1 : 2, 'Strong if you hit weak points');
		case 'status_damage': return melee ? of(2, 'Raises the damage of every status effect') : statusGun ? of(2, `Status chance is high at ${percent(w!.status)}`) : of(1, 'Only for weapons built around status effects');
		case 'status_chance': return statusGun ? of(2, `Status chance is high at ${percent(w!.status)}`) : of(1, 'Rarely wanted, other mods give enough');
		case 'punch_through': return cls === 'pistol' ? of(2, 'Hits enemies behind each other') : of(1, 'Nice to have, but there are mods for it');
		case 'heavy_attack_wind_up_speed': return thrown ? of(2, 'Faster heavy attacks') : of(1, HEAVY);
		case 'channeling_damage': case 'melee_damage_on_heavy_attack': return of(1, HEAVY);
		case 'slam_attack_damage': return of(1, 'Only for slam builds');
		case 'chance_to_gain_extra_combo_count': case 'combo_duration': return of(1, 'Only for combo builds');
		case 'damage_vs_corpus': case 'damage_vs_grineer': case 'damage_vs_infested': case 'damage_to_orokin': case 'damage_to_scaldra': case 'damage_to_techrot': return of(1, 'Strong, but only against this faction');
		case 'ammo_efficiency': return of(1, 'Fewer reloads, no more damage per shot');
		case 'magazine_capacity': case 'reload_speed': return of(1, 'Comfort, little damage');
		case 'slash_damage': return of(1, 'Rarely wanted');
		case 'status_duration': return of(1, 'Rarely matters');
		case 'impact_damage': case 'puncture_damage': return of(0, 'Weak damage type that pushes out better ones');
		case 'channeling_efficiency': case 'recoil': case 'zoom': case 'ammo_maximum': case 'projectile_speed': case 'magazine_reloaded_s_when_holstered': case 'parry_angle': case 'chance_to_gain_combo_count': case 'finisher_damage': case 'critical_chance_on_slide_attack':
			return of(0, 'Hardly changes how the weapon performs');
		default: return null;
	}
}

const KUVA = [900, 1000, 1200, 1400, 1700, 2000, 2350, 2750, 3150];
export const kuvaFor = (rolls: number) => KUVA[rolls] ?? 3500;

export interface Advice { verdict: 'keep' | 'better' | 'reroll' | 'unsure'; /** The main reason, in a few words. */ short: string; reasons: string[] }
/**
 * Keep: two useful buffs, one of them great, with a third useful one or a harmless curse, and not only low numbers.
 * Better: the same stats, but one of the last two is missing. Useful is good or great, harmless is useless as a buff.
 */
export function advise(riven: EnteredRiven, rolls: number, weapon: WeaponStats | null, names: (slug: string) => string): Advice {
	const rated = riven.stats.map((s) => ({ ...s, rating: fit(s.slug, riven.cls, weapon) }));
	const list = (all: { slug: string }[]) => all.map((s) => names(s.slug)).join(', ').replace(/, ([^,]*)$/, ' and $1');
	const unknown = rated.filter((s) => !s.rating);
	if (unknown.length) return { verdict: 'unsure', short: `No data on ${list(unknown)}`, reasons: [`No data on how much ${list(unknown)} does for this weapon.`] };
	const buffs = rated.filter((s) => !s.curse);
	const curse = rated.find((s) => s.curse);
	const useful = buffs.filter((s) => s.rating!.fit >= 2);
	const great = buffs.filter((s) => s.rating!.fit === 3);
	const hurts = !!curse && curse.rating!.fit >= 2;
	const harmless = !!curse && curse.rating!.fit === 0;
	const numbers = grade(riven).filter((g) => !g.curse);
	const low = numbers.length > 0 && numbers.every((g) => g.status === 'ok' && g.quality! < 0.4);

	const suits = useful.length ? `${list(useful)} ${useful.length > 1 ? 'suit' : 'suits'} this weapon` : 'None of the buffs suit this weapon';
	const reasons = [`${suits}.`];
	if (curse) reasons.push(hurts ? `The curse on ${names(curse.slug)} hurts.` : harmless ? `The curse on ${names(curse.slug)} hardly matters, and makes the buffs stronger.` : `The curse on ${names(curse.slug)} hurts a little.`);
	const promising = useful.length >= 2 && great.length >= 1 && !hurts;
	const complete = useful.length >= 3 || harmless;
	if (promising && complete && !low) {
		if (numbers.some((g) => g.status === 'ok' && g.quality! < 0.2)) reasons.push('Some values rolled low, but the combination matters more.');
		return { verdict: 'keep', short: suits, reasons };
	}
	let short = hurts ? `The curse on ${names(curse!.slug)} hurts` : useful.length === 1 ? `Only ${list(useful)} suits this weapon` : suits;
	if (promising) {
		short = complete ? 'Every number rolled low' : 'Needs a third useful buff or a harmless curse';
		reasons.push(`${short}.`);
	} else if (useful.length >= 2 && !great.length) {
		short = 'Useful buffs, but no great one';
		reasons.push('None of the buffs is a great one.');
	}
	const cost = kuvaFor(rolls);
	reasons.push(`The next roll costs ${cost.toLocaleString('en')} kuva${great.length === 1 ? `, or ${(cost * 2).toLocaleString('en')} with ${names(great[0].slug)} locked` : ''}. You can keep the old stats if the new ones are worse.`);
	if (rolls >= 9) reasons.push('Nine rolls on a fresh riven for this weapon cost about half as much kuva.');
	if (riven.stats.some((s) => isSpliced(s.slug))) reasons.push('The spliced stat stays when you roll.');
	return { verdict: promising ? 'better' : 'reroll', short, reasons };
}

export const VERDICT: Record<Advice['verdict'], string> = { keep: 'Keep it', better: 'Good, but can be better', reroll: 'Roll again', unsure: 'Not enough data' };
export const RIVEN_TABS = [['all', 'All'], ['keep', 'Keep'], ['better', 'Can be better'], ['reroll', 'Roll again']] as const;
/** Everything there is to say about a riven. Null if the weapon is not known. */
export function judge(r: { rank: number; rolls: number; stats: EnteredStat[] }, w: Pick<RivenWeapon, 'cls' | 'best'> | null | undefined, nameOf: (slug: string) => string) {
	if (!w) return null;
	const riven = { cls: w.cls, rank: r.rank, stats: r.stats };
	return { grades: grade(riven), fits: r.stats.map((s) => fit(s.slug, w.cls, w.best)), advice: advise(riven, r.rolls, w.best, nameOf) };
}
export type Judged = NonNullable<ReturnType<typeof judge>>;
