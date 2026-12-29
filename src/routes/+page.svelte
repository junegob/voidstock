<script lang="ts">
	import { listUrl } from '#lib/lists.ts';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Hero from '#lib/components/Hero.svelte';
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

{#snippet progress(name: string, { n, of }: { n: number; of: number })}
	<p class="progress"><span>{name}</span><span>{n} of {of}</span></p>
	<div class="bar"><i style="width: {of ? Math.round((n / of) * 1000) / 10 : 0}%"></i></div>
{/snippet}

{#if !data.mine}
	<div class="start">
		<Hero art={data.art}><h1>Know what your prime parts are worth</h1><p>Your collection, prices, rivens and farming goals for Warframe, in one place.</p></Hero>
		<ul class="why">
			<li class="card rise"><span class="emblem"><Icon name="list" /></span><span><strong>Enter your collection in minutes</strong>One tap per part, on phone or computer</span></li>
			<li class="card rise"><span class="emblem"><Icon name="tag" /></span><span><strong>Sell or trade for ducats</strong>Suggestions from current warframe.market prices. Parts you still need are kept</span></li>
			<li class="card rise"><span class="emblem"><Icon name="riven" /></span><span><strong>Rate your rivens</strong>How good each roll is, and whether to keep it</span></li>
			<li class="card rise"><span class="emblem"><Icon name="target" /></span><span><strong>Farm what is missing</strong>Which relics to open, and what you need for crafting</span></li>
		</ul>
		{#if data.logins.length}
			<div class="logins">{#each data.logins as l (l.id)}<LoginButton provider={l.id} name={l.name} />{/each}</div>
			<p class="hint">Voidstock never touches the game or your Warframe login, and doesn't get your email address. <a href="/privacy.html#voidstock" data-sveltekit-reload>What is stored</a></p>
		{:else}<p class="notice">Logging in is not available yet.</p>{/if}
	</div>
{:else}
	{const m = $derived(data.mine)}
	<h1>Overview</h1>
	<Hero art={data.art}>
		{#if m.imported || m.parts}
			<p class="worth"><span>Worth selling</span><strong>{m.platinum.toLocaleString('en')} <small>platinum</small></strong></p>
			{@render progress('Primes crafted', m.crafted)}
			{@render progress('Items mastered', m.mastered)}
		{:else}
			<h2>Start with what you own</h2>
			<p>One tap per part, and you can stop at any time.</p>
		{/if}
		{#if !m.imported}<a class="button go" href={listUrl()}>Open inventory</a>{/if}
	</Hero>
	<ul class="tiles">
		<li class="card rise"><span class="emblem"><Icon name="coin" /></span><p><span><a href={resolve('/ducats')}>To trade for ducats</a></span><strong>{m.ducats.toLocaleString('en')}</strong></p></li>
		<li class="card rise"><span class="emblem"><Icon name="tag" /></span><p><span><a href={resolve('/sell')}>For sale</a></span><strong>{m.open}</strong></p></li>
		<li class="card rise"><span class="emblem"><Icon name="layers" /></span><p><span><a href={resolve('/farm/sets')}>Complete sets</a></span><strong>{m.complete}</strong></p></li>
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
			<div class="between"><h2>Worth selling</h2><a class="small" href={resolve('/sell')}>Sell</a></div>
			<ul class="rows">
				{#each m.best as r (r.id)}
					<li><a class="line" href="{resolve('/sell')}?item={r.id}"><Picture file={r.image} size={44} /><span class="grow"><strong>{r.name}</strong><span class="small">{r.free} spare</span></span><span class="number"><strong>{r.price!.suggested} p</strong><span class="small">{ago(r.price!.at)}</span></span></a></li>
				{:else}<li class="empty">{m.unknown ? `No price yet for ${m.unknown} spare ${m.unknown === 1 ? 'part' : 'parts'}.` : `Nothing worth ${m.threshold} p or more right now.`}</li>{/each}
			</ul>
		</section>
		<section class="card">
			<div class="between"><h2>Farming goals</h2><a class="small" href="{resolve('/farm')}?view=goals">{m.moreGoals ? `${m.moreGoals} more` : 'Farming'}</a></div>
			<ul class="rows">
				{#each m.goals as g (g.ref)}
					<li><a class="line" href={g.slug ? `${resolve('/farm/sets')}?set=${g.slug}` : `${resolve('/farm')}?view=goals`}>{#if g.image}<Picture file={g.image} size={44} />{:else}<span class="emblem"><Icon name="target" /></span>{/if}<span class="grow"><strong>{g.name}</strong>
						{#if g.parts}<span class="bar meter"><i style="width: {Math.round((g.parts.have / g.parts.need) * 100)}%"></i></span>{/if}</span><span class="small">{g.parts ? `${g.parts.have} of ${g.parts.need} parts` : 'Not crafted'}</span></a></li>
				{:else}<li class="empty">Choose something you want to craft, and see what it still needs. <a href="{resolve('/farm')}?view=goals">Add a goal</a></li>{/each}
			</ul>
		</section>
		{#if m.easy.length}
			<section class="card">
				<div class="between"><h2>Easy mastery</h2><a class="small" href="{resolve('/farm')}?view=mastery">All</a></div>
				<ul class="rows">
					{#each m.easy as e (e.ref)}
						<li><a class="line" href="{resolve('/farm')}?view=mastery">{#if e.image}<Picture file={e.image} size={44} />{:else}<span class="emblem"><Icon name="star" /></span>{/if}<span class="grow"><strong>{e.name}</strong><span class="small">{e.text}</span></span><span class="number"><strong>+{e.points.toLocaleString('en')}</strong></span></a></li>
					{/each}
				</ul>
			</section>
		{/if}
		{#if m.ready.length}
			<section class="card">
				<div class="between"><h2>Ready to craft</h2><a class="small" href={resolve('/farm/sets')}>Prime sets</a></div>
				<ul class="rows">{#each m.ready as p (p.slug)}<li><a class="line" href="{resolve('/farm/sets')}?set={p.slug}"><Picture file={p.image} size={44} /><span class="grow"><strong>{p.name}</strong></span></a></li>{/each}</ul>
			</section>
		{/if}
	</div>
{/if}

<style>
	h1 { margin-bottom: 16px; }
	h2 { margin-bottom: 8px; }
	.between { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
	.bar.meter { display: block; height: 6px; max-width: 200px; margin-top: 6px; background: var(--raised); }
	.bar.meter > i { background: var(--accent); }
	.start { max-width: 980px; }
	.start h1 { font-size: 30px; margin-bottom: 10px; }
	.why { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 12px; }
	.why li { display: flex; align-items: flex-start; gap: 14px; color: var(--muted); }
	.worth span { font-size: 14px; opacity: 0.85; }
	.worth strong { display: block; margin-bottom: 14px; font-size: 40px; font-weight: 700; line-height: 1.1; }
	.worth small { font-size: 18px; font-weight: 600; opacity: 0.85; }
	.progress { display: flex; justify-content: space-between; margin: 10px 0 4px; font-size: 14px; }
	.bar { background: rgb(255 255 255 / 16%); }
	.bar > i { background: #d9c4ff; }
	.go { margin-top: 16px; background: #fff; color: #3b2374; }
	.start strong { display: block; color: var(--text); }
	.logins { display: flex; flex-wrap: wrap; gap: 10px; margin: 28px 0 12px; }
	.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px; }
	.tiles li { position: relative; display: flex; align-items: center; gap: 14px; }
	.tiles li:hover { border-color: var(--accent); }
	.tiles a { color: inherit; text-decoration: none; }
	/* The whole card is the link. */
	.tiles a::after { content: ''; position: absolute; inset: 0; }
	.tiles p span { color: var(--muted); font-size: 14px; }
	.tiles strong { display: block; font-size: 24px; font-weight: 650; }
	/* Cards of different heights, without holes between them. */
	.columns { columns: 2 330px; column-gap: 16px; }
	.columns > section { break-inside: avoid; margin-bottom: 16px; }
	@media (max-width: 640px) {
		.start h1 { font-size: 26px; }
		.tiles { gap: 8px; }
		.tiles li { padding-block: 10px; }
		.tiles p { display: flex; flex: 1; align-items: center; justify-content: space-between; }
	}
	.columns .line { padding-inline: 6px; }
</style>
