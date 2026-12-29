import { bySection, easyMastery, resourceList } from '#lib/mastery.ts';
import { completion, copiesOnSale } from '#lib/stock.ts';
import { getGame } from '#lib/server/catalog.ts';
import { needAccount } from '#lib/server/guard.ts';
import { getParts, getProgress, getRelics, getResourceDates, getResources, getSales } from '#lib/server/store.ts';
import type { PageServerLoad } from './$types';

export const load = (async ({ locals, url }) => {
	const account = needAccount(locals, url);
	const game = getGame();
	const { primes, relics, craftables } = game;
	const [owned, progress, mine, resources, sales, dates] = await Promise.all([getParts(account), getProgress(account), getRelics(account), getResources(account), getSales(account), getResourceDates(account)]);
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
	const missingIds = new Set(missing.map((m) => m.id));
	const needs = new Map<string, { ref: string; name: string; n: number }>();
	let credits = 0;
	for (const g of goals) {
		if (progress[g.ref]?.crafted || progress[g.ref]?.mastered) continue;
		credits += g.credits;
		for (const n of g.needs) needs.set(n.ref, { ...n, n: (needs.get(n.ref)?.n ?? 0) + n.n });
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
		goals: goals.map((g) => { const p = byRef.get(g.ref); return { ref: g.ref, name: g.name, mr: g.mr, hours: g.hours, slug: p?.slug ?? null, parts: p ? completion(p, owned) : null, done: !!(progress[g.ref]?.crafted || progress[g.ref]?.mastered) }; }),
		missing,
		relics: relics.map((r) => ({ name: r.name, vaulted: r.vaulted, places: r.places, owned: mine[r.name] ?? 0, gives: r.rewards.filter((x) => missingIds.has(x.id)).map((x) => ({ id: x.id, name: wanted.get(x.id)!.name, chance: x.chance })) })).filter((r) => r.gives.length)
			.sort((a, b) => b.owned - a.owned || Number(a.vaulted) - Number(b.vaulted) || b.gives.length - a.gives.length),
		needs: [...needs.values()].sort((a, b) => a.name.localeCompare(b.name)),
		credits, resources, dates, all: resourceList(craftables),
		easy: easyMastery(game, free, mine, resources, progress),
		mastery: [...kinds].map(([kind, k]) => ({ kind, ...k })).sort((a, b) => bySection(a.kind, b.kind))
	};
}) satisfies PageServerLoad;
