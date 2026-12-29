<script lang="ts">
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ago, followPrices, marketUrl, Problem, send, today } from '#lib/client.svelte.ts';
	import Copy from '#lib/components/Copy.svelte';
	import Drawer from '#lib/components/Drawer.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Picker from '#lib/components/Picker.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import { advise } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	let prices = $state<Record<string, Price>>({});
	let waiting = $state(0);
	const VIEWS = [['advice', 'Suggestions'], ['open', 'For sale'], ['market', 'On warframe.market']] as const;
	let view = $state<(typeof VIEWS)[number][0]>('advice');
	const priceOf = (r: { id: string; price: Price | null }) => prices[r.id] ?? r.price;
	const free = $derived(data.rows.filter((r) => r.free > 0).map((r) => { const price = priceOf(r); return { ...r, price, advice: advise(price?.suggested, data.threshold) }; }));
	const sell = $derived([...data.sets.map((s) => ({ ...s, price: priceOf(s) })).filter((s) => advise(s.price?.suggested, data.threshold) === 'sell'), ...free.filter((r) => r.advice === 'sell')].sort((a, b) => b.price!.suggested! - a.price!.suggested!));
	const low = $derived(free.filter((r) => r.advice === 'ducats').sort((a, b) => b.price!.suggested! - a.price!.suggested!));
	const unknown = $derived(free.filter((r) => r.advice === 'unknown'));

	onMount(() => {
		const stops = [
			followPrices([...data.rows.filter((r) => r.free > 0).map((r) => r.id), ...data.sets.map((s) => s.id)], (p, n) => { prices = { ...prices, ...p }; waiting = n; }),
			followPrices(data.sales.flatMap((s) => s.item ?? []), (_, n) => { if (!n) void invalidateAll(); }, true)
		];
		return () => stops.forEach((s) => s());
	});

	// The sale being prepared is in the address: `?new` asks what it is, then it is an item or a name.
	const params = $derived(page.url.searchParams);
	const itemId = $derived(params.get('item'));
	const mine = $derived(data.rows.find((r) => r.id === itemId) ?? data.sets.find((s) => s.id === itemId) ?? null);
	const item = $derived(mine ?? data.all.find((x) => x.id === itemId) ?? null);
	const other = $derived(itemId ? '' : (params.get('name') ?? '').trim());
	const name = $derived(item?.name ?? other);
	const options = $derived.by(() => {
		const have = new Map([...data.rows, ...data.sets].map((r) => [r.id, r.free]));
		return data.all.map((x) => ({ id: x.id, name: x.name, note: have.get(x.id) ? `${have.get(x.id)} free` : undefined })).sort((a, b) => Number(!!b.note) - Number(!!a.note));
	});
	let picked = $state('');
	let quantity = $state(1);
	let price = $state<number | null>(null);
	let live = $state<Price | null>(null);
	let loading = $state(false);
	let problem = $state('');
	/** What was warned about. The next click is a yes to that. */
	let warned = $state('');
	$effect(() => {
		const id = itemId;
		const asked = [Number(params.get('quantity')), Number(params.get('price'))];
		if (!name) return;
		untrack(() => {
			quantity = asked[0] || Math.max(1, mine?.free ?? 1);
			live = mine ? priceOf(mine) : null;
			price = asked[1] || (live?.suggested ?? null);
			problem = '';
			warned = '';
			loading = !!id;
		});
		if (id) send<{ price: Price | null }>('price', { item: id }).then(({ price: p }) => {
			if (id !== itemId || !p) return;
			if (price === (live?.suggested ?? null)) price = p.suggested;
			live = p;
		}).catch((e) => (problem = e.message)).finally(() => (loading = false));
	});
	const close = () => void goto(resolve('/sell'), { reset: false });
	const prepare = (what: Record<string, string | number>) => goto(`?${new URLSearchParams(Object.entries(what).map(([k, v]) => [k, String(v)]))}`, { reset: false, replace: params.has('new') });
	function start() {
		picked = '';
		problem = '';
		void goto('?new', { reset: false });
	}
	async function mark() {
		problem = '';
		try {
			await send('sell', { item: itemId, name: other, quantity, price, sure: !!warned });
			view = 'open';
			await goto(resolve('/sell'), { invalidateAll: true });
		} catch (e) {
			problem = (e as Problem).message;
			warned = ['protected', 'short'].includes((e as Problem).reason) ? (e as Problem).reason : '';
		}
	}
	/** Takes over a listing as it is. If there is something to confirm, the panel asks. */
	async function take(l: Listing) {
		problem = '';
		try {
			await send('sell', { item: l.item, quantity: l.quantity, price: l.platinum });
			await invalidateAll();
		} catch (e) {
			if (['protected', 'short'].includes((e as Problem).reason)) await prepare({ item: l.item, quantity: l.quantity, price: l.platinum });
			else problem = (e as Problem).message;
		}
	}
	async function act(action: string, body: object) {
		problem = '';
		try {
			const result = await send<{ trade?: string }>(action, body);
			if (result.trade) sold = result.trade;
		} catch (e) {
			problem = (e as Problem).message;
		}
		await invalidateAll();
	}
	let sold = $state<string | null>(null);
	const amounts = $state<Record<string, number>>({});

	type Listing = { item: string; name: string; platinum: number; quantity: number };
	let listings = $state<{ at: number; list: Listing[] } | 'missing' | null | undefined>();
	$effect(() => {
		if (view === 'market' && data.marketName && untrack(() => listings) === undefined) send<{ listings: { at: number; list: Listing[] } | 'missing' | null }>('listings').then((r) => (listings = r.listings), (e) => { listings = null; problem = e.message; });
	});
</script>


{#snippet row(r: { id: string; slug: string; name: string; image: string | null; free: number; ducats?: number; price: Price | null }, kind: string)}
	<li>
		<a class="line" href="?item={r.id}" data-sveltekit-noscroll aria-current={itemId === r.id}>
			<Picture file={r.image} />
			<span class="grow"><strong>{r.name}</strong><span class="small">{r.free} free</span></span>
			<span class="number"><strong>{kind === 'sell' ? `${r.price!.suggested} p` : `${r.ducats} ducats`}</strong><span class="small">{r.price ? (kind === 'unknown' ? 'no sellers, ' : '') + ago(r.price.at) : waiting ? 'loading' : 'no price'}</span></span>
		</a>
	</li>
{/snippet}

<div class="head"><TradesTitle current="sell" /><div class="segments">{#each VIEWS as [id, name] (id)}<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>{name}{id === 'open' && data.sales.length ? ` (${data.sales.length})` : ''}</button>{/each}</div><button type="button" class="primary" onclick={start}><Icon name="plus" />Sell something</button></div>
<div aria-live="polite">
	{#if problem && !name}<p class="notice error gap">{problem}</p>{/if}
	{#if sold}<p class="notice gap undo">Sold and logged. What you had entered is taken out of your parts. <button type="button" onclick={() => { const id = sold; sold = null; void act('undo', { id }); }}><Icon name="undo" />Undo</button></p>{/if}
</div>

<div class="stack">
		{#if view === 'advice'}
			{#if !free.length}<p class="card empty">Nothing in your inventory is free to sell. Copies for primes you haven't crafted yet are kept. <a href={listUrl()}>Open inventory</a></p>{/if}
			{#if waiting}<p class="small" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}
			{#if sell.length}<section class="card"><h2>Sell for platinum</h2><ul class="rows">{#each sell as r (r.id)}{@render row(r, 'sell')}{/each}</ul></section>{/if}
			{#if unknown.length}<section class="card"><h2>No price</h2><p class="small">Nobody online sells these, or the price is still loading. Check before you trade them for ducats.</p><ul class="rows">{#each unknown as r (r.id)}{@render row(r, 'unknown')}{/each}</ul></section>{/if}
			{#if low.length}<section class="card"><h2>Below your limit of {data.threshold} p</h2><p class="small">Better as <a href={resolve('/ducats')}>ducats</a>, but you can sell them too.</p><ul class="rows">{#each low as r (r.id)}{@render row(r, 'sell')}{/each}</ul></section>{/if}
		{:else if view === 'open'}
			<ul class="card rows">
				{#each data.sales as s (s.id)}
					<li class="sale">
						<span class="grow"><strong>{s.name}</strong><span class="small">{s.quantity} × {s.price} p{#if s.market}, lowest online {s.market.suggested ?? '–'} p, {ago(s.market.at)}{/if}</span></span>
						{#if s.better !== null}<button type="button" onclick={() => act('reprice', { id: s.id, price: s.better })} title="Someone sells for less. Change it at warframe.market too.">Change to {s.better} p</button>{/if}
						{#if s.slug}<a class="button icon quiet" href={marketUrl(s.slug)} target="_blank" rel="noreferrer" aria-label="Open {s.name} at warframe.market" title="Open at warframe.market"><Icon name="external" /></a>{/if}
						{#if s.quantity > 1}<input type="number" min="1" max={s.quantity} aria-label="How many of {s.name} were sold" value={amounts[s.id] ?? s.quantity} onchange={(e) => (amounts[s.id] = Number(e.currentTarget.value))} />{/if}
						<IconButton type="button" class="primary" icon="check" label="Sold: {s.name}" onclick={() => act('sold', { id: s.id, quantity: Math.min(amounts[s.id] ?? s.quantity, s.quantity), date: today() })} />
						<IconButton type="button" class="quiet" icon="cross" label="Not for sale any more: {s.name}" onclick={() => act('withdraw', { id: s.id })} />
					</li>
				{:else}<li class="empty">Nothing is marked for sale.</li>{/each}
			</ul>
		{:else if !data.marketName}
			<p class="card empty">Enter your warframe.market name in your <a href={resolve('/account')}>account</a> to see your visible listings here.</p>
		{:else if listings === undefined}<p class="card empty">Loading.</p>
		{:else if listings === 'missing'}<p class="card empty">warframe.market doesn't know “{data.marketName}”. <a href={resolve('/account')}>Change it</a></p>
		{:else if !listings}<p class="card empty">warframe.market can't be reached right now.</p>
		{:else}
			<ul class="card rows">
				{#each listings.list as l, i (i)}
					<li class="line"><span class="grow"><strong>{l.name}</strong><span class="small">{l.quantity} × {l.platinum} p</span></span>
						{#if data.sales.some((s) => s.item === l.item)}<span class="badge">Marked here</span>{:else}<button type="button" onclick={() => take(l)}>Mark for sale</button>{/if}</li>
				{:else}<li class="empty">No visible prime listings.</li>{/each}
			</ul>
			<p class="small">Visible listings of {data.marketName}, {ago(listings.at)}. Only prime parts and sets.</p>
		{/if}
</div>

{#if name || params.has('new')}
	<Drawer title={name || 'Sell something'} label="Prepare the sale" onclose={close}>
		<div class="body">
			{#if !name}
				<div class="field"><span>What do you sell?</span><Picker label="What do you sell?" placeholder="Search, or type any name" {options} bind:value={picked} onchoose={() => prepare({ item: picked })} onother={(name) => prepare({ name })} /></div>
				<p class="small">Prime parts and sets come with a price, also if they are not in your inventory. For anything else, like mods or arcanes, you set the price.</p>
			{:else}
				{#if item}
					<div>
						<p class="small">{#if loading}Asking for the current price.{:else if live}Cheapest online sellers, {ago(live.at)}{:else}No price yet.{/if}</p>
						{#if live?.offers.length}<ul class="offers">{#each live.offers as o, i (i)}<li class="badge">{o.platinum} p{#if o.quantity > 1} · {o.quantity}{/if}</li>{/each}</ul>{:else if live && !loading}<p>Nobody online sells this. Look at the page before you set a price.</p>{/if}
					</div>
				{/if}
				<form class="stack" onsubmit={(e) => { e.preventDefault(); void mark(); }}>
					<div class="pair"><label>Price in platinum, each<input type="number" min="1" max="100000" required bind:value={price} /></label><Copy text={String(price ?? '')} what="price" /></div>
					<div class="pair"><label>Quantity<input type="number" min="1" max="9999" required bind:value={quantity} oninput={() => { warned = ''; problem = ''; }} /></label><Copy text={String(quantity)} what="quantity" /></div>
					<div class="pair"><p class="grow">{name}</p><Copy text={name} what="name" /></div>
					<div aria-live="polite">{#if problem}<p class={['notice', warned ? 'warn' : 'error']}>{problem}{#if warned} Mark it anyway?{/if}</p>{/if}</div>
					<a class="button" href={item ? marketUrl(item.slug) : 'https://warframe.market/'} target="_blank" rel="noreferrer"><Icon name="external" />Post it at warframe.market</a>
					<button class="primary">{warned === 'protected' ? 'Sell the kept copy' : warned ? 'Mark it anyway' : 'Mark as for sale'}</button>
				</form>
			{/if}
		</div>
	</Drawer>
{/if}

<style>
	.gap { margin-bottom: 14px; }
	.undo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	@media (min-width: 801px) { .head > .segments { margin-left: auto; } }
	.body { display: grid; flex: 1; align-content: start; gap: 16px; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; overscroll-behavior: contain; }
	.field { display: grid; gap: 6px; font-weight: 600; font-size: 14px; }
	.stack > .card { padding: 14px; }
	.stack h2 { padding-left: 6px; }
	.stack section .small { padding-left: 6px; }
	.line .small, .sale .small { padding-left: 0 !important; }
	.sale { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 6px; }
	.sale .grow { min-width: 180px; }
	.sale input { width: 72px; }
	.offers { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
	.pair { display: flex; align-items: end; gap: 8px; }
	.pair > label { flex: 1; }
	p.grow { align-self: center; }
</style>
