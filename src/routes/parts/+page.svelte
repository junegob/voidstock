<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import Toggle from '#lib/components/Toggle.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { availableCopies, completion, copiesOnSale, isCrafted, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	const owned = $state<Counts>(untrack(() => ({ ...data.owned })));
	const progress = $state<ProgressMap>(untrack(() => structuredClone($state.snapshot(data.progress))));
	const saver = new Saver();
	const FILTERS = [['all', 'All'], ['started', 'Missing parts'], ['complete', 'Complete'], ['spare', 'Spares']] as const;
	let filter = $state<(typeof FILTERS)[number][0]>('all');
	let search = $state('');

	const onSale = $derived(copiesOnSale(data.sales, data.primes));
	const kept = $derived(protectedCopies(data.primes, owned, progress));
	const free = $derived(availableCopies(owned, onSale, kept));
	const list = $derived(data.primes.map((p) => ({ p, c: completion(p, owned), spare: p.parts.reduce((n, x) => n + (free[x.id] ?? 0), 0) })));
	const shown = $derived(list.filter(({ p, c, spare }) => p.name.toLowerCase().includes(search.trim().toLowerCase()) && (filter === 'all' || (filter === 'started' ? c.have > 0 && c.have < c.need : filter === 'complete' ? c.sets > 0 : spare > 0))));
	const open = $derived(list.find((x) => x.p.slug === data.open));

	let prices = $state<Record<string, Price | null>>({});
	$effect(() => {
		const ids = open?.p.parts.map((x) => x.id) ?? [];
		prices = untrack(() => data.prices);
		return followPrices(ids, (p) => (prices = p));
	});
	function count(id: string, n: number) {
		owned[id] = n;
		saver.set('parts', id, n);
	}
	function flag(ref: string, which: 'crafted' | 'mastered' | 'goal') {
		const now = { crafted: false, mastered: false, goal: false, ...progress[ref] };
		progress[ref] = { ...now, [which]: !now[which] };
		saver.set('progress', ref, { ...now, [which]: !now[which] });
	}
	let craft = $state<Craft>();
	async function crafted(ref: string, name: string) {
		if (progress[ref]?.mastered) return;
		if (progress[ref]?.crafted) return flag(ref, 'crafted');
		await saver.flush();
		await craft?.ask(ref, name);
	}
	beforeNavigate(({ willUnload }) => {
		if (willUnload) void saver.flush(true);
		else if (saver.state !== 'saved') void saver.flush().then(() => invalidateAll());
	});
</script>

<svelte:head><title>Prime parts – Voidstock</title></svelte:head>

<div class="head">
	<h1>Prime parts</h1>
	<span class="small" role="status">{saver.state === 'saved' ? '' : saver.state === 'saving' ? 'Saving' : `${saver.problem} Trying again`}</span>
</div>
<Craft bind:this={craft} onchange={(now) => { Object.assign(owned, now.parts); Object.assign(progress, now.progress); }} />
{#if !data.primes.length}<NoData />{:else}
	<div class={['split', { open, single: !open }]}>
		<div class="stack">
			<div class="filters">
				<TextBox type="search" placeholder="Search" label="Search" bind:value={search} />
				<div class="segments">{#each FILTERS as [id, name] (id)}<button type="button" aria-pressed={filter === id} onclick={() => (filter = id)}>{name}</button>{/each}</div>
			</div>
			<ul class="rows card list">
				{#each shown as { p, c, spare } (p.id)}
					<li>
						<a class="line" href="?set={p.slug}" data-sveltekit-noscroll aria-current={data.open === p.slug}>
							<Picture file={p.image} />
							<span class="grow"><strong>{p.name}</strong><span class="meter"><span class="bar"><i style="width: {Math.round((c.have / c.need) * 100)}%"></i></span><span class="small">{c.have} of {c.need}</span></span></span>
							{#if spare}<span class="badge accent">{spare} spare</span>{/if}
							{#if isCrafted(progress[p.ref])}<span class="done" title="Crafted"><Icon name="hammer" /><span class="visually-hidden">Crafted</span></span>{/if}
						</a>
					</li>
				{:else}<li class="empty">No sets here.</li>{/each}
			</ul>
		</div>
		{#if open}
			{const { p, c } = $derived(open)}
			<section class="card detail" aria-label={p.name}>
				<div class="title">
					<a class="button icon quiet" href={resolve('/parts')} aria-label="Close" title="Close" data-sveltekit-noscroll><Icon name="cross" /></a>
					<h2>{p.name}</h2>
					<Picture file={p.image} size={56} />
				</div>
				<div class="flags">
					<Toggle icon="hammer" label="Crafted" on={isCrafted(progress[p.ref])} onclick={() => crafted(p.ref, p.name)} />
					<Toggle icon="star" label="Mastered" on={!!progress[p.ref]?.mastered} onclick={() => flag(p.ref, 'mastered')} />
					<Toggle icon="target" label="Goal" on={!!progress[p.ref]?.goal} onclick={() => flag(p.ref, 'goal')} />
				</div>
				<p class="small">{c.sets ? `${c.sets} complete ${c.sets === 1 ? 'set' : 'sets'}` : `Missing: ${c.missing.map((x) => (x.n > 1 ? `${x.n} ${x.short}` : x.short)).join(', ')}`}</p>
				<ul class="rows">
					{#each p.parts as x (x.id)}
						{const n = $derived(owned[x.id] ?? 0)}
						{const sources = $derived(data.sources.filter((s) => s.part === x.id))}
						<li class="part">
							<div class="top"><span class="grow"><strong>{x.short}{#if x.n > 1}<span class="small"> ×{x.n} per set</span>{/if}</strong>
								<span class="small">{x.ducats} ducats{#if prices[x.id]} · {prices[x.id]!.suggested ?? 'no sellers'}{prices[x.id]!.suggested ? ' p' : ''}, {ago(prices[x.id]!.at)}{/if}</span></span>
								<Stepper value={n} label={x.name} onchange={(v) => count(x.id, v)} /></div>
							{#if n}
								<div class="state">
									{#if kept[x.id]}<span class="badge">{kept[x.id]} kept for crafting</span>{/if}
									{#if onSale[x.id]}<span class="badge">{onSale[x.id]} for sale</span>{/if}
									{#if free[x.id]}<span class="badge accent">{free[x.id]} free</span><a href="{resolve('/sell')}?item={x.id}">Sell</a>{/if}
								</div>
							{/if}
							{#if sources.length}
								<details><summary class="small">{sources.length} {sources.length === 1 ? 'relic' : 'relics'}{#if sources.some((s) => s.owned)}, {sources.reduce((a, s) => a + s.owned, 0)} owned{/if}</summary>
									<ul class="sources">{#each sources as s (s.relic)}<li class="small"><span>{s.relic}{#if s.owned} · {s.owned} owned{/if}</span><span>{s.vaulted ? 'vaulted, ' : ''}{Math.round(s.chance)}%</span></li>{/each}</ul>
								</details>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}

<style>
	.filters { display: flex; flex-wrap: wrap; gap: 10px; }
	.filters :global(.text-box) { width: auto; flex: 1; min-width: 160px; }
	.list { padding: 6px; }
	.list > li { content-visibility: auto; contain-intrinsic-size: auto 60px; }
	.meter { display: flex; align-items: center; gap: 10px; }
	.meter .bar { flex: 1; max-width: 220px; height: 6px; }
	.done { color: var(--accent); }
	.title { display: flex; align-items: center; gap: 10px; }
	.title h2 { flex: 1; min-width: 0; }
	.flags, .state { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.part { display: grid; gap: 8px; padding: 10px 0; }
	.top { display: flex; align-items: center; gap: 8px; }
	.sources { display: grid; gap: 2px; margin-top: 6px; max-height: 190px; overflow-y: auto; }
	.sources li { display: flex; justify-content: space-between; gap: 10px; padding-right: 6px; }
</style>
