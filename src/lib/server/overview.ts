import { advise, availableCopies, beatenBy, completion, copiesOnSale, isCrafted, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
import { itemIn, lastCopies, splitKey, usedUp } from '#lib/items.ts';
import type { ExtraKind, GameData, Price } from '#lib/types.ts';
import { getGame, pricesOf } from './catalog.ts';
import { getParts, getProgress, getSales, getSettings } from './store.ts';

export interface StockRow { kind: 'Prime parts' | ExtraKind; id: string; slug: string; name: string; image: string | null; ducats: number; owned: number; onSale: number; kept: number; free: number; price: Price | null; advice: 'sell' | 'ducats' | 'unknown' }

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
	const kept = { ...protectedCopies(game.primes, owned, progress), ...lastCopies(game.extras ?? [], owned, onSale) };
	const free = availableCopies(owned, onSale, kept);
	const prices = pricesOf([...Object.keys(owned), ...sales.flatMap((s) => s.item ?? [])]);
	const seen = new Set<string>();
	const rows: StockRow[] = [];
	for (const prime of game.primes) for (const part of prime.parts) {
		if (!owned[part.id] || seen.has(part.id)) continue;
		seen.add(part.id);
		const price = prices[part.id] ?? null;
		rows.push({ kind: 'Prime parts', id: part.id, slug: part.slug, name: part.name, image: prime.image, ducats: part.ducats, owned: owned[part.id], onSale: onSale[part.id] ?? 0, kept: kept[part.id] ?? 0, free: free[part.id], price, advice: advise(price?.suggested, settings.threshold) });
	}
	// Mods and arcanes give no ducats.
	const known = new Map((game.extras ?? []).map((x) => [x.id, x]));
	const extras: StockRow[] = Object.keys(owned).flatMap((id) => {
		const item = seen.has(id) ? null : itemIn(game, id);
		const price = prices[id] ?? null;
		const { id: plain, rank } = splitKey(id)!;
		const x = known.get(plain);
		return item && !item.unlisted ? [{ kind: x?.kind ?? 'Mods', id, slug: item.slug, name: item.name, image: item.image, ducats: 0, owned: owned[id], onSale: onSale[id] ?? 0, kept: kept[id] ?? 0, free: x && usedUp(x, rank) ? 0 : free[id], price, advice: advise(price?.suggested, settings.threshold) }] : [];
	});
	return {
		owned, progress, settings, rows, extras,
		sales: sales.flatMap((s) => {
			const item = s.item ? itemIn(game, s.item) : null;
			if (s.item && !item) return [];
			const market = (s.item && prices[s.item]) || null;
			return [{ ...s, slug: item?.slug ?? null, name: item?.name ?? s.name!, plain: item?.plain ?? s.name!, image: item?.image ?? null, market, better: beatenBy(s.price, market?.suggested) }];
		})
	};
}
