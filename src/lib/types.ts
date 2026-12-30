/** The compiled game data. Item ids are warframe.market's, refs are the game's own names. */
export interface PrimePart { id: string; slug: string; name: string; short: string; ducats: number; n: number }
export interface Prime { id: string; slug: string; ref: string; name: string; image: string | null; kind: string; parts: PrimePart[] }
export interface Relic { name: string; vaulted: boolean; rewards: { id: string; chance: number }[]; places: { where: string; chance: number }[] }
export interface Need { ref: string; name: string; n: number }
/** A blueprint or part of something that is not a prime. `id` is the game's own name for it. */
export interface Piece { id: string; name: string; n: number; /** A part of another item, whose name is in `name` already. */ other?: boolean; /** Its place, only if `other`. */ from?: Source }
export interface Source { what: string; where: string; chance?: number }
export interface Craftable { ref: string; name: string; kind: string; mr: number; credits: number; hours: number; needs: Need[];
	/** The file name of its picture. */ image?: string;
	/** Mastery points for reaching rank 30. */ points?: number;
	/** Whether it can be levelled to 40, which gives a third more. */ forty?: boolean;
	/** The warframe it comes with, so it is never crafted itself. */ with?: string;
	/** Where its blueprint and parts come from. `chance` only for drops. */ from?: Source[];
	/** The blueprint first, then the parts. Not for primes, and not for what cannot be crafted. */ pieces?: Piece[];
	/** Whether the Helminth takes it: every warframe except primes and Umbra. */ helminth?: boolean;
	/** What the blueprint costs in credits, only for weapons made of common resources. */ blueprint?: number }
export type RivenClass = 'rifle' | 'shotgun' | 'pistol' | 'archgun' | 'melee';
export interface WeaponStats { name: string; crit: number; critDamage: number; status: number; rate: number; magazine: number; slash: number }
export interface RivenWeapon { slug: string; name: string; cls: RivenClass; best: WeaponStats | null; image?: string }
export interface RivenStat { slug: string; name: string; only: string[] | null; positiveOnly: boolean; negativeOnly: boolean }
export type ExtraKind = 'Mods' | 'Arcanes';
/** A mod or arcane. What one is worth depends on its rank, see items.ts. */
export interface Extra { id: string; slug: string; name: string; kind: ExtraKind; /** Not on warframe.market, so it has no slug and no price, and is never sold. */ unlisted?: boolean; /** Arcanes can be entered at every rank. */ arcane?: boolean; /** Requiem and antivirus mods lose a charge with every rank: rank 0 is full, the highest rank is used up. */ charges?: boolean; /** Its tab, see EXTRA_LISTS in lists.ts. */ type: string; /** Null for the few that have none. */ rarity: string | null; image: string | null; /** The highest rank, 0 if it has none. */ max: number; /** Which version is meant, if warframe.market has several. */ sub?: string }
/** `where` says where resources are found. It is missing in data stored by versions before 0.2. */
/** A mission or junction. Its mastery points, if any, come once on normal and once more on the Steel Path. */
export interface Mission { id: string; name: string; planet: string; type: string; points: number }
export interface GameData { /** Which version of compile.ts made this, see GAME_SHAPE. */ shape?: number; /** Pictures and types of what things are crafted from. */ resources?: Record<string, { image?: string; type?: string }>; /** The game's own names of mods, arcanes and relics, with our id or the relic's name. Baro's stock uses them. */ refs?: { extras: Record<string, string>; relics: Record<string, string> }; where?: Record<string, string>; /** Missing in data stored by versions before 0.16. */ extras?: Extra[]; primes: Prime[]; relics: Relic[]; craftables: Craftable[]; weapons: RivenWeapon[]; stats: RivenStat[]; missions?: Mission[] }

/** One cheap online offer. */
export interface Offer { platinum: number; quantity: number }
export interface Price { suggested: number | null; offers: Offer[]; at: number }
