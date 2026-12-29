// Finding one of many by typing a few letters. Pure, like stock.ts.
export interface Option { id: string; name: string; /** Small text next to it. */ note?: string; /** Other words people type for it, like "cc". */ also?: string }

/** Every word typed must start a word of the name or of `also`. What starts with the whole text comes first. */
export function findOptions<T extends Option>(options: T[], text: string): T[] {
	const typed = text.trim().toLowerCase();
	if (!typed) return options;
	const words = typed.split(/\s+/);
	const rank = (o: T) => {
		const name = o.name.toLowerCase();
		const also = (o.also ?? '').toLowerCase().split(' ');
		if (name === typed || also.includes(typed)) return 0;
		if (name.startsWith(typed)) return 1;
		const parts = [...name.split(/[^\p{L}\p{N}]+/u), ...also];
		if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 2;
		return name.includes(typed) ? 3 : 4;
	};
	return options.map((o) => ({ o, r: rank(o) })).filter(({ r }) => r < 4).sort((a, b) => a.r - b.r).map(({ o }) => o);
}
