<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { ago } from '#lib/client.svelte.ts';
	import { countdown, GROUPS, type Row } from '#lib/baro.ts';
	import HeroFigure from '#lib/components/HeroFigure.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import RelicGem from '#lib/components/RelicGem.svelte';
	let { data } = $props();

	let now = $state(untrack(() => data.now));
	/** The server does not know where people are, so it writes the time in UTC. */
	let zone = $state<string | undefined>('UTC');
	const here = $derived(!!data.visit && data.visit.start <= now && now < data.visit.end);
	const stock = $derived(here ? data.stock : []);
	onMount(() => {
		zone = undefined;
		now = Date.now();
		let asked = Date.now();
		const timer = setInterval(() => {
			now = Date.now();
			// He just came or left, or his stock is not known yet.
			const old = !data.visit || data.visit.end <= now || (here && !data.stock.length);
			if (old && now - asked > 60_000) { asked = now; void invalidateAll(); }
		}, 1000);
		return () => clearInterval(timer);
	});
	const time = $derived(data.visit && new Date(data.visit.start).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: zone, ...(zone && { timeZoneName: 'short' }) }));
	const number = (n: number) => n.toLocaleString('en');

	const missing = $derived(stock.filter((r) => r.missing));
	const sum = (rows: Row[], what: 'ducats' | 'credits') => rows.reduce((n, r) => n + r[what], 0);
	const other = $derived(stock.filter((r) => r.group === 'Other'));
	let tab = $state<'main' | 'other'>('main');
	const groups = $derived(GROUPS.filter((g) => (g === 'Other') === (tab === 'other')).map((name) => ({ name, rows: stock.filter((r) => r.group === name) })).filter((g) => g.rows.length));
</script>

<svelte:head><title>Baro Ki’Teer – Voidstock</title></svelte:head>

<div class="head"><h1>Baro Ki’Teer</h1>
	{#if stock.length}<div class="segments" role="group" aria-label="Type">
		<button type="button" aria-pressed={tab === 'main'} onclick={() => (tab = 'main')}>Mods and gear</button>
		<button type="button" aria-pressed={tab === 'other'} onclick={() => (tab = 'other')}>Other ({other.length})</button>
	</div>{/if}
</div>

{#if !data.visit || data.visit.end <= now}
	<p class="card empty">His next visit isn't known yet.</p>
{:else if !here}
	<HeroFigure title="Arrives in" amount={countdown(data.visit.start - now)} text="{time}, {data.visit.place}" />
{:else}
	<HeroFigure art={[...new Set(missing.flatMap((r) => r.image ?? []))].slice(0, 4)} title="Leaves in" amount={countdown(data.visit.end - now)} text={data.visit.place}>
		{#if missing.length}<p class="total"><strong>{missing.length} missing</strong><span><Icon name="coin" />{number(sum(missing, 'ducats'))} ducats</span><span><Icon name="credits" />{number(sum(missing, 'credits'))} credits</span></p>{/if}
	</HeroFigure>
	{#if !stock.length}<p class="card empty">His stock will be here in a few minutes.</p>{/if}
{/if}

{#each groups as g (g.name)}
	<section>
		{#if tab === 'main'}<h2>{g.name}</h2>{/if}
		<ul class="part-cards" aria-label={g.name}>
			{#each g.rows as r (r.ref)}
				<li class={['card', { missing: r.missing }]}>
					<div class="top">
						{#if r.group === 'Relics'}<span class="gem"><RelicGem name={r.name} size={44} /></span>{:else}<Picture file={r.image} size={56} />{/if}
						<span class="grow"><strong>{r.name}</strong>{#if r.about}<span class="small">{r.about}</span>{/if}</span>
						{#if r.missing}<span class="badge accent">Missing</span>{:else if r.have}<span class="have"><Icon name="check" />{r.have}</span>{/if}
					</div>
					<div class="cost"><span><Icon name="coin" /><strong>{number(r.ducats)}</strong> ducats</span><span><Icon name="credits" />{number(r.credits)}<span class="unseen"> credits</span></span></div>
				</li>
			{/each}
		</ul>
	</section>
{/each}
{#if stock.length && !groups.length}<p class="card empty">Nothing here this time.</p>{/if}
{#if data.at && now - data.at > 3 * 3_600_000}<p class="small old">Last checked {ago(data.at, now)}.</p>{/if}

<style>
	section { margin-top: 20px; }
	h2 { margin-bottom: 8px; }
	li { display: flex; flex-direction: column; padding: 0; overflow: hidden; }
	.missing { border-color: var(--accent); background: linear-gradient(var(--tint), var(--panel) 90px); }
	.top { display: flex; flex: 1; align-items: center; gap: 12px; padding: 12px; }
	.top .small { display: block; margin-top: 2px; }
	.gem { display: grid; flex: none; place-items: center; width: 56px; height: 56px; }
	.top > .badge, .have { flex: none; align-self: flex-start; }
	.have { display: flex; align-items: center; gap: 4px; max-width: 45%; color: var(--muted); font-size: 13px; }
	.have :global(svg) { width: 16px; }
	.cost { display: flex; justify-content: space-between; gap: 12px; min-height: 40px; padding: 7px 12px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
	.cost > span, .total span { display: flex; align-items: center; gap: 6px; }
	.cost strong { color: var(--text); font-size: 16px; }
	.cost :global(svg) { width: 18px; }
	.unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	.total { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 14px; font-size: 14px; }
	.total :global(svg) { width: 18px; }
	.old { margin-top: 12px; }
</style>
