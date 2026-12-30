// Turns the lists of warframe.market and the datasets on GitHub into what the pages need.
import { framedName } from './framed.ts';
import { COMMON } from '#lib/mastery.ts';
import type { Extra, Craftable, GameData, Need, Piece, Prime, Relic, RivenClass, RivenWeapon, Source, WeaponStats, Mission } from '#lib/types.ts';

export interface MarketItem { id: string; slug: string; gameRef: string; tags: string[]; ducats?: number; maxRank?: number; subtypes?: string[]; i18n: { en: { name: string; thumb?: string } } }
export interface SetPart { id: string; slug: string; name: string; ducats: number; n: number }
export interface MarketWeapon { slug: string; gameRef: string; group: string; rivenType: string; i18n: { en: { name: string } } }
export interface MarketStat { slug: string; exclusiveTo?: string[]; positiveOnly?: boolean; negativeOnly?: boolean; i18n: { en: { name: string } } }
/** What is used of WFCD/warframe-items. */
export interface WfcdItem {
	uniqueName: string; name?: string; category?: string; type?: string; masterable?: boolean; masteryReq?: number; bpCost?: number; marketCost?: number; description?: string; productCategory?: string; maxLevelCap?: number; imageName?: string;
	criticalChance?: number; criticalMultiplier?: number; procChance?: number; fireRate?: number; magazineSize?: number; damagePerShot?: number[]; totalDamage?: number;
}
export interface WfcdRelic { uniqueName: string; name: string; locations?: { location: string; chance: number }[]; rewards: { chance: number; item: { warframeMarket?: { id: string } } }[] }
export interface Recipe { blueprint?: string; resultType: string; buildPrice?: number; buildTime?: number; ingredients: { ItemType: string; ItemCount: number }[]; num?: number }

export const isPrimeSet = (i: MarketItem) => i.tags.includes('set') && i.tags.includes('prime');

// A syndicate mod without a gameRef is not one mod, but "any augment of this syndicate".
// The locators are keys.
export const isExtra = (i: MarketItem) => (i.tags.includes('mod') || i.tags.includes('arcane_enhancement')) && (!!i.gameRef || !i.tags.includes('syndicate')) && !i.tags.includes('locator');
const RARITIES = ['Legendary', 'Riven', 'Rare', 'Uncommon', 'Common'];
/** What the game says about a mod or arcane. */
export interface ModFacts { type?: string; rarity?: string; imageName?: string; /** Only for companions: which ones it fits. */ pet?: string; /** Only for mods people can have. */ name?: string; max?: number }
export interface WfcdMod { uniqueName: string; name: string; type?: string; rarity?: string; imageName?: string; compatName?: string; fusionLimit?: number; excludeFromCodex?: boolean; introduced?: { name?: string } }
export function modFacts({ name, type, rarity, imageName, compatName, fusionLimit, excludeFromCodex, introduced }: WfcdMod): ModFacts {
	const real = / Mod$/.test(type ?? '') && !excludeFromCodex && introduced?.name && introduced.name !== 'TBA' && !/Set Mod|Riven|Transmutation|Artifact/.test(type ?? '');
	return { type, rarity, imageName, ...(type === 'Companion Mod' && { pet: compatName }), ...(real && { name, max: fusionLimit ?? 0 }) };
}
/** The game's name for a type, and the tab it goes to. The first that fits counts. */
const TYPES: [RegExp, string][] = [
	[/Riven/, 'Rivens'], [/^(Warframe|Peculiar)/, 'Warframe'], [/^(Primary|Shotgun|Bow)/, 'Primary'], [/^Secondary/, 'Secondary'], [/^(Melee|Stance)/, 'Melee'], [/^Posture/, 'Beast'], [/^Transmutation/, 'Transmutation'],
	[/^Arch-Gun/, 'Archgun'], [/^Arch-Melee/, 'Archmelee'], [/^(Archwing|K-Drive|Necramech)/, 'Vehicles'], [/^Plexus/, 'Railjack'], [/^Parazon/, 'Parazon'], [/^Operator/, 'Operator'], [/^Amp/, 'Amp'], [/^Kitgun/, 'Kitgun'], [/^Zaw/, 'Zaw']
];
/** For the few the game data doesn't have. Claws are a beast's, although they are also tagged melee. */
const TAGS: [string, string][] = [
	['riven_mod', 'Rivens'], ['archgun', 'Archgun'], ['archmelee', 'Archmelee'], ['necramech', 'Vehicles'], ['archwing', 'Vehicles'], ['railjack', 'Railjack'], ['k_drive', 'Vehicles'], ['parazon', 'Parazon'], ['claws', 'Beast'], ['beast', 'Beast'], ['kubrow', 'Beast'], ['kavat', 'Beast'],
	['companion', 'Companion'], ['sentinel', 'Robotic'], ['warframe', 'Warframe'], ['aura', 'Warframe'], ['primary', 'Primary'], ['secondary', 'Secondary'], ['melee', 'Melee'], ['stance', 'Melee'], ['operator', 'Operator']
];
/** The data calls these common, but in the game they are a class of their own. */
const isVeiled = (i: MarketItem) => !!i.subtypes?.includes('unrevealed');
/** From The Perita Rebellion. Some are mods, which the game calls Antique, and some are arcanes. */
const isArtifact = (i: MarketItem) => i.gameRef.includes('/Antiques/');
/** The market tags the Peculiar mods as both. */
const isArcane = (i: MarketItem) => i.tags.includes('arcane_enhancement') && !i.tags.includes('mod');
const BEASTS = /^beast$|claws$|kubrow$|kavat$|predasite$|vulpaphyla$|^helminth charger$/i;
/** Null when the game data says nothing. "Companion" fits all of them. */
function knownType({ type, pet }: ModFacts = {}): string | null {
	if (!type) return null;
	if (type === 'Companion Mod' && pet) return /^companion$/i.test(pet) ? 'Companion' : BEASTS.test(pet) ? 'Beast' : 'Robotic';
	return TYPES.find(([name]) => name.test(type))?.[1] ?? null;
}
/** Requiem and antivirus mods. Their rank counts the charges that are gone. */
const hasCharges = (i: MarketItem) => /\/Mods\/(Immortal|DataSpike\/Potency)\//.test(i.gameRef) && !!i.maxRank;
function typeOf(i: MarketItem, facts?: ModFacts): string {
	if (isArtifact(i)) return isArcane(i) ? 'Tektolyst artifacts' : 'Antique';
	if (isVeiled(i)) return 'Rivens';
	return knownType(facts) ?? TAGS.find(([tag]) => i.tags.includes(tag))?.[1] ?? ''; // something new, which is in All until it has a place
}
/** What WFCD leaves out or gets wrong. */
const FIXES: Record<string, ModFacts> = {
	'/Lotus/Types/Sentinels/SentinelPrecepts/LocateCreatures': { type: 'Companion Mod', pet: 'Oxylus', rarity: 'Common' }, // Scan Aquatic Lifeforms
	'/Lotus/Types/Sentinels/SentinelPrecepts/GhostAugmentCard': { type: 'Companion Mod', pet: 'Shade' }, // Ambush
	'/Lotus/Upgrades/Mods/Warframe/AvatarTimeLimitIncreaseMod': { type: 'Parazon Mod' }, // Intruder
	'/Lotus/Upgrades/Mods/Warframe/AvatarParryMeleeMod': { type: 'Melee Mod' }, // Parry
	'/Lotus/Upgrades/Mods/Rifle/Event/CorpusArena/SupraCorpusArenaMod': { type: 'Secondary Mod' }, // Thermagnetic Shells
	'/Lotus/Upgrades/Mods/Rifle/Event/Nightwave/NightwaveEmbolistAugmentMod': { type: 'Secondary Mod' }, // Vile Discharge
	// The market calls these two shotgun mods.
	'/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeStatusChanceSPSubMod': { type: 'Melee Mod' }, // Galvanized Elementalist
	'/Lotus/Upgrades/Mods/Melee/Expert/WeaponHeavyAttackEfficiencySPSubMod': { type: 'Melee Mod' } // Galvanized Reflex
};
/** Assault Mode replaced these in 2018. People kept their copies, but no source lists them any more. */
export const RETIRED: Record<string, ModFacts> = Object.fromEntries([['Striker', 'Carrier'], ['Swift Deth', 'Dethcube'], ['Warrior', 'Wyrm'], ['Retarget', 'Taxon']]
	.map(([name, pet]) => [`/Retired/${name.replace(' ', '')}`, { name, type: 'Companion Mod', pet, rarity: 'Common', max: 5 }]));
/** Mods and arcanes, the rarest first. The market leaves some rarities out, so the game's own count more. */
export function compileExtras(items: MarketItem[], known: Record<string, ModFacts> = {}): Extra[] {
	const facts = { ...known };
	for (const [ref, fix] of Object.entries(FIXES)) facts[ref] = { ...known[ref], ...fix };
	const rarity = (i: MarketItem) => isVeiled(i) ? 'Riven' : i.gameRef.includes('/Peculiars/') ? 'Peculiar' : RARITIES.find((r) => r === facts[i.gameRef]?.rarity) ?? RARITIES.find((r) => i.tags.includes(r.toLowerCase())) ?? null;
	// As in the game: these two come before the legendary mods, and the Peculiar ones are among them.
	const place = (x: Extra) => (x.name.startsWith('Galvanized ') ? -2 : x.name.startsWith('Amalgam ') ? -1 : x.rarity === 'Peculiar' ? 0 : x.rarity ? RARITIES.indexOf(x.rarity) : RARITIES.length);
	const fileOf = (i: MarketItem) => i.i18n.en.thumb?.split('/').pop() ?? null;
	const files = new Set(items.map((i) => fileOf(i) ?? ''));
	const refs = new Set(items.map((i) => i.gameRef)), names = new Set(items.map((i) => i.i18n.en.name.toLowerCase()));
	// Umbral mods and a few others can't be traded. People still want to see them in their collection.
	const unlisted = Object.entries(facts).flatMap(([ref, { name, max = 0, rarity, imageName, ...rest }]): Extra[] => !name || refs.has(ref) || names.has(name.toLowerCase()) ? [] : [{
		id: `wf-${ref.split('/').pop()}`, slug: '', name, kind: 'Mods', unlisted: true, type: knownType(rest) ?? '', rarity: RARITIES.find((r) => r === rarity) ?? null, image: imageName ?? null, max
	}]);
	return items.filter(isExtra).map((i): Extra => ({
		id: i.id, slug: i.slug, name: i.i18n.en.name, kind: isArcane(i) ? 'Arcanes' : 'Mods', ...(isArcane(i) && { arcane: true }), ...(hasCharges(i) && { charges: true }), type: typeOf(i, facts[i.gameRef]), rarity: rarity(i), image: framedName(fileOf(i), facts[i.gameRef]?.imageName, files) ?? fileOf(i), max: i.maxRank ?? 0,
		// The first is the normal one: "regular", or "unrevealed" for a veiled riven.
		...(i.subtypes?.length && { sub: i.subtypes[0] })
	})).concat(unlisted).sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));
}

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

/** `places` is for relics that the dataset has no places for. */
export function compileRelics(relics: WfcdRelic[], places: Origins['relics'] = {}): Relic[] {
	const result = new Map<string, Relic>();
	for (const relic of relics) {
		// Requiem Eterna cannot be refined, so it is just called "Requiem Eterna Relic".
		const name = / (Intact|Relic)$/.test(relic.name) ? relic.name.replace(/ \w+$/, '') : null;
		if (!name) continue;
		const rewards = relic.rewards.flatMap((r) => (r.item.warframeMarket ? [{ id: r.item.warframeMarket.id, chance: r.chance }] : []));
		const best = new Map<string, number>();
		for (const l of relic.locations ?? []) best.set(l.location, Math.max(best.get(l.location) ?? 0, l.chance));
		for (const p of places[name] ?? []) best.set(p.where, p.chance);
		const found = [...best].map(([where, chance]) => ({ where, chance })).sort((a, b) => b.chance - a.chance).slice(0, 4);
		const old = result.get(name);
		if (!old || found.length > old.places.length) result.set(name, { name, vaulted: !found.length, rewards, places: found });
	}
	const era = ['Lith', 'Meso', 'Neo', 'Axi'];
	const rank = (r: Relic) => (era.indexOf(r.name.split(' ')[0]) + 1 || 9);
	return [...result.values()].filter((r) => r.rewards.length).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en', { numeric: true }));
}

/** Which mod, arcane or relic the game means. Baro's stock only has those names. */
export const compileRefs = (items: MarketItem[], relics: WfcdRelic[]): NonNullable<GameData['refs']> => ({
	extras: Object.fromEntries(items.filter((i) => isExtra(i) && i.gameRef).map((i) => [i.gameRef, i.id])),
	relics: Object.fromEntries(relics.flatMap((r) => (/ (Intact|Relic)$/.test(r.name) ? [[r.uniqueName, r.name.replace(/ \w+$/, '')]] : [])))
});

/** "/Lotus/.../OrokinCell" -> "Orokin Cell", for the few things without a name in the lists. */
const readable = (ref: string) => ref.split('/').pop()!.replace(/([a-z])([A-Z0-9])/g, '$1 $2');

const BY_TYPE: Record<string, string> = { Necramech: 'Archwings and Necramechs', 'Kitgun Component': 'Kitguns', 'Zaw Component': 'Zaws', 'K-Drive Component': 'K-Drives' };
const BY_CATEGORY: Record<string, string> = { Archwing: 'Archwings and Necramechs', 'Arch-Gun': 'Archguns', 'Arch-Melee': 'Archmelee' };
const PETS: [RegExp, string][] = [[/ Kavat$/, 'Kavats'], [/ (Moa|Hound)$/i, 'MOAs and Hounds'], [/ (Predasite|Vulpaphyla)$/, 'Predasites and Vulpaphylas'], [/./, 'Kubrows']];
/** The dataset has it nowhere, because it is no weapon, but it is levelled like one. */
export const PLEXUS: WfcdItem = { uniqueName: '/Lotus/Types/Game/CrewShip/RailJack/DefaultHarness', name: 'Plexus', category: 'Railjack', type: 'Plexus', masterable: true };
/** What gives mastery although the dataset says it does not, with its place. `with` is the warframe that brings it along. */
const FORGOTTEN: { ref: RegExp; what: string; where: string; kind?: string; with?: string }[] = [
	{ ref: /\/SentAmpTrainingBarrel$/, what: 'Amp', where: 'the Quills in Cetus, after The War Within' },
	{ ref: /\/Sentients\/OperatorAmplifiers\/.*\/Barrel\//, what: 'Blueprint', where: 'the Quills in Cetus' },
	{ ref: /\/Corpus\/OperatorAmplifiers\/.*\/Barrel\//, what: 'Blueprint', where: 'Little Duck in Fortuna' },
	{ ref: /\/InfKitGun\/Barrels\//, what: 'Blueprint', where: 'Father in the Necralisk', kind: 'Kitguns' },
	{ ref: /\/BryskoHoundSuit$/, what: 'Companion', where: 'comes with Brysko', kind: 'MOAs and Hounds', with: 'Brysko' },
	{ ref: /\/KhoraKavatPowerSuit$/, what: 'Companion', where: 'comes with Khora', kind: 'Kavats', with: 'Khora' },
	{ ref: /\/KhoraPrimeKavatPowerSuit$/, what: 'Companion', where: 'comes with Khora Prime', kind: 'Kavats', with: 'Khora Prime' },
	{ ref: /\/RailJack\/DefaultHarness$/, what: 'Plexus', where: 'after the quest The Archwing' }
];
const forgotten = (i: WfcdItem) => FORGOTTEN.find((f) => f.ref.test(i.uniqueName));
export const givesMastery = (i: WfcdItem) => !!i.masterable || !!forgotten(i);
/** One of SECTIONS in mastery.ts. */
export function sectionOf(i: WfcdItem): string {
	const known = forgotten(i)?.kind;
	if (known) return known;
	if (i.productCategory === 'OperatorAmps' || i.type === 'Amp') return 'Amps';
	// The dataset calls these primary weapons.
	if (i.productCategory === 'SentinelWeapons') return 'Companion weapons';
	if (i.category === 'Pets') return PETS.find(([name]) => name.test(i.name ?? ''))![1];
	return BY_TYPE[i.type ?? ''] ?? BY_CATEGORY[i.category ?? ''] ?? i.category ?? 'Other';
}
const feedsHelminth = (i: WfcdItem) => i.category === 'Warframes' && i.type !== 'Necramech' && !/ (Prime|Umbra)$/.test(i.name ?? '');
/** 200 points per rank for what fights beside or carries you, 100 for weapons. */
const pointsFor = (i: WfcdItem) => (['Warframes', 'Sentinels', 'Pets', 'Archwing', 'Railjack'].includes(i.category ?? '') || i.type === 'K-Drive Component' ? 6000 : 3000);
/** "... Location: Mars, Phobos and Europa." -> "Mars, Phobos and Europa" */
export const placeIn = (description?: string) => /Location:\s*(?:Obtained by )?([^\n]+?)\.?\s*$/.exec(description ?? '')?.[1] ?? null;

/** Where things come from: the official drop tables, clan research and what vendors sell. */
export interface Origins { relics: Record<string, { where: string; chance: number }[]>; drops: Record<string, { where: string; chance: number }>; clan: string[]; sold: Record<string, string> }
export const NO_ORIGINS: Origins = { relics: {}, drops: {}, clan: [], sold: {} };
/** Only shops that are always there. Event shops come and go. */
const VENDORS: Record<string, string> = {
	'Duviri/AcrithisVendorManifest': 'Acrithis in Duviri', 'Duviri/AcrithisKullervoShopManifest': 'Acrithis in Duviri',
	'Kahl/ChipperVendorManifest': 'Chipper in the Drifter’s Camp', 'Zariman/ArchimedeanVoidEclipseManifest': 'Archimedean Yonta on the Zariman',
	'Deimos/OtakLastWishManifest': 'Otak in the Necralisk', 'EntratiLabs/EntratiLabsDisruptionVendorManifest': 'the Sanctum Anatomica',
	'GameModes/AscensionVendorManifest': 'Ordis in the Larunda Relay', 'Ostron/FiveFatesVendorManifest': 'Saya in Cetus', 'Solaris/NightcapVendorManifest': 'Nightcap in Fortuna',
	'TheHex/Temple1999VendorManifest': 'the Höllvania Central Mall', 'TheHex/HexScaldranWeaponsVendorManifest': 'the Höllvania Central Mall', 'TheHex/InfestedLichWeaponVendorManifest': 'the Höllvania Central Mall',
	'Hubs/PerrinSequenceWeaponVendorManifest': 'the Perrin Sequence, in relays'
};
/** "Venus/Fossa (<b>Assassination</b>)" -> "Fossa, Venus (Assassination)" */
export const placeName = (place: string) => place.replace(/<[^>]*>/g, '').replace(/^([^/(]+)\/([^(]+?) \(/, '$2, $1 (');
export function compileOrigins(drops: { place: string; item: string; chance: number | string }[], research: Record<string, unknown>, vendors: Record<string, { items?: { storeItem: string }[] }>): Origins {
	const best: Origins['drops'] = {};
	const relics: Origins['relics'] = {};
	for (const { place, item, chance } of drops) {
		const n = Number(chance);
		if (/^Requiem .* Relic$/.test(item)) (relics[item.replace(/ Relic$/, '')] ??= []).push({ where: placeName(place), chance: n });
		if (!PART.test(item) || / Prime /.test(item) || !(n > (best[item]?.chance ?? 0))) continue;
		best[item] = { where: placeName(place), chance: n };
	}
	const sold: Origins['sold'] = {};
	for (const [path, shop] of Object.entries(vendors)) {
		const name = VENDORS[path.split('/').slice(-2).join('/')];
		if (name) for (const i of shop.items ?? []) sold[i.storeItem.replace('/Lotus/StoreItems/', '/Lotus/')] = name;
	}
	return { relics, drops: best, clan: Object.keys(research), sold };
}
/** What the drop tables call parts of something that is crafted, so that no mod or resource slips in. */
const PART = / (Blueprint|Chassis|Neuroptics|Systems|Barrels?|Receivers?|Stock|Blades?|Handle|Hilt|Grip|String|(Upper|Lower) Limb|Limbs|Link|Guard|Head|Motor|Harness|Wings|Casing|Engine|Capsule|Weapon Pod|Pouch|Stars|Disc|Boot|Gauntlets?|Ornament|Chain|Carapace|Cerebrum|Heatsink|Core|Subcortex)$/;
/** Parts have no names in the data, but the game's own name ends with what it is: ".../RhinoHelmetComponent". */
const ENDING = /(?:(Upper|Lower)(Limb)|(Left|Right)(Gauntlet)|(WeaponPod|Helmet|[A-Z][a-z]+))(?:Component|Item)?$/;
const isPiece = (ref: string) => ref.startsWith('/Lotus/Types/Recipes/') || /\/Mechs\/\w+(Chassis|Engine|Systems|WeaponPod|Barrel|Receiver|Stock)Item$/.test(ref);
/** ".../SiriusScytheBlade" and ".../SiriusScytheBlueprint" both give "siriusscythe": the game's own name of the item they belong to. */
const stem = (ref: string) => ref.split('/').pop()!.replace(ENDING, '').toLowerCase();
/** What somebody collects before crafting it: the blueprint and the parts, each built or as a blueprint. */
export function piecesOf(name: string, recipe: Recipe, names: Map<string, string>, inTables: string[], owners = new Map<string, string>()): Piece[] {
	const list: Piece[] = recipe.ingredients.filter((i) => isPiece(i.ItemType)).map((i) => {
		const known = names.get(i.ItemType);
		const last = i.ItemType.split('/').pop()!;
		const found = ENDING.exec(last)?.slice(1).filter(Boolean).join(' ').replace('WeaponPod', 'Weapon Pod').replace('Helmet', 'Neuroptics');
		// Pride takes the blade of Wrath as well, and Chroma the neuroptics of Volt.
		const owner = owners.get(stem(i.ItemType));
		if (!known && found && owner && owner !== name) return { id: i.ItemType, name: `${owner} ${found}`, n: i.ItemCount, other: true };
		return { id: i.ItemType, name: known ? (known.startsWith(name + ' ') ? known.slice(name.length + 1) : known) : (found ?? readable(i.ItemType)), n: i.ItemCount };
	});
	// Players know a few under another name, which the drop tables have: Ghoulsaw's "Handle" is its Grip.
	const wrong = list.filter((p) => !p.other && !inTables.includes(p.name));
	const missing = inTables.filter((n) => n !== 'Blueprint' && !list.some((p) => p.name === n));
	if (wrong.length === 1 && missing.length === 1) wrong[0].name = missing[0];
	return [...(recipe.blueprint ? [{ id: recipe.blueprint, name: 'Blueprint', n: 1 }] : []), ...list];
}
function sourcesOf(item: WfcdItem, recipe: Recipe | undefined, origins: Origins, clan: Set<string>, parts: Map<string, [string, { where: string; chance: number }][]>): Source[] {
	const name = item.name!;
	const special = forgotten(item);
	if (special) return [{ what: special.what, where: special.where }];
	if (recipe?.blueprint && clan.has(recipe.blueprint)) return [{ what: 'Blueprint', where: 'clan research' }];
	const result: Source[] = [];
	if (item.bpCost && item.marketCost) result.push({ what: 'Blueprint', where: `market, ${item.bpCost.toLocaleString('en')} credits` });
	// Parts from the same place share a line, with the chance of the rarest.
	const places = new Map<string, { parts: string[]; chance: number }>();
	for (const [part, { where, chance }] of parts.get(name) ?? []) {
		if (part === 'Blueprint' && result.length) continue;
		const p = places.get(where) ?? { parts: [], chance: 100 };
		places.set(where, { parts: [...p.parts, part], chance: Math.min(p.chance, chance) });
	}
	for (const [where, p] of places) result.push({ what: p.parts.sort().join(', '), where, chance: p.chance });
	if (result.length) {
		// Some parts are in no list, and leaving them out would sound as if the blueprint were enough.
		if (item.category === 'Warframes' && result.every((s) => s.what === 'Blueprint')) result.push({ what: 'Parts', where: 'see the wiki' });
		return result;
	}
	const shop = origins.sold[recipe?.blueprint ?? ''] ?? origins.sold[item.uniqueName];
	if (shop) return [{ what: recipe ? 'Blueprint' : 'Sold', where: shop }];
	if (/^Kuva /.test(name)) return [{ what: 'Reward', where: 'Kuva Liches' }];
	if (/^Tenet /.test(name)) return [{ what: 'Reward', where: 'Sisters of Parvos' }];
	return [];
}

export function compileCraftables(items: WfcdItem[], recipes: Recipe[], names: Map<string, string>, primeRefs: Set<string>, origins: Origins = NO_ORIGINS): Craftable[] {
	const clan = new Set(origins.clan);
	// "Braton Vandal Barrel" belongs to the Braton Vandal, not to the Braton: the part is the last word or two.
	const known = new Set(items.map((i) => i.name));
	const parts = new Map<string, [string, { where: string; chance: number }][]>();
	for (const [full, drop] of Object.entries(origins.drops)) {
		const plain = full.replace(/ Blueprint$/, '');
		const part = known.has(plain) ? '' : (PART.exec(plain)?.[1] ?? null);
		const owner = part === null ? '' : part ? plain.slice(0, -part.length - 1) : plain;
		if (known.has(owner)) parts.set(owner, [...(parts.get(owner) ?? []), [part || 'Blueprint', drop]]);
	}
	const byResult = new Map(recipes.map((r) => [r.resultType, r]));
	const owners = new Map(items.flatMap((i) => { const blueprint = byResult.get(i.uniqueName)?.blueprint; return i.name && blueprint ? [[stem(blueprint), i.name] as const] : []; }));
	const result = new Map<string, Craftable>();
	for (const item of items) {
		if (!item.name || (!givesMastery(item) && !primeRefs.has(item.uniqueName))) continue;
		// Orion comes with Sirius: the game lists both, but only one is built and gives mastery.
		if (item.productCategory === 'SpecialItems' && !forgotten(item)) continue;
		// The game has a second Grimoire for a clone. Nobody can own it: only the real one has a blueprint.
		if (!byResult.has(item.uniqueName) && items.some((o) => o !== item && o.name === item.name && o.masterable && byResult.has(o.uniqueName))) continue;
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
		const recipe = byResult.get(item.uniqueName);
		const pieces = recipe && !primeRefs.has(item.uniqueName) && !/ Prime$/.test(item.name) ? piecesOf(item.name, recipe, names, (parts.get(item.name) ?? []).map(([part]) => part), owners) : [];
		for (const p of pieces) needs.delete(p.id);
		const list: Need[] = [...needs].flatMap(([ref, n]) =>
			// The parts of a prime are listed with its set already.
			ref.startsWith('/Lotus/Types/Recipes/') && primeRefs.has(item.uniqueName) ? [] : [{ ref, name: names.get(ref) ?? readable(ref), n }]
		);
		result.set(item.uniqueName, {
			ref: item.uniqueName, name: item.name, kind: sectionOf(item), mr: item.masteryReq ?? 0,
			credits, hours: Math.round(seconds / 3600), needs: list.sort((a, b) => a.name.localeCompare(b.name)),
			points: pointsFor(item),
			...(item.imageName && { image: item.imageName }),
			...((item.maxLevelCap === 40 || item.type === 'Necramech') && { forty: true }),
			...(!primeRefs.has(item.uniqueName) && { from: sourcesOf(item, byResult.get(item.uniqueName), origins, clan, parts) }),
			...(pieces.length && { pieces }),
			...(feedsHelminth(item) && { helminth: true }),
			// The main blueprint of a warframe costs credits too, but its parts come from bosses.
			...(item.bpCost && item.category !== 'Warframes' && list.length && pieces.length < 2 && !primeRefs.has(item.uniqueName) && list.every((n) => COMMON.has(n.ref)) && { blueprint: item.bpCost })
		});
	}
	for (const item of items) {
		const owner = forgotten(item)?.with;
		const frame = owner && [...result.values()].find((c) => c.name === owner);
		if (frame) result.get(item.uniqueName)!.with = frame.ref;
	}
	for (const c of result.values()) for (const p of c.pieces ?? []) {
		if (!p.other) continue;
		const owner = [...result.values()].find((o) => o.pieces?.some((x) => x.id === p.id && !x.other));
		const part = owner?.pieces?.find((x) => x.id === p.id)?.name ?? '';
		const from = owner?.from?.find((s) => s.what.split(', ').includes(part));
		if (from) p.from = from;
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
		const image = (variants.find((i) => i.name === name) ?? top ?? items.find((i) => i.name === name))?.imageName;
		return [{ slug: w.slug, name, cls, best: top ? toStats(top) : null, ...(image && { image }) }];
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

export interface Region { name: string; systemName: string; missionName?: string; missionType?: string; masteryExp?: number; /** 0 is a mission, 4 a dark sector, 7 a junction. The rest are hubs, arenas and duels. */ nodeType?: number; hidden?: boolean; nextNodes?: string[] }
/** The game's data has no points on junctions. Each gives 1,000. */
const JUNCTION = 1000;
/** "SPY" -> "Spy" */
const calm = (s: string) => (s === s.toUpperCase() ? s[0] + s.slice(1).toLowerCase() : s);
/** Free Flight is no mission, and the other two are checkpoints of the Descendia. */
const NO_MISSION = new Set(['CrewBattleNode556', 'SolNode254', 'SolNode255']);
/** What people call these places. */
const PLACES: Record<string, string> = { 'Höllvania': 'Höllvania, 1999', 'Dark Refractory, Deimos': 'Dark Refractory' };
/**
 * The Tau System is not in the game data we load yet. From https://www.warframe.com/en/patch-notes/pc/45-0-0: all missions of a region
 * give 1,000 points together, and 1,000 more on the Steel Path. How much a single one gives is not published, so they share it evenly.
 */
const TAU: Record<string, [name: string, type: string][]> = {
	Fornax: [['Racket', 'Racket'], ['Mayhem', 'Mayhem'], ['Zoff & Jeldrin', 'Assassination'], ['Void Cascade', 'Void cascade'], ['Spy', 'Spy'], ['Survival', 'Survival']],
	Perita: [['Olivine', 'Exterminate'], ['Ooid', 'Sandstorm Survival'], ['Coral', 'Harvest'], ['Silica', 'Engineer Defense'], ['Basalt', 'Convoy'], ['Garnet', 'Assassination']]
};
const TAU_POINTS = 1000;
const tau = (): Mission[] => Object.entries(TAU).flatMap(([region, list]) =>
	list.map(([name, type]) => ({ id: `Tau/${region}/${name}`, name, type, planet: `${region}, Tau`, points: TAU_POINTS / list.length })));

/** In Duviri, but missing in the game data. */
const ISLEWEAVER: Mission = { id: 'Duviri/Isleweaver', name: 'Isleweaver', planet: 'Duviri', type: 'Free roam', points: 0 };

/** Every mission and junction, also those that give no mastery points. `words` turns the game's names into English. */
export function compileMissions(regions: Record<string, Region>, words: Record<string, string>): Mission[] {
	// Brutus on Uranus is called hidden until its quest is done, but a path leads to it. Nothing leads to the really hidden ones.
	const reached = new Set(Object.values(regions).flatMap((r) => r.nextNodes ?? []));
	const origin = Object.entries(regions).flatMap(([id, r]) => {
		const junction = r.missionType === 'MT_JUNCTION';
		const points = junction ? JUNCTION : (r.masteryExp ?? 0);
		const [name, place] = [words[r.name], words[r.systemName]];
		const mission = junction || points > 0 || ([0, 4].includes(r.nodeType ?? 0) && r.missionType !== 'MT_PVP' && (!r.hidden || reached.has(id)) && !NO_MISSION.has(id));
		// Tau comes from the list above. Once the game data has it, the list can go.
		if (!mission || !name || !place || place in TAU) return [];
		const planet = PLACES[place] ?? place;
		return [{ id, planet, points, type: junction ? 'Junction' : calm(words[r.missionName ?? ''] ?? 'Mission'), name: junction ? name.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase()) : name }];
	});
	return origin.length ? [...origin, ...(origin.some((m) => m.name === ISLEWEAVER.name) ? [] : [ISLEWEAVER]), ...tau()] : [];
}
