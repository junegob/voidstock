<script lang="ts">
	// What is worth more at Baro Ki'Teer than to other players. Parts are chosen first and then taken out together, as at the kiosk.
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Hero from '#lib/components/Hero.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { advise, pickDucats, type Counts } from '#lib/stock.ts';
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
	const deal = (r: Row) => r.ducats / Math.max(1, r.platinum);
	const listed = $derived((all ? [...low, ...dear] : low).toSorted((a, b) => (sort === 'name' ? 0 : sort === 'ducats' ? b.ducats * b.free - a.ducats * a.free : deal(b) - deal(a)) || a.name.localeCompare(b.name)));

	let chosen = $state<Counts>({});
	const countOf = (r: Row) => Math.min(r.free, chosen[r.id] ?? 0);
	const sum = (list: Row[], count: (r: Row) => number) => list.reduce((s, r) => ({ n: s.n + count(r), ducats: s.ducats + count(r) * r.ducats, platinum: s.platinum + count(r) * r.platinum }), { n: 0, ducats: 0, platinum: 0 });
	const ready = $derived(sum(low, (r) => r.free));
	const basket = $derived(listed.filter((r) => countOf(r) > 0));
	const picked = $derived(sum(basket, countOf));
	const parts = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'part' : 'parts'}`;

	let need = $state<number | null>(null);
	let short = $state('');
	function pick(e: SubmitEvent) {
		e.preventDefault();
		short = '';
		if (!need || need < 1) return;
		const found = pickDucats(Math.round(need), listed);
		chosen = found ?? Object.fromEntries(listed.map((r) => [r.id, r.free]));
		if (!found) short = `That is everything here, ${(need - sum(listed, (r) => r.free).ducats).toLocaleString('en')} ducats short.`;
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
	<Hero art={[...new Set(listed.flatMap((r) => r.image ?? []))].slice(0, 4)}>
		<p class="worth"><span>Ready to trade in</span><strong>{ready.ducats.toLocaleString('en')} <small>ducats</small></strong></p>
		<p class="for">{ready.n ? `${parts(ready.n)} that would sell for about ${ready.platinum.toLocaleString('en')} p` : `Everything you have sells for ${data.threshold} p or more.`}</p>
		<form onsubmit={pick}>
			<label for="need">How many do you need?</label>
			<div><input id="need" type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder="500" bind:value={need} /><button class="go" disabled={!listed.length}>Pick for me</button></div>
		</form>
	</Hero>
	<div class="tools">
		<div class="segments" role="group" aria-label="Order">{#each SORTS as [id, name] (id)}<button type="button" aria-pressed={sort === id} onclick={() => (sort = id)}>{name}</button>{/each}</div>
		{#if dear.length}<label class="check"><input type="checkbox" bind:checked={all} />Also parts worth {data.threshold} p or more</label>{/if}
	</div>
{/if}
{#if waiting}<p class="small gap" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}

{#if listed.length}
	<ul class="cards">
		{#each listed as r (r.id)}
			{const n = $derived(countOf(r))}
			<li class={['card', 'part', { chosen: n }]}>
				<div class="top">
					<Picture file={r.image} size={56} />
					<span class="grow"><button type="button" class="name" aria-pressed={n > 0} onclick={() => (chosen[r.id] = n ? 0 : r.free)}>{r.name}</button><span class="small">{r.free} free · {r.platinum} p, {ago(r.price!.at)}</span></span>
					<span class="value" data-value={r.ducats >= 100 ? 'gold' : r.ducats >= 45 ? 'silver' : 'bronze'}><Icon name="coin" />{r.ducats}</span>
				</div>
				<div class="bottom">
					<Stepper value={n} max={r.free} label="Trade in {r.name}" onchange={(to) => (chosen[r.id] = to)} />
					<strong class="sum">{n ? `${(n * r.ducats).toLocaleString('en')} ducats` : ''}</strong>
					<a class="button icon quiet" href="{resolve('/sell')}?item={r.id}" aria-label="Sell {r.name} to a player instead" title="Sell to a player instead"><Icon name="tag" /></a>
				</div>
			</li>
		{/each}
	</ul>
{:else if !waiting}<p class="card empty">{dear.length ? `Nothing sells for less than your limit of ${data.threshold} p.` : "Nothing to trade for ducats. Copies for primes you haven't crafted yet are kept."} <a href={dear.length ? resolve('/sell') : listUrl()}>{dear.length ? 'Sell instead' : 'Open inventory'}</a></p>{/if}
{#if unknown && !waiting}<p class="small note">{unknown} {unknown === 1 ? 'part has' : 'parts have'} no price. Check {unknown === 1 ? 'it' : 'them'} under <a href={resolve('/sell')}>Sell</a> before you trade {unknown === 1 ? 'it' : 'them'} in.</p>{/if}
{#if low.length}<p class="small note">Parts under <a href={resolve('/account')}>your limit</a> of {data.threshold} p are listed here. Copies you still need for crafting are not.</p>{/if}

{#if picked.n}
	<div class="basket" role="region" aria-label="Chosen parts">
		<p role="status"><strong>{picked.ducats.toLocaleString('en')} ducats</strong><span class="small">{short || `${parts(picked.n)}, worth about ${picked.platinum.toLocaleString('en')} p`}</span></p>
		<button type="button" class="quiet" onclick={() => { chosen = {}; short = ''; }}>Clear</button>
		<button type="button" class="primary" disabled={busy} onclick={trade}><Icon name="check" />Traded in</button>
	</div>
{/if}

<style>
	.gap { margin-bottom: 14px; }
	.undo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.worth span { font-size: 14px; opacity: 0.85; }
	.worth strong { display: block; font-size: 40px; font-weight: 700; line-height: 1.1; }
	.worth small { font-size: 18px; font-weight: 600; opacity: 0.85; }
	.for { margin: 4px 0 16px; font-size: 14px; opacity: 0.85; }
	form div { display: flex; gap: 8px; margin-top: 4px; }
	form input { width: 120px; color: var(--text); border-color: transparent; }
	.go { background: #fff; color: #3b2374; }
	.tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; margin-bottom: 12px; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 10px; }
	.part { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 12px; }
	.part.chosen { background: var(--tint); outline: 2px solid var(--accent); outline-offset: -1px; }
	.top { display: flex; align-items: flex-start; gap: 12px; }
	.top .small { display: block; }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; font-weight: 600; line-height: 1.25; text-align: left; white-space: normal; }
	/* The whole card chooses it. */
	.name::after { content: ''; position: absolute; inset: 0; }
	.bottom { display: flex; align-items: center; gap: 10px; margin-top: auto; }
	.bottom > :global(:is(.stepper, a)) { position: relative; z-index: 1; }
	.sum { flex: 1; color: var(--accent); }
	.value { display: flex; flex: none; align-items: center; gap: 4px; font-weight: 700; }
	.value :global(svg) { color: var(--coin); }
	.value[data-value='bronze'] { --coin: #b5743f; }
	.value[data-value='silver'] { --coin: #8f97b0; }
	.value[data-value='gold'] { --coin: #cf9a2c; }
	.note { margin-top: 12px; }
	.basket { position: sticky; bottom: 12px; z-index: 2; display: flex; align-items: center; gap: 8px; margin-top: 16px; padding: 10px 12px 10px 18px; background: var(--panel); border: 1px solid var(--accent); border-radius: 12px; }
	.basket p { flex: 1; min-width: 0; }
	.basket strong { display: block; font-size: 18px; }
	@media (prefers-reduced-motion: no-preference) {
		.basket { animation: up 0.2s cubic-bezier(0.2, 0.8, 0.3, 1); }
		@keyframes up { from { opacity: 0; transform: translateY(16px); } }
	}
</style>
