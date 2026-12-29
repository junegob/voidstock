// warframe.market still has old pictures of some arcanes: another colour, or the symbol of another arcane.
// For those, the symbol from the game is put in the frame of a picture that is right.

/** By the hash in their file name, so that a new picture on warframe.market is used by itself. */
const OUTDATED = new Set([
	'bedeb0f2ceb9e91f99f682b990c09648', // the same one for Blade Charger, Bodyguard, Pistoleer, Primary Charger and Tanker
	'9cb48cdcc739b5306bb4e2a8b3868e72', // Akimbo Slip Shot
	'd5f7bf0949071f325145d596e35b3087', // Cascadia Overcharge
	'83218167b319a330d85249791386f866', 'a5f55caadd8f27ff5acbe25bbd9b00a7', 'd3cab5acf5703d92987d92188478d65d', // Emergence
	'75f8c32b70d1fa1fc211942ce7c3119e', // Eternal Eradicate
	'75738d3c111067da8e673bf8000a6710', 'accc2c9a2780152f354696b2549814bc', 'baca700cca91762be6465c5f52584fa7', // Primary Deadhead, Dexterity, Merciless
	'c688ab21ab8b336bce4bc4467a3e7010', '8fa0cf692f8f0e2f900e4175c5613460', '3269867879aabaa2cb4c47af6302ea4e', // the same for Secondary
	'93e9e7547e47068d710a638a90529a79', '86abb352aa3a2557d982719f96f5b3f6', '931038e226263ca655a8e3e4eeb76cf6', 'e6aabdd66ee9c050d79913a2b0eee1d2', // Residual
	'6c5d76f8b64896bd889ae8154e04d50f', '463239df295fca00049643a7b4b0ff8b', '1b72a86a16929c0a3c0848ca448e8783' // Theorem
]);
/** The first has the frame. The others only clean the strip where its own symbol is, because the darkest of all wins there. */
export const FLAT = ['residual_shock.931038e226263ca655a8e3e4eeb76cf6.128x128.png', 'theorem_infection.1b72a86a16929c0a3c0848ca448e8783.128x128.png', 'secondary_kinship.43ae6eafe467db9484220ac71028362d.128x128.png'];

const NAME = /^framed-([\w-]+\.png)\.svg$/;
/** The file name of a picture we put together, or null when the one from warframe.market is right. `known` are the files it has. */
export function framedName(thumb: string | null, symbol: string | undefined, known: Set<string>): string | null {
	const name = `framed-${symbol}.svg`;
	return thumb && OUTDATED.has(thumb.split('.').at(-3) ?? '') && NAME.test(name) && FLAT.every((f) => known.has(f)) ? name : null;
}
/** The symbol in such a picture. */
export const symbolOf = (file: string) => NAME.exec(file)?.[1] ?? null;

export interface Picture { type: string; bytes: Uint8Array }
export function drawFramed(frames: Picture[], symbol: Picture): Picture {
	const href = (p: Picture) => `href="data:${p.type};base64,${Buffer.from(p.bytes).toString('base64')}"`;
	const [frame, ...cleaners] = frames.map((p) => `<image ${href(p)} width="128" height="90"`);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="90" viewBox="0 0 128 90"><clipPath id="strip"><path d="M16 35h104v24H16z"/></clipPath>${frame}/>`
		+ `${cleaners.map((c) => `${c} clip-path="url(#strip)" style="mix-blend-mode:darken"/>`).join('')}<image ${href(symbol)} x="18" y="4" width="92" height="92"/></svg>`;
	return { type: 'image/svg+xml', bytes: Buffer.from(svg) };
}
