// Baro Ki'Teer's visits, from the state of the game that Digital Extremes publishes for everyone. It needs no login.
import { readable, readVisit, unknownOf, type Names, type Visit } from '#lib/baro.ts';
import { getGame, outside, store, stored, usePictures, WFCD } from './catalog.ts';
import type { WfcdItem } from './compile.ts';

const STATE = process.env.TEST_ONLY_DATA_URL ? `${WFCD}/worldState.json` : 'https://api.warframe.com/cdn/worldState.php';
const MINUTE = 60_000;
const KEY = 'baro-1';
interface Known { visit: Visit | null; names: Names }
let known: Known & { at: number } = { visit: null, names: {}, at: 0 };
export const getBaro = () => known;

function use(data: Known, at: number) {
	known = { ...data, at };
	usePictures(Object.values(data.names).flatMap((n) => n.image ?? []));
}
/** Cosmetics are in large files, so they are only read when he sells something new. */
async function namesFor(refs: string[]): Promise<Names> {
	const names: Names = Object.fromEntries(refs.flatMap((ref) => (known.names[ref] ? [[ref, known.names[ref]]] : [])));
	const left = new Set(refs.filter((ref) => !names[ref]));
	for (const file of ['Skins', 'Glyphs', 'Sigils', 'Misc', 'Gear', 'Resources']) {
		if (!left.size) break;
		for (const i of (await (await outside(`${WFCD}/${file}.json`)).json()) as WfcdItem[]) if (i.name && left.delete(i.uniqueName)) names[i.uniqueName] = { name: i.name, image: i.imageName ?? null };
	}
	// Bundles are nowhere. This way nobody looks for them again every hour.
	for (const ref of left) names[ref] = { name: readable(ref), image: null };
	return names;
}
async function refresh() {
	const visit = readVisit((await (await outside(STATE)).json()) as Parameters<typeof readVisit>[0], Date.now());
	let names: Names = {};
	try {
		if (visit?.offers.length && getGame().refs) names = await namesFor(unknownOf(getGame(), visit.offers));
	} catch (e) {
		console.error('No names for what Baro sells:', (e as Error).message);
	}
	await store(KEY, { visit, names });
	use({ visit, names }, Date.now());
}
/** Every hour, but every three minutes while something should have changed. */
function pause(now: number): number {
	const { visit } = known;
	if (visit?.offers.length && !getGame().refs) return 0; // right after an update
	if (!visit || visit.end <= now || (visit.start <= now && !visit.offers.length)) return 3 * MINUTE;
	return Math.min(60 * MINUTE, (visit.start > now ? visit.start : visit.end) - now);
}
export async function startBaro() {
	const old = await stored<Known>(KEY);
	if (old) use(old.data, old.at);
	let next = 0;
	const tick = async () => {
		if (Date.now() < next) return;
		next = Infinity;
		await refresh().catch((e) => console.error('Asking for Baro failed:', e.message));
		next = Date.now() + pause(Date.now());
	};
	void tick();
	setInterval(tick, process.env.TEST_ONLY_DATA_URL ? 500 : MINUTE / 2).unref();
}
