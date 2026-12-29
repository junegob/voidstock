<script lang="ts">
	import { listUrl } from '#lib/lists.ts';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import Picture from '#lib/components/Picture.svelte';
	let { data } = $props();
	let problem = $state('');
	onMount(() => {
		if (!data.mine) return;
		let before = -1;
		return followPrices([...data.mine.ids], (_, waiting) => {
			if (before > 0 && waiting < before) void invalidateAll();
			before = waiting;
		});
	});
	async function reprice(id: string, price: number) {
		problem = '';
		await send('reprice', { id, price }).catch((e) => (problem = e.message));
		await invalidateAll();
	}
</script>

<svelte:head>
	<title>Voidstock</title>
	<meta name="description" content="Keep track of your Warframe prime parts, sales, ducats, rivens and farming goals." />
</svelte:head>

{#if !data.mine}
	<div class="start">
		<h1>Know what your prime parts are worth</h1>
		<ul class="stack">
			<li><Icon name="list" /><span><strong>Enter your collection in minutes</strong>One tap per part, on phone or computer</span></li>
			<li><Icon name="tag" /><span><strong>Sell or trade for ducats</strong>Suggestions from current warframe.market prices. Parts you still need are kept</span></li>
			<li><Icon name="wave" /><span><strong>Rate your rivens</strong>How good each roll is, and whether to keep it</span></li>
			<li><Icon name="target" /><span><strong>Farm what is missing</strong>Which relics to open, and what you need for crafting</span></li>
		</ul>
		{#if data.logins.length}
			<div class="logins">{#each data.logins as l (l.id)}<LoginButton provider={l.id} name={l.name} />{/each}</div>
			<p class="hint">Voidstock never touches the game or your Warframe login, and doesn't get your email address. <a href="/privacy.html#voidstock" data-sveltekit-reload>What is stored</a></p>
		{:else}<p class="notice">Logging in is not available yet.</p>{/if}
	</div>
{:else}
	{const m = $derived(data.mine)}
	<h1>Overview</h1>
	{#if !m.imported}
		<div class="card first"><p><strong>Start with what you own.</strong> One tap per part, and you can stop at any time.</p><a class="button primary" href={listUrl()}>Open checklist</a></div>
	{/if}
	<ul class="tiles">
		<li class="card"><span>To sell</span><strong>{m.platinum.toLocaleString('en')} p</strong></li>
		<li class="card"><span>To trade for ducats</span><strong>{m.ducats.toLocaleString('en')}</strong></li>
		<li class="card"><span>For sale</span><strong>{m.open}</strong></li>
		<li class="card"><span>Complete sets</span><strong>{m.complete}</strong></li>
	</ul>
	<div aria-live="polite">{#if problem}<p class="notice error">{problem}</p>{/if}</div>
	<div class="columns">
		{#if m.beaten.length}
			<section class="card">
				<h2>Someone sells for less</h2>
				<ul class="rows">
					{#each m.beaten as s (s.id)}
						<li class="line"><span class="grow"><strong>{s.name}</strong><span class="small">Yours {s.price} p, lowest {s.better} p, {ago(s.market!.at)}</span></span>
							<IconButton type="button" icon="check" label="Change my price for {s.name} to {s.better} platinum" onclick={() => reprice(s.id, s.better!)} /></li>
					{/each}
				</ul>
				<p class="small">Change the price at warframe.market too.</p>
			</section>
		{/if}
		<section class="card">
			<h2>Worth selling</h2>
			<ul class="rows">
				{#each m.best as r (r.id)}
					<li><a class="line" href="{resolve('/sell')}?item={r.id}"><Picture file={r.image} size={32} /><span class="grow"><strong>{r.name}</strong><span class="small">{r.free} free</span></span><span class="number"><strong>{r.price!.suggested} p</strong><span class="small">{ago(r.price!.at)}</span></span></a></li>
				{:else}<li class="empty">{m.unknown ? `No price yet for ${m.unknown} spare ${m.unknown === 1 ? 'part' : 'parts'}.` : `Nothing worth ${m.threshold} p or more right now.`}</li>{/each}
			</ul>
		</section>
		{#if m.ready.length}
			<section class="card">
				<h2>Ready to craft</h2>
				<ul class="rows">{#each m.ready as p (p.slug)}<li><a class="line" href="{resolve('/parts')}?set={p.slug}"><Picture file={p.image} size={32} /><span class="grow"><strong>{p.name}</strong></span></a></li>{/each}</ul>
			</section>
		{/if}
	</div>
{/if}

<style>
	h1 { margin-bottom: 16px; }
	h2 { margin-bottom: 8px; }
	.start { max-width: 620px; padding-top: 5vh; }
	.start h1 { font-size: 30px; margin-bottom: 26px; }
	.start li { display: flex; align-items: flex-start; gap: 14px; color: var(--muted); }
	.start li > :global(svg) { width: 24px; height: 24px; color: var(--accent); }
	.start strong { display: block; color: var(--text); }
	.logins { display: flex; flex-wrap: wrap; gap: 10px; margin: 28px 0 12px; }
	.first { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
	.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 16px; }
	.tiles span { color: var(--muted); font-size: 14px; }
	.tiles strong { display: block; font-size: 24px; font-weight: 650; }
	.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); gap: 16px; align-items: start; }
	.columns .line { padding-inline: 6px; }
</style>
