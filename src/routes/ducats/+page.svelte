<script lang="ts">
	// What is worth more at Baro Ki'Teer than to other players.
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { advise } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	let prices = $state<Record<string, Price>>({});
	let waiting = $state(0);
	const rows = $derived(data.rows.map((r) => { const price = prices[r.id] ?? r.price; return { ...r, price, advice: advise(price?.suggested, data.threshold) }; }));
	const ducats = $derived(rows.filter((r) => r.advice === 'ducats').sort((a, b) => b.ducats / Math.max(1, b.price!.suggested!) - a.ducats / Math.max(1, a.price!.suggested!)));
	const unknown = $derived(rows.filter((r) => r.advice === 'unknown').length);
	const total = $derived(ducats.reduce((n, r) => n + r.ducats * r.free, 0));
	onMount(() => followPrices(data.rows.map((r) => r.id), (p, n) => { prices = { ...prices, ...p }; waiting = n; }));

	const amounts = $state<Record<string, number>>({});
	let traded = $state<{ id: string; text: string; had: number } | null>(null);
	let problem = $state('');
	let busy = $state(false);
	async function keep(id: string, n: number) {
		problem = '';
		busy = true;
		try {
			await send('save', { parts: { [id]: n } });
			await invalidateAll();
			return true;
		} catch (e) {
			problem = (e as Error).message;
			return false;
		} finally {
			busy = false;
		}
	}
	async function trade(r: (typeof ducats)[number]) {
		const n = Math.min(r.free, Math.max(1, Math.round(amounts[r.id] ?? r.free)));
		if (!(await keep(r.id, r.owned - n))) return;
		traded = { id: r.id, text: `${n} × ${r.name} for ${(n * r.ducats).toLocaleString('en')} ducats`, had: r.owned };
		delete amounts[r.id];
	}
	async function undo() {
		if (traded && (await keep(traded.id, traded.had))) traded = null;
	}
</script>


<div class="head"><TradesTitle current="ducats" /></div>
<div class="stack">
	<div aria-live="polite">
		{#if problem}<p class="notice error">{problem}</p>{/if}
		{#if traded}<p class="notice undo">Taken out of your parts: {traded.text}. <button type="button" disabled={busy} onclick={undo}><Icon name="undo" />Undo</button></p>{/if}
	</div>
	{#if waiting}<p class="small" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}
	{#if ducats.length}
		<section class="card">
			<div class="between"><h2>Trade for ducats</h2><strong>{total.toLocaleString('en')} ducats</strong></div>
			<p class="small">These sell for less than <a href={resolve('/account')}>your limit</a> of {data.threshold} p. The best deals come first.</p>
			<ul class="rows">
				{#each ducats as r (r.id)}
					<li class="part">
						<Picture file={r.image} />
						<span class="grow"><strong>{r.name}</strong><span class="small">{r.free} free, {r.ducats} ducats each, {(r.ducats / Math.max(1, r.price!.suggested!)).toFixed(1)} per platinum. Sells for {r.price!.suggested} p, {ago(r.price!.at)}</span></span>
						<strong class="sum">{(r.ducats * r.free).toLocaleString('en')}</strong>
						{#if r.free > 1}<input type="number" min="1" max={r.free} aria-label="How many of {r.name} were traded" value={amounts[r.id] ?? r.free} onchange={(e) => (amounts[r.id] = Number(e.currentTarget.value))} />{/if}
						<IconButton type="button" class="primary" icon="check" label="Traded: {r.name}" disabled={busy} onclick={() => trade(r)} />
						<a class="button icon quiet" href="{resolve('/sell')}?item={r.id}" aria-label="Sell {r.name} to a player instead" title="Sell to a player instead"><Icon name="tag" /></a>
					</li>
				{/each}
			</ul>
		</section>
	{:else if !waiting}<p class="card empty">Nothing to trade for ducats. Copies for primes you haven't crafted yet are kept. <a href={listUrl()}>Open inventory</a></p>{/if}
	{#if unknown && !waiting}<p class="small">{unknown} {unknown === 1 ? 'part has' : 'parts have'} no price. Check {unknown === 1 ? 'it' : 'them'} under <a href={resolve('/sell')}>Sell</a> before you trade {unknown === 1 ? 'it' : 'them'} in.</p>{/if}
</div>

<style>
	.undo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.card { padding: 14px; }
	.card :is(h2, p) { padding-left: 6px; }
	.part { display: flex; align-items: center; gap: 10px; padding: 8px 6px; }
	.part .small { display: block; }
	.part input { width: 64px; }
	.sum { color: var(--accent); }
	@media (max-width: 800px) { .part { flex-wrap: wrap; justify-content: flex-end; } .part .grow { flex: 1 1 calc(100% - 60px); } .sum { margin-right: auto; padding-left: 50px; } }
</style>
