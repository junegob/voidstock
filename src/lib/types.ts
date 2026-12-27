/** The compiled game data. Item ids are warframe.market's, refs are the game's own names. */
export interface PrimePart { id: string; slug: string; name: string; short: string; ducats: number; n: number }
export interface Prime { id: string; slug: string; ref: string; name: string; image: string | null; kind: string; parts: PrimePart[] }
export interface Relic { name: string; vaulted: boolean; rewards: { id: string; chance: number }[]; places: { where: string; chance: number }[] }
export interface Need { ref: string; name: string; n: number }
export interface Craftable { ref: string; name: string; kind: string; mr: number; credits: number; hours: number; needs: Need[] }
export type RivenClass = 'rifle' | 'shotgun' | 'pistol' | 'archgun' | 'melee';
export interface WeaponStats { name: string; crit: number; critDamage: number; status: number; rate: number; magazine: number; slash: number }
export interface RivenWeapon { slug: string; name: string; cls: RivenClass; best: WeaponStats | null }
export interface RivenStat { slug: string; name: string; only: string[] | null; positiveOnly: boolean; negativeOnly: boolean }
export interface GameData { primes: Prime[]; relics: Relic[]; craftables: Craftable[]; weapons: RivenWeapon[]; stats: RivenStat[] }

/** One cheap online offer. */
export interface Offer { platinum: number; quantity: number }
export interface Price { suggested: number | null; offers: Offer[]; at: number }
