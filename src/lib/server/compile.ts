// Turns the lists of warframe.market and the datasets on GitHub into what the pages need.
import type { Craftable, GameData, Need, Prime, Relic, RivenClass, RivenWeapon, WeaponStats } from '#lib/types.ts';

export interface MarketItem { id: string; slug: string; gameRef: string; tags: string[]; ducats?: number; i18n: { en: { name: string; thumb?: string } } }
export interface SetPart { id: string; slug: string; name: string; ducats: number; n: number }
export interface MarketWeapon { slug: string; gameRef: string; group: string; rivenType: string; i18n: { en: { name: string } } }
export interface MarketStat { slug: string; exclusiveTo?: string[]; positiveOnly?: boolean; negativeOnly?: boolean; i18n: { en: { name: string } } }
/** What is used of WFCD/warframe-items. */
export interface WfcdItem {
	uniqueName: string; name?: string; category?: string; type?: string; masterable?: boolean; masteryReq?: number; bpCost?: number; description?: string; productCategory?: string;
	criticalChance?: number; criticalMultiplier?: number; procChance?: number; fireRate?: number; magazineSize?: number; damagePerShot?: number[]; totalDamage?: number;
}
export interface WfcdRelic { uniqueName: string; name: string; locations?: { location: string; chance: number }[]; rewards: { chance: number; item: { warframeMarket?: { id: string } } }[] }
export interface Recipe { resultType: string; buildPrice?: number; buildTime?: number; ingredients: { ItemType: string; ItemCount: number }[]; num?: number }

export const isPrimeSet = (i: MarketItem) => i.tags.includes('set') && i.tags.includes('prime');

const KINDS: [string, string][] = [['warframe', 'Warframe'], ['primary', 'Primary'], ['secondary', 'Secondary'], ['melee', 'Melee'], ['sentinel', 'Companion'], ['archwing', 'Archwing']];
export function compilePrimes(items: MarketItem[], sets: Record<string, SetPart[]>): Prime[] {
	return items
		.filter((i) => isPrimeSet(i) && sets[i.slug]?.length)
		.map((i) => {
			const name = i.i18n.en.name.replace(/ Set$/, '');
			return {
				id: i.id, slug: i.slug, ref: i.gameRef, name,
				image: i.i18n.en.thumb?.split('/').pop() ?? null,
				kind: KINDS.find(([tag]) => i.tags.includes(tag))?.[1] ?? 'Other',
				parts: sets[i.slug].map((p) => ({ ...p, short: p.name.startsWith(name + ' ') ? p.name.slice(name.length + 1).replace(/(.+) Blueprint$/, '$1') : p.name }))
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function compileRelics(relics: WfcdRelic[]): Relic[] {
	const result = new Map<string, Relic>();
	for (const relic of relics) {
		if (!relic.name.endsWith(' Intact')) continue;
		const name = relic.name.slice(0, -' Intact'.length);
		const rewards = relic.rewards.flatMap((r) => (r.item.warframeMarket ? [{ id: r.item.warframeMarket.id, chance: r.chance }] : []));
		const best = new Map<string, number>();
		for (const l of relic.locations ?? []) best.set(l.location, Math.max(best.get(l.location) ?? 0, l.chance));
		const places = [...best].map(([where, chance]) => ({ where, chance })).sort((a, b) => b.chance - a.chance).slice(0, 4);
		const old = result.get(name);
		if (!old || places.length > old.places.length) result.set(name, { name, vaulted: !places.length, rewards, places });
	}
	const era = ['Lith', 'Meso', 'Neo', 'Axi'];
	const rank = (r: Relic) => (era.indexOf(r.name.split(' ')[0]) + 1 || 9);
	return [...result.values()].filter((r) => r.rewards.length).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en', { numeric: true }));
}

/** "/Lotus/.../OrokinCell" -> "Orokin Cell", for the few things without a name in the lists. */
const readable = (ref: string) => ref.split('/').pop()!.replace(/([a-z])([A-Z0-9])/g, '$1 $2');

/** Resources that ordinary missions give. Clan research, Forma, Nitain and open world materials take more effort. */
const COMMON = new Set(['Salvage', 'AlloyPlate', 'Ferrite', 'PolymerBundle', 'Plastids', 'Rubedo', 'Nanospores', 'Circuits', 'Morphic', 'Gallium', 'Cryotic', 'OxiumAlloy', 'Neurode', 'NeuralSensor', 'OrokinCell', 'ControlModule'].map((n) => `/Lotus/Types/Items/MiscItems/${n}`));
const BY_TYPE: Record<string, string> = { Necramech: 'Archwings and Necramechs', 'Kitgun Component': 'Kitguns', 'Zaw Component': 'Zaws', 'K-Drive Component': 'K-Drives' };
const BY_CATEGORY: Record<string, string> = { Archwing: 'Archwings and Necramechs', 'Arch-Gun': 'Archguns', 'Arch-Melee': 'Archmelee' };
const PETS: [RegExp, string][] = [[/ Kavat$/, 'Kavats'], [/ (Moa|Hound)$/i, 'MOAs and Hounds'], [/ (Predasite|Vulpaphyla)$/, 'Predasites and Vulpaphylas'], [/./, 'Kubrows']];
/** One of SECTIONS in mastery.ts. */
export function sectionOf(i: WfcdItem): string {
	if (i.productCategory === 'OperatorAmps') return 'Amps';
	// The dataset calls these primary weapons.
	if (i.productCategory === 'SentinelWeapons') return 'Companion weapons';
	if (i.category === 'Pets') return PETS.find(([name]) => name.test(i.name ?? ''))![1];
	return BY_TYPE[i.type ?? ''] ?? BY_CATEGORY[i.category ?? ''] ?? i.category ?? 'Other';
}
const feedsHelminth = (i: WfcdItem) => i.category === 'Warframes' && i.type !== 'Necramech' && !/ (Prime|Umbra)$/.test(i.name ?? '');
/** 200 points per rank for what fights beside or carries you, 100 for weapons. */
const pointsFor = (i: WfcdItem) => (['Warframes', 'Sentinels', 'Pets', 'Archwing'].includes(i.category ?? '') || i.type === 'K-Drive Component' ? 6000 : 3000);
/** "... Location: Mars, Phobos and Europa." -> "Mars, Phobos and Europa" */
export const placeIn = (description?: string) => /Location:\s*(?:Obtained by )?([^\n]+?)\.?\s*$/.exec(description ?? '')?.[1] ?? null;

export function compileCraftables(items: WfcdItem[], recipes: Recipe[], names: Map<string, string>, primeRefs: Set<string>): Craftable[] {
	const byResult = new Map(recipes.map((r) => [r.resultType, r]));
	const result = new Map<string, Craftable>();
	for (const item of items) {
		if (!item.name || (!item.masterable && !primeRefs.has(item.uniqueName))) continue;
		// Orion comes with Sirius: the game lists both, but only one is built and gives mastery.
		if (item.productCategory === 'SpecialItems') continue;
		const needs = new Map<string, number>();
		let credits = 0;
		let seconds = 0;
		const add = (ref: string, times: number, depth: number) => {
			const recipe = byResult.get(ref);
			if (!recipe || depth > 3) return;
			credits += (recipe.buildPrice ?? 0) * times;
			if (depth === 0) seconds = recipe.buildTime ?? 0;
			for (const i of recipe.ingredients) {
				// Components such as a chassis are built from resources themselves.
				if (i.ItemType.startsWith('/Lotus/Types/Recipes/') && byResult.has(i.ItemType)) add(i.ItemType, times * i.ItemCount, depth + 1);
				else needs.set(i.ItemType, (needs.get(i.ItemType) ?? 0) + times * i.ItemCount);
			}
		};
		add(item.uniqueName, 1, 0);
		const list: Need[] = [...needs].flatMap(([ref, n]) =>
			// The parts of a prime are listed with its set already.
			ref.startsWith('/Lotus/Types/Recipes/') && primeRefs.has(item.uniqueName) ? [] : [{ ref, name: names.get(ref) ?? readable(ref), n }]
		);
		result.set(item.uniqueName, {
			ref: item.uniqueName, name: item.name, kind: sectionOf(item), mr: item.masteryReq ?? 0,
			credits, hours: Math.round(seconds / 3600), needs: list.sort((a, b) => a.name.localeCompare(b.name)),
			points: pointsFor(item),
			...(feedsHelminth(item) && { helminth: true }),
			// The main blueprint of a warframe costs credits too, but its parts come from bosses.
			...(item.bpCost && item.category !== 'Warframes' && list.length && !primeRefs.has(item.uniqueName) && list.every((n) => COMMON.has(n.ref)) && { blueprint: item.bpCost })
		});
	}
	return [...result.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const DE_CLASS: Record<string, RivenClass> = { Rifle: 'rifle', Shotgun: 'shotgun', Pistol: 'pistol', Kitgun: 'pistol', Archgun: 'archgun', Melee: 'melee', Zaw: 'melee' };
/** warframe.market calls archguns "rifle" and some pistols "shotgun", so the game's own list goes first. */
export function rivenClass(weapon: MarketWeapon, official: Map<string, string>): RivenClass | null {
	const known = DE_CLASS[official.get(weapon.i18n.en.name.toUpperCase()) ?? ''];
	if (known) return known;
	if (weapon.group === 'archgun') return 'archgun';
	if (weapon.group === 'secondary' || weapon.group === 'kitgun') return 'pistol';
	if (weapon.group === 'melee' || weapon.group === 'zaw') return 'melee';
	return (['rifle', 'shotgun', 'pistol', 'melee'] as const).find((c) => c === weapon.rivenType) ?? null;
}

const VARIANT = '(?:Prime|Wraith|Vandal|Prisma|Kuva|Tenet|Coda|Mara|Mk1|MK1|Dex|Secura|Sancti|Synoid|Rakta|Telos|Vaykor)';
export function compileWeapons(weapons: MarketWeapon[], items: WfcdItem[], official: Map<string, string>): RivenWeapon[] {
	const armed = items.filter((i) => i.name && i.criticalChance !== undefined);
	return weapons.flatMap((w) => {
		const cls = rivenClass(w, official);
		if (!cls) return [];
		const name = w.i18n.en.name;
		const same = new RegExp(`^(?:${VARIANT}[ -])?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: ${VARIANT})?$`);
		// Kitguns and zaws are built from parts, so there is no single weapon to look at.
		const variants = w.group === 'kitgun' || w.group === 'zaw' ? [] : armed.filter((i) => i.uniqueName === w.gameRef || same.test(i.name!));
		// The strongest variant decides: that is the one people put the riven on.
		const top = variants.sort((a, b) => score(b) - score(a))[0];
		return [{ slug: w.slug, name, cls, best: top ? toStats(top) : null }];
	}).sort((a, b) => a.name.localeCompare(b.name));
}
const score = (i: WfcdItem) => (i.criticalChance ?? 0) * (i.criticalMultiplier ?? 1) + (i.procChance ?? 0);
function toStats(i: WfcdItem): WeaponStats {
	const total = (i.damagePerShot ?? []).reduce((a, b) => a + b, 0);
	return {
		name: i.name!, crit: i.criticalChance ?? 0, critDamage: i.criticalMultiplier ?? 1, status: i.procChance ?? 0,
		rate: i.fireRate ?? 0, magazine: i.magazineSize ?? 0, slash: total ? (i.damagePerShot?.[2] ?? 0) / total : 0
	};
}

export const compileStats = (stats: MarketStat[]): GameData['stats'] =>
	stats.map((s) => ({ slug: s.slug, name: s.i18n.en.name, only: s.exclusiveTo ?? null, positiveOnly: !!s.positiveOnly, negativeOnly: !!s.negativeOnly })).sort((a, b) => a.name.localeCompare(b.name));

export interface WeeklyRiven { type: string; weapon: string | null; rerolled: boolean; median: number; min: number; max: number }
/** Digital Extremes' weekly file looks like JSON, but is not. It is read as text and never run. */
export function parseWeekly(text: string): WeeklyRiven[] {
	return text.split('{').slice(1).flatMap((block) => {
		const get = (key: string) => new RegExp(`"?\\b${key}"?\\s*:\\s*(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)"|([\\w.+-]+))`).exec(block);
		const text = (key: string) => { const m = get(key); return m ? (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1') : ''; };
		const type = text('itemType').replace(/ Riven Mod$/, '');
		const weapon = text('compatibility');
		const [median, min, max] = ['median', 'min', 'max'].map((k) => Number(text(k)));
		return type && Number.isFinite(median) ? [{ type, weapon: weapon && weapon !== 'null' ? weapon.toUpperCase() : null, rerolled: text('rerolled') === 'true', median, min, max }] : [];
	});
}
