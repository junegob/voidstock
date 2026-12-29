<script lang="ts">
	import { listUrl } from '#lib/lists.ts';
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ago, followPrices, marketUrl, Problem, send, today } from '#lib/client.svelte.ts';
	import Copy from '#lib/components/Copy.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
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
	const ducats = $derived(free.filter((r) => r.advice === 'ducats').sort((a, b) => b.ducats / Math.max(1, b.price!.suggested!) - a.ducats / Math.max(1, a.price!.suggested!)));
	const unknown = $derived(free.filter((r) => r.advice === 'unknown'));
	const totalDucats = $derived(ducats.reduce((n, r) => n + r.ducats * r.free, 0));
	const perPlatinum = (d: number, p: number) => (d / Math.max(1, p)).toFixed(1);

	onMount(() => {
		const stops = [
			followPrices([...data.rows.filter((r) => r.free > 0).map((r) => r.id), ...data.sets.map((s) => s.id)], (p, n) => { prices = { ...prices, ...p }; waiting = n; }),
			followPrices(data.sales.map((s) => s.item), (_, n) => { if (!n) void invalidateAll(); }, true)
		];
		return () => stops.forEach((s) => s());
	});

	// The sale being prepared. Everything can be changed before it is marked.
	const itemId = $derived(page.url.searchParams.get('item'));
	const item = $derived(data.rows.find((r) => r.id === itemId) ?? data.sets.find((s) => s.id === itemId) ?? null);
	let quantity = $state(1);
	let price = $state<number | null>(null);
	let live = $state<Price | null>(null);
	let loading = $state(false);
	let problem = $state('');
	let sure = $state(false);
	$effect(() => {
		const id = itemId;
		if (!id) return;
		untrack(() => {
			quantity = Math.max(1, item?.free ?? 1);
			live = item ? priceOf(item) : null;
			price = live?.suggested ?? null;
			problem = '';
			sure = false;
			loading = true;
		});
		send<{ price: Price | null }>('price', { item: id }).then(({ price: p }) => {
			if (id !== itemId || !p) return;
			if (price === (live?.suggested ?? null)) price = p.suggested;
			live = p;
		}).catch((e) => (problem = e.message)).finally(() => (loading = false));
	});
	async function mark() {
		problem = '';
		try {
			await send('sell', { item: itemId, quantity, price, sure });
			view = 'open';
			await goto(resolve('/sell'), { invalidateAll: true });
		} catch (e) {
			problem = (e as Problem).message;
			if ((e as Problem).reason === 'protected') sure = true;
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

<svelte:head><title>Sell – Voidstock</title></svelte:head>

{#snippet row(r: { id: string; slug: string; name: string; image: string | null; free: number; ducats?: number; price: Price | null }, kind: string)}
	<li>
		<a class="line" href="?item={r.id}" data-sveltekit-noscroll aria-current={itemId === r.id}>
			<Picture file={r.image} />
			<span class="grow"><strong>{r.name}</strong><span class="small">{r.free} free{#if kind === 'ducats' && r.price?.suggested}, {perPlatinum(r.ducats!, r.price.suggested)} ducats per platinum{/if}</span></span>
			<span class="number"><strong>{kind === 'ducats' ? `${r.ducats! * r.free} ducats` : kind === 'sell' ? `${r.price!.suggested} p` : `${r.ducats} ducats`}</strong><span class="small">{r.price ? (kind === 'ducats' ? `${r.price.suggested} p, ` : kind === 'unknown' ? 'no sellers, ' : '') + ago(r.price.at) : waiting ? 'loading' : 'no price'}</span></span>
		</a>
	</li>
{/snippet}

<div class="head"><h1>Sell</h1><div class="segments">{#each VIEWS as [id, name] (id)}<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>{name}{id === 'open' && data.sales.length ? ` (${data.sales.length})` : ''}</button>{/each}</div></div>
<div aria-live="polite">
	{#if problem && !item}<p class="notice error gap">{problem}</p>{/if}
	{#if sold}<p class="notice gap undo">Sold, logged and taken out of your parts. <button type="button" onclick={() => { const id = sold; sold = null; void act('undo', { id }); }}><Icon name="undo" />Undo</button></p>{/if}
</div>

<div class={['split', { open: item, single: !item }]}>
	<div class="stack">
		{#if view === 'advice'}
			{#if !free.length}<p class="card empty">Nothing is free to sell. Copies for primes you haven't crafted yet are kept. <a href={listUrl()}>Open checklist</a></p>{/if}
			{#if waiting}<p class="small" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}
			{#if sell.length}<section class="card"><h2>Sell for platinum</h2><ul class="rows">{#each sell as r (r.id)}{@render row(r, 'sell')}{/each}</ul></section>{/if}
			{#if ducats.length}<section class="card"><div class="between"><h2>Trade for ducats</h2><strong>{totalDucats.toLocaleString('en')} ducats</strong></div><p class="small">These sell for less than <a href={resolve('/account')}>your limit</a> of {data.threshold} p.</p><ul class="rows">{#each ducats as r (r.id)}{@render row(r, 'ducats')}{/each}</ul></section>{/if}
			{#if unknown.length}<section class="card"><h2>No price</h2><p class="small">Nobody online sells these, or the price is still loading. Check before you trade them for ducats.</p><ul class="rows">{#each unknown as r (r.id)}{@render row(r, 'unknown')}{/each}</ul></section>{/if}
		{:else if view === 'open'}
			<ul class="card rows">
				{#each data.sales as s (s.id)}
					<li class="sale">
						<span class="grow"><strong>{s.name}</strong><span class="small">{s.quantity} × {s.price} p{#if s.market}, lowest online {s.market.suggested ?? '–'} p, {ago(s.market.at)}{/if}</span></span>
						{#if s.better !== null}<button type="button" onclick={() => act('reprice', { id: s.id, price: s.better })} title="Someone sells for less. Change it at warframe.market too.">Change to {s.better} p</button>{/if}
						<a class="button icon quiet" href={marketUrl(s.slug)} target="_blank" rel="noreferrer" aria-label="Open {s.name} at warframe.market" title="Open at warframe.market"><Icon name="external" /></a>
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
						{#if data.sales.some((s) => s.item === l.item)}<span class="badge">Marked here</span>{:else}<button type="button" onclick={() => act('sell', { item: l.item, quantity: l.quantity, price: l.platinum })}>Mark for sale</button>{/if}</li>
				{:else}<li class="empty">No visible prime listings.</li>{/each}
			</ul>
			<p class="small">Visible listings of {data.marketName}, {ago(listings.at)}. Only prime parts and sets.</p>
		{/if}
	</div>

	{#if item}
		<section class="card detail" aria-label="Prepare the sale">
			<div class="between"><h2>{item.name}</h2><a class="button icon quiet" href={resolve('/sell')} aria-label="Close" title="Close" data-sveltekit-noscroll><Icon name="cross" /></a></div>
			<div>
				<p class="small">{#if loading}Asking for the current price.{:else if live}Cheapest online sellers, {ago(live.at)}{:else}No price yet.{/if}</p>
				{#if live?.offers.length}<ul class="offers">{#each live.offers as o, i (i)}<li class="badge">{o.platinum} p{#if o.quantity > 1} · {o.quantity}{/if}</li>{/each}</ul>{:else if live && !loading}<p>Nobody online sells this. Look at the page before you set a price.</p>{/if}
			</div>
			<form class="stack" onsubmit={(e) => { e.preventDefault(); void mark(); }}>
				<div class="pair"><label>Price in platinum<input type="number" min="1" max="100000" required bind:value={price} /></label><Copy text={String(price ?? '')} what="price" /></div>
				<div class="pair"><label>Quantity<input type="number" min="1" max="9999" required bind:value={quantity} /></label><Copy text={String(quantity)} what="quantity" /></div>
				<div class="pair"><p class="grow">{item.name}</p><Copy text={item.name} what="name" /></div>
				<div aria-live="polite">{#if problem}<p class={['notice', sure ? 'warn' : 'error']}>{problem}{#if sure} Mark it anyway?{/if}</p>{/if}</div>
				<a class="button" href={marketUrl(item.slug)} target="_blank" rel="noreferrer"><Icon name="external" />Post it at warframe.market</a>
				<button class="primary">{sure ? 'Sell the kept copy' : 'Mark as for sale'}</button>
			</form>
		</section>
	{/if}
</div>

<style>
	.gap { margin-bottom: 14px; }
	.undo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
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
