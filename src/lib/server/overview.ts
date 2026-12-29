import { advise, availableCopies, beatenBy, completion, copiesOnSale, isCrafted, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
import type { GameData, Price } from '#lib/types.ts';
import { getGame, pricesOf } from './catalog.ts';
import { getParts, getProgress, getSales, getSettings, nameIn } from './store.ts';

export interface StockRow { id: string; slug: string; name: string; image: string | null; ducats: number; owned: number; onSale: number; kept: number; free: number; price: Price | null; advice: 'sell' | 'ducats' | 'unknown' }

/** What somebody wants to craft, and how much of it is there. */
export function goalsOf({ craftables, primes }: GameData, owned: Counts, gear: Counts, progress: ProgressMap) {
	const byRef = new Map(primes.map((p) => [p.ref, p]));
	return craftables.filter((c) => progress[c.ref]?.goal).map((g) => {
		const p = byRef.get(g.ref);
		return { ref: g.ref, name: g.name, mr: g.mr, hours: g.hours, slug: p?.slug ?? null, image: p?.image ?? g.image ?? null, parts: p ? completion(p, owned) : g.pieces ? completion({ parts: g.pieces }, gear) : null, done: isCrafted(progress[g.ref]) };
	});
}

/** What someone has, what of it is free, and what to do with that. */
export async function getStock(account: string) {
	const game = getGame();
	const [owned, progress, sales, settings] = await Promise.all([getParts(account), getProgress(account), getSales(account), getSettings(account)]);
	const onSale = copiesOnSale(sales, game.primes);
	const kept = protectedCopies(game.primes, owned, progress);
	const free = availableCopies(owned, onSale, kept);
	const prices = pricesOf([...Object.keys(owned), ...sales.flatMap((s) => s.item ?? [])]);
	const seen = new Set<string>();
	const rows: StockRow[] = [];
	for (const prime of game.primes) for (const part of prime.parts) {
		if (!owned[part.id] || seen.has(part.id)) continue;
		seen.add(part.id);
		const price = prices[part.id] ?? null;
		rows.push({ id: part.id, slug: part.slug, name: part.name, image: prime.image, ducats: part.ducats, owned: owned[part.id], onSale: onSale[part.id] ?? 0, kept: kept[part.id] ?? 0, free: free[part.id], price, advice: advise(price?.suggested, settings.threshold) });
	}
	const images = new Map(game.primes.flatMap((p) => [p.id, ...p.parts.map((x) => x.id)].map((id) => [id, p.image] as const)));
	const slugs = new Map(game.primes.flatMap((p) => [[p.id, p.slug] as const, ...p.parts.map((x) => [x.id, x.slug] as const)]));
	return {
		owned, progress, settings, rows,
		sales: sales.filter((s) => !s.item || slugs.has(s.item)).map((s) => {
			const market = (s.item && prices[s.item]) || null;
			return { ...s, slug: s.item ? slugs.get(s.item)! : null, name: s.item ? nameIn(game, s.item) : s.name!, image: (s.item && images.get(s.item)) || null, market, better: beatenBy(s.price, market?.suggested) };
		})
	};
}
