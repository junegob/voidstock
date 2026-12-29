<script lang="ts">
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ago, followPrices, marketUrl, Problem, send, today } from '#lib/client.svelte.ts';
	import Basket from '#lib/components/Basket.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import Drawer from '#lib/components/Drawer.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import PartCard from '#lib/components/PartCard.svelte';
	import PickHero from '#lib/components/PickHero.svelte';
	import Picker from '#lib/components/Picker.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import { advise, bestSales, fitCopies, pickPlatinum, roomFor, spareText, type Counts } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	let prices = $state<Record<string, Price>>({});
	let waiting = $state(0);
	const VIEWS = [['advice', 'Suggestions'], ['open', 'For sale'], ['market', 'On warframe.market']] as const;
	let view = $state<(typeof VIEWS)[number][0]>('advice');
	const priceOf = (r: { id: string; price: Price | null }) => prices[r.id] ?? r.price;
	const rows = $derived([...data.sets, ...data.rows.filter((r) => r.free > 0)].map((r) => { const price = priceOf(r); return { ...r, price, platinum: price?.suggested ?? 0, advice: advise(price?.suggested, data.threshold) }; }));
	type Row = (typeof rows)[number];
	const SORTS = [['price', 'Highest price'], ['total', 'Most in total'], ['name', 'Name']] as const;
	let sort = $state<(typeof SORTS)[number][0]>('price');
	const sorted = $derived(rows.toSorted((a, b) => (sort === 'name' ? 0 : sort === 'total' ? b.platinum * b.free - a.platinum * a.free : b.platinum - a.platinum) || a.name.localeCompare(b.name)));
	const sell = $derived(sorted.filter((r) => r.advice === 'sell'));
	// A set without a price, or a cheap one, says nothing that its parts don't.
	const low = $derived(sorted.filter((r) => r.advice === 'ducats' && !data.contents[r.id]));
	const unknown = $derived(sorted.filter((r) => r.advice === 'unknown' && !data.contents[r.id]));

	const copies = $derived<Counts>(Object.fromEntries(data.rows.map((r) => [r.id, r.free])));
	const worth = $derived(Object.fromEntries(rows.map((r) => [r.id, r.platinum])));
	const best = $derived(bestSales(Object.fromEntries(sell.map((r) => [r.id, r.platinum])), copies, data.contents));
	const sum = (counts: Counts) => Object.entries(counts).reduce((s, [id, n]) => ({ n: s.n + n, platinum: s.platinum + n * (worth[id] ?? 0) }), { n: 0, platinum: 0 });
	const ready = $derived(sum(best));
	const asked = $derived(data.sales.reduce((n, s) => n + s.quantity * s.price, 0));
	const things = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'item' : 'items'}`;

	let chosen = $state<Counts>({});
	/** Never more than there is, also when a set and its parts are chosen. */
	const fitting = $derived(fitCopies(chosen, copies, data.contents));
	const picked = $derived(sum(fitting.counts));
	let need = $state<number | null>(null);
	let short = $state('');
	let busy = $state(false);
	function pick(n: number) {
		const found = pickPlatinum(n, best, worth);
		chosen = found ?? best;
		short = found ? '' : `That is everything worth selling, ${(n - ready.platinum).toLocaleString('en')} p short.`;
	}
	function clear() {
		chosen = {};
		short = '';
	}
	async function markAll() {
		problem = '';
		busy = true;
		try {
			await send('sell-all', { sales: Object.entries(fitting.counts).map(([item, quantity]) => ({ item, quantity, price: worth[item] })) });
			clear();
			need = null;
			view = 'open';
		} catch (e) {
			problem = (e as Problem).message;
		}
		await invalidateAll();
		busy = false;
	}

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
		return data.all.map((x) => ({ id: x.id, name: x.name, note: have.get(x.id) ? `${have.get(x.id)} spare` : undefined })).sort((a, b) => Number(!!b.note) - Number(!!a.note));
	});
	let wanted = $state('');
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
		wanted = '';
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


{#snippet card(r: Row)}
	{const n = $derived(fitting.counts[r.id] ?? 0)}
	{#if r.platinum}
		<PartCard name={r.name} image={r.image} about="{spareText(r)} · {ago(r.price!.at)}" {n} max={n + roomFor(r.id, fitting.left, data.contents)} sum="{(n * r.platinum).toLocaleString('en')} p" onchange={(to) => { chosen[r.id] = to; short = ''; }}>
			{#snippet value()}{r.platinum} p{/snippet}
			<a class="button icon quiet" href="?item={r.id}" data-sveltekit-noscroll aria-label="Sellers and price of {r.name}" title="Sellers and price"><Icon name="sliders" /></a>
		</PartCard>
	{:else}
		<li class="card other"><Picture file={r.image} size={56} /><span class="grow"><strong>{r.name}</strong><span class="small">{spareText(r)} · {r.price ? `no sellers, ${ago(r.price.at)}` : waiting ? 'loading' : 'no price'}</span></span><a class="button" href="?item={r.id}" data-sveltekit-noscroll aria-label="Set a price for {r.name}">Set a price</a></li>
	{/if}
{/snippet}

<div class="head"><TradesTitle current="sell" /><div class="segments">{#each VIEWS as [id, name] (id)}<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>{name}{id === 'open' && data.sales.length ? ` (${data.sales.length})` : ''}</button>{/each}</div><button type="button" class="primary" onclick={start}><Icon name="plus" />Sell something</button></div>
<div aria-live="polite">
	{#if problem && !name}<p class="notice error gap">{problem}</p>{/if}
	{#if sold}<p class="notice gap undo">Sold and logged. What you had entered is taken out of your parts. <button type="button" onclick={() => { const id = sold; sold = null; void act('undo', { id }); }}><Icon name="undo" />Undo</button></p>{/if}
</div>

<div>
		{#if view === 'advice'}
			{#if rows.length}
				<PickHero art={[...new Set([...sell, ...rows].flatMap((r) => r.image ?? []))].slice(0, 4)} title="Worth selling" amount={ready.platinum} unit="platinum" bind:need onpick={pick} disabled={!sell.length}
					text={ready.n ? `${things(ready.n)}, at the lowest online prices` : `Nothing sells for your limit of ${data.threshold} p or more.`} />
				<div class="tools"><div class="segments" role="group" aria-label="Order">{#each SORTS as [id, name] (id)}<button type="button" aria-pressed={sort === id} onclick={() => (sort = id)}>{name}</button>{/each}</div></div>
			{:else}<p class="card empty">You have nothing to spare. Copies for primes you haven't crafted yet are kept. <a href={listUrl()}>Open inventory</a></p>{/if}
			{#if waiting}<p class="small gap" role="status">Loading {waiting} {waiting === 1 ? 'price' : 'prices'}, two per second.</p>{/if}
			{#if rows.length}<p class="small gap">Tap a card once for every copy you want to sell.</p>{/if}
			{#if sell.length}<ul class="part-cards" aria-label="Sell for platinum">{#each sell as r (r.id)}{@render card(r)}{/each}</ul>{/if}
			{#if unknown.length}<section><h2>No price</h2><p class="small">Nobody online sells these, or the price is still loading. Check before you trade them for ducats.</p><ul class="part-cards">{#each unknown as r (r.id)}{@render card(r)}{/each}</ul></section>{/if}
			{#if low.length}<section><h2>Below your limit of {data.threshold} p</h2><p class="small">Better as <a href={resolve('/ducats')}>ducats</a>, but you can sell them too.</p><ul class="part-cards">{#each low as r (r.id)}{@render card(r)}{/each}</ul></section>{/if}
			{#if picked.n}<Basket total="{picked.platinum.toLocaleString('en')} platinum" about={short || things(picked.n)} action="Mark for sale" {busy} ondo={markAll} onclear={clear} />{/if}
		{:else if view === 'open'}
			{#if data.sales.length}
				<PickHero art={[...new Set(data.sales.flatMap((s) => s.image ?? []))].slice(0, 4)} title="Waiting for buyers" amount={asked} unit="platinum" text="{things(data.sales.reduce((n, s) => n + s.quantity, 0))} for sale. Post them at warframe.market yourself, and tick them off here when they are sold." />
			{/if}
			<ul class="part-cards">
				{#each data.sales as s (s.id)}
					<li class="card sale">
						<div class="top">
							{#if s.image}<Picture file={s.image} size={56} />{:else}<span class="blank"><Icon name="tag" /></span>{/if}
							<span class="grow"><strong>{s.name}</strong><span class="small">{s.quantity} × {s.price} p{#if s.market}, lowest online {s.market.suggested ?? '–'} p, {ago(s.market.at)}{/if}</span></span>
							<strong>{(s.quantity * s.price).toLocaleString('en')} p</strong>
						</div>
						{#if s.better !== null}<button type="button" onclick={() => act('reprice', { id: s.id, price: s.better })} title="Someone sells for less. Change it at warframe.market too.">Change to {s.better} p</button>{/if}
						<div class="does">
							{#if s.slug}<a class="button icon quiet" href={marketUrl(s.slug)} target="_blank" rel="noreferrer" aria-label="Open {s.name} at warframe.market" title="Open at warframe.market"><Icon name="external" /></a>{/if}
							<Copy text={s.name} what="name" />
							<IconButton type="button" class="quiet" icon="cross" label="Not for sale any more: {s.name}" onclick={() => act('withdraw', { id: s.id })} />
							<span class="grow"></span>
							{#if s.quantity > 1}<input type="number" min="1" max={s.quantity} aria-label="How many of {s.name} were sold" value={amounts[s.id] ?? s.quantity} onchange={(e) => (amounts[s.id] = Number(e.currentTarget.value))} />{/if}
							<button type="button" class="primary" aria-label="Sold: {s.name}" onclick={() => act('sold', { id: s.id, quantity: Math.min(amounts[s.id] ?? s.quantity, s.quantity), date: today() })}><Icon name="check" />Sold</button>
						</div>
					</li>
				{:else}<li class="card empty all">Nothing is marked for sale.</li>{/each}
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
				<div class="field"><span>What do you sell?</span><Picker label="What do you sell?" placeholder="Search, or type any name" {options} bind:value={wanted} onchoose={() => prepare({ item: wanted })} onother={(name) => prepare({ name })} /></div>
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
	section { margin-top: 24px; }
	section .small { margin-bottom: 10px; }
	.other { display: flex; align-items: center; gap: 12px; padding: 12px; }
	.other .small, .other strong { display: block; margin: 0; }
	.sale { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
	.top { display: flex; align-items: flex-start; gap: 12px; }
	.top .small { display: block; }
	.blank { display: grid; flex: none; place-items: center; width: 56px; height: 56px; border-radius: 8px; background: var(--tint); color: var(--accent); }
	.does { display: flex; align-items: center; gap: 6px; margin-top: auto; }
	.does input { width: 64px; }
	.all { grid-column: 1 / -1; }
	.body { display: grid; flex: 1; align-content: start; gap: 16px; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; overscroll-behavior: contain; }
	.field { display: grid; gap: 6px; font-weight: 600; font-size: 14px; }
	.offers { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
	.pair { display: flex; align-items: end; gap: 8px; }
	.pair > label { flex: 1; }
	p.grow { align-self: center; }
</style>
