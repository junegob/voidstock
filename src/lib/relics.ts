// How relics are ordered and grouped wherever they are listed.
export const eraOf = (relic: string) => relic.split(' ')[0];
const ERAS = ['Lith', 'Meso', 'Neo', 'Axi'];
const place = (era: string) => (ERAS.indexOf(era) + 1 || ERAS.length + 1);
/** "Axi B2" comes before "Axi B10", and the eras are in the order of the game. */
export const byRelic = (a: { name: string }, b: { name: string }) => place(eraOf(a.name)) - place(eraOf(b.name)) || a.name.localeCompare(b.name, 'en', { numeric: true });
/** By era, or by letter if they are all from one. Without a letter, as in "Requiem IV", they stay together. */
export function groupRelics<T extends { name: string }>(relics: T[], eras: boolean): [string, { relic: T; short: string }[]][] {
	const groups = new Map<string, { relic: T; short: string }[]>();
	for (const relic of relics) {
		const short = relic.name.slice(eraOf(relic.name).length + 1);
		const group = eras ? eraOf(relic.name) : (/^[A-Z](?=\d)/.exec(short)?.[0] ?? '');
		groups.set(group, [...(groups.get(group) ?? []), { relic, short }]);
	}
	return [...groups];
}
