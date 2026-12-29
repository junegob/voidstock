<script lang="ts">
	// What is worth more at Baro Ki'Teer than to other players. Parts are chosen first and then taken out together, as at the kiosk.
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Basket from '#lib/components/Basket.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PartCard from '#lib/components/PartCard.svelte';
	import PickHero from '#lib/components/PickHero.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { advise, dealOf, DEALS, pickDucats, spareText, type Counts } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	let prices = $state<Record<string, Price>>({});
	let waiting = $state(0);
	onMount(() => followPrices(data.rows.map((r) => r.id), (p, n) => { prices = { ...prices, ...p }; waiting = n; }));
	const rows = $derived(data.rows.map((r) => { const price = prices[r.id] ?? r.price; return { ...r, price, platinum: price?.suggested ?? 0, advice: advise(price?.suggested, data.threshold) }; }));
	type Row = (typeof rows)[number];
	const low = $derived(rows.filter((r) => r.advice === 'ducats'));
	const dear = $derived(rows.filter((r) => r.advice === 'sell' && r.ducats > 0));
	const unknown = $derived(rows.filter((r) => r.advice === 'unknown').length);

	const SORTS = [['deal', 'Best deals'], ['ducats', 'Most ducats'], ['name', 'Name']] as const;
	let sort = $state<(typeof SORTS)[number][0]>('deal');
	/** Also what sells for more than the limit. */
	let all = $state(false);
	const listed = $derived((all ? [...low, ...dear] : low).toSorted((a, b) => (sort === 'name' ? 0 : sort === 'ducats' ? b.ducats * b.free - a.ducats * a.free : dealOf(b.ducats, b.platinum).rate - dealOf(a.ducats, a.platinum).rate) || a.name.localeCompare(b.name)));

	let chosen = $state<Counts>({});
	const countOf = (r: Row) => Math.min(r.free, chosen[r.id] ?? 0);
	const sum = (list: Row[], count: (r: Row) => number) => list.reduce((s, r) => ({ n: s.n + count(r), ducats: s.ducats + count(r) * r.ducats, platinum: s.platinum + count(r) * r.platinum }), { n: 0, ducats: 0, platinum: 0 });
	const ready = $derived(sum(low, (r) => r.free));
	const basket = $derived(listed.filter((r) => countOf(r) > 0));
	const picked = $derived(sum(basket, countOf));
	const parts = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'part' : 'parts'}`;

	let need = $state<number | null>(null);
	let short = $state('');
	function pick(n: number) {
		short = '';
		const found = pickDucats(n, listed);
		chosen = found ?? Object.fromEntries(listed.map((r) => [r.id, r.free]));
		if (!found) short = `That is everything here, ${(n - sum(listed, (r) => r.free).ducats).toLocaleString('en')} ducats short.`;
	}

	let traded = $state<{ text: string; had: Counts } | null>(null);
	let problem = $state('');
	let busy = $state(false);
	async function keep(counts: Counts) {
		problem = '';
		busy = true;
		try {
			await send('save', { parts: counts });
			await invalidateAll();
			return true;
		} catch (e) {
			problem = (e as Error).message;
			return false;
		} finally {
			busy = false;
		}
	}
	async function trade() {
		const text = `${parts(picked.n)} for ${picked.ducats.toLocaleString('en')} ducats`;
		const had = Object.fromEntries(basket.map((r) => [r.id, r.owned]));
		if (!(await keep(Object.fromEntries(basket.map((r) => [r.id, r.owned - countOf(r)]))))) return;
		traded = { text, had };
		chosen = {};
		short = '';
		need = null;
	}
	async function undo() {
		if (traded && (await keep(traded.had))) traded = null;
	}
</script>

<div class="head"><TradesTitle current="ducats" /></div>
<div aria-live="polite">
	{#if problem}<p class="notice error gap">{problem}</p>{/if}
	{#if traded}<p class="notice undo gap">Taken out of your parts: {traded.text}. <button type="button" disabled={busy} onclick={undo}><Icon name="undo" />Undo</button></p>{/if}
</div>

{#if low.length || dear.length}
	<PickHero art={[...new Set(listed.flatMap((r) => r.image ?? []))].slice(0, 4)} title="Ready to trade in" amount={ready.ducats} unit="ducats" bind:need onpick={pick} disabled={!listed.length}
		text={ready.n ? `${parts(ready.n)} that would sell for about ${ready.platinum.toLocaleString('en')} p` : `Everything you have sells for ${data.threshold} p or more.`} />
	<div class="tools">
		<div class="segments" role="group" aria-label="Order">{#each SORTS as [id, name] (id)}<button type="button" aria-pressed={sort === id} onclick={() => (sort = id)}>{name}</button>{/each}</div>
		{#if dear.length}<label class="check"><input type="checkbox" bind:checked={all} />Also parts worth {data.threshold} p or more</label>{/if}
	</div>
{/if}
{#if listed.length}<p class="small gap">A deal is good when you get many ducats for the platinum you give up. 20 per platinum is great, under 5 is poor. Tap a card once for every copy you want to trade in.</p>{/if}
{#if waiting}<p class="small gap" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}

{#if listed.length}
	<ul class="part-cards">
		{#each listed as r (r.id)}
			{const n = $derived(countOf(r))}
			{const deal = $derived(dealOf(r.ducats, r.platinum))}
			<PartCard name={r.name} image={r.image} about="{spareText(r)} · sells for {r.platinum} p, {ago(r.price!.at)}" {n} max={r.free} sum="{(n * r.ducats).toLocaleString('en')} ducats" onchange={(to) => (chosen[r.id] = to)}>
				{#snippet value()}<span class="coin" data-value={r.ducats >= 100 ? 'gold' : r.ducats >= 45 ? 'silver' : 'bronze'}><Icon name="coin" /></span>{r.ducats}{/snippet}
				{#snippet extra()}<span class="pips" data-level={deal.level} aria-hidden="true">{#each [1, 2, 3, 4] as i (i)}<i class={{ on: i <= deal.level }}></i>{/each}</span><strong class="deal">{DEALS[deal.level]}</strong><span class="small">{deal.rate >= 10 ? Math.round(deal.rate) : deal.rate.toFixed(1)} ducats per platinum</span>{/snippet}
				<a class="button icon quiet" href="{resolve('/sell')}?item={r.id}" aria-label="Sell {r.name} to a player instead" title="Sell to a player instead"><Icon name="tag" /></a>
			</PartCard>
		{/each}
	</ul>
{:else if !waiting}<p class="card empty">{dear.length ? `Nothing sells for less than your limit of ${data.threshold} p.` : "Nothing to trade for ducats. Copies for primes you haven't crafted yet are kept."} <a href={dear.length ? resolve('/sell') : listUrl()}>{dear.length ? 'Sell instead' : 'Open inventory'}</a></p>{/if}
{#if unknown && !waiting}<p class="small note">{unknown} {unknown === 1 ? 'part has' : 'parts have'} no price. Check {unknown === 1 ? 'it' : 'them'} under <a href={resolve('/sell')}>Sell</a> before you trade {unknown === 1 ? 'it' : 'them'} in.</p>{/if}
{#if low.length}<p class="small note">Parts under <a href={resolve('/account')}>your limit</a> of {data.threshold} p are listed here. Copies you still need for crafting are not.</p>{/if}

{#if picked.n}
	<Basket total="{picked.ducats.toLocaleString('en')} ducats" about={short || `${parts(picked.n)}, worth about ${picked.platinum.toLocaleString('en')} p`} action="Traded in" {busy} ondo={trade} onclear={() => { chosen = {}; short = ''; }} />
{/if}

<style>
	.gap { margin-bottom: 14px; }
	.undo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.coin[data-value='bronze'] { color: #b5743f; }
	.coin[data-value='silver'] { color: #8f97b0; }
	.coin[data-value='gold'] { color: #cf9a2c; }
	.pips { display: flex; gap: 3px; }
	.pips i { width: 16px; height: 6px; background: var(--raised); }
	.pips .on { background: var(--accent); }
	.deal { font-size: 14px; }
	.note { margin-top: 12px; }
</style>
