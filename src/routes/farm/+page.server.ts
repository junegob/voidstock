import { bySection, chartPoints, easyMastery, pieceName, placeOf, resourceGroup, resourceList } from '#lib/mastery.ts';
import { copiesOnSale } from '#lib/stock.ts';
import { getGame } from '#lib/server/catalog.ts';
import { goalsOf } from '#lib/server/overview.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getGear, getParts, getProgress, getMissions, getRanks, getRelics, getResourceDates, getResources, getSales } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, untrack, url }) => {
	// The pages under this address share everything, so changing between them loads nothing.
	const account = untrack(() => needAccount(locals, url));
	const game = getGame();
	const { primes, relics, craftables } = game;
	const [owned, progress, mine, resources, sales, dates, gear, ranks, missions] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getResources(account), getSales(account), getResourceDates(account), getGear(account), getRanks(account), getMissions(account)]);
	const chart = chartPoints(game.missions ?? [], missions);
	const onSale = copiesOnSale(sales, primes);
	const free = Object.fromEntries(Object.entries(owned).map(([id, n]) => [id, Math.max(0, n - (onSale[id] ?? 0))]));
	const goals = craftables.filter((c) => progress[c.ref]?.goal);
	const byRef = new Map(primes.map((p) => [p.ref, p]));

	// Two goals can need the same part, so the wanted numbers are added up first.
	const wanted = new Map<string, { id: string; name: string; n: number }>();
	for (const g of goals) for (const p of byRef.get(g.ref)?.parts ?? []) {
		if (progress[g.ref]?.crafted || progress[g.ref]?.mastered) continue;
		wanted.set(p.id, { id: p.id, name: p.name, n: (wanted.get(p.id)?.n ?? 0) + p.n });
	}
	const missing = [...wanted.values()].map((w) => ({ ...w, have: owned[w.id] ?? 0 })).filter((w) => w.have < w.n);
	const missingGear = new Map<string, { id: string; name: string; where: string | null; have: number; n: number }>();
	for (const g of goals) if (!progress[g.ref]?.crafted && !progress[g.ref]?.mastered) for (const p of g.pieces ?? []) {
		missingGear.set(p.id, { id: p.id, name: pieceName(g.name, p), where: placeOf(g, p), have: gear[p.id] ?? 0, n: (missingGear.get(p.id)?.n ?? 0) + p.n });
	}
	const missingIds = new Set(missing.map((m) => m.id));
	const needs = new Map<string, { ref: string; name: string; n: number; by: string[] }>();
	let credits = 0;
	for (const g of goals) {
		if (progress[g.ref]?.crafted || progress[g.ref]?.mastered) continue;
		credits += g.credits;
		for (const n of g.needs) needs.set(n.ref, { ...n, n: (needs.get(n.ref)?.n ?? 0) + n.n, by: [...(needs.get(n.ref)?.by ?? []), g.name] });
	}
	const kinds = new Map<string, { done: number; all: number }>();
	const primeOnly = new Set(primes.map((p) => p.ref));
	for (const c of craftables) {
		const k = kinds.get(c.kind) ?? { done: 0, all: 0 };
		k.all++;
		if (progress[c.ref]?.mastered) k.done++;
		kinds.set(c.kind, k);
	}
	return {
		items: craftables.map(({ ref, name, kind }) => ({ ref, name, kind, prime: primeOnly.has(ref) })),
		progress,
		goals: goalsOf(game, owned, gear, progress),
		missing, missingGear: [...missingGear.values()].filter((p) => p.have < p.n),
		relics: relics.map((r) => ({ name: r.name, vaulted: r.vaulted, places: r.places, owned: mine[r.name] ?? 0, gives: r.rewards.filter((x) => missingIds.has(x.id)).map((x) => ({ id: x.id, name: wanted.get(x.id)!.name, chance: x.chance })) })).filter((r) => r.gives.length)
			.sort((a, b) => b.owned - a.owned || Number(a.vaulted) - Number(b.vaulted) || b.gives.length - a.gives.length),
		needs: [...needs.values()].sort((a, b) => a.name.localeCompare(b.name)),
		credits, resources, dates, 
		all: resourceList(craftables).map(({ ref, name }) => ({ ref, name, image: game.resources?.[ref]?.image ?? null, where: game.where?.[ref] ?? null, group: resourceGroup(ref, game.resources?.[ref]?.type) })),
		easy: easyMastery(game, free, mine, resources, progress, gear, ranks, chart),
		chartAll: chartPoints(game.missions ?? [], Object.fromEntries((game.missions ?? []).map((m) => [m.id, 2]))),
		ranks, chart, scored: craftables.filter((c) => progress[c.ref]?.mastered).map(({ ref, points, forty }) => ({ ref, points, forty })),
		mastery: [...kinds].map(([kind, k]) => ({ kind, ...k })).sort((a, b) => bySection(a.kind, b.kind))
	};
}) satisfies PageServerLoad;
