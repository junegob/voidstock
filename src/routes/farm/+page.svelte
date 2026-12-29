<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ago, followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import EasyItem from '#lib/components/EasyItem.svelte';
	import Estimate from '#lib/components/Estimate.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { CREDITS } from '#lib/mastery.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();
	const saver = new Saver();
	const VIEWS = [['mastery', 'Mastery'], ['goals', 'Goals'], ['relics', 'Relics'], ['resources', 'Resources']] as const;
	let view = $state<(typeof VIEWS)[number][0]>(untrack(() => VIEWS.find(([id]) => id === page.url.searchParams.get('view'))?.[0] ?? 'mastery'));
	let search = $state('');
	const have = $state<Record<string, number>>(untrack(() => ({ ...data.resources })));
	const mine = $state<Record<string, number>>(untrack(() => Object.fromEntries(data.relics.map((r) => [r.name, r.owned]))));
	const found = $derived(search.trim().length > 1 ? data.items.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()) && !data.progress[i.ref]?.goal).slice(0, 8) : []);
	const done = $derived(data.mastery.reduce((n, k) => n + k.done, 0));
	const all = $derived(data.mastery.reduce((n, k) => n + k.all, 0));
	const drops = $derived(new Map(data.missing.map((m) => [m.id, data.relics.filter((r) => r.gives.some((g) => g.id === m.id))])));

	async function goal(ref: string, on: boolean) {
		saver.set('progress', ref, { crafted: false, mastered: false, ...data.progress[ref], goal: on });
		await saver.flush();
		await invalidateAll();
		for (const r of data.relics) mine[r.name] ??= r.owned;
		search = '';
	}
	let craft = $state<Craft>();
	async function crafted(ref: string, name: string) {
		await saver.flush();
		await craft?.ask(ref, name);
	}
	const dates = $state<Record<string, number>>(untrack(() => ({ ...data.dates })));
	const age = (ref: string) => (dates[ref] ? ` · ${ago(dates[ref])}` : have[ref] ? '' : ' · not entered');
	/** Entering the same number again confirms it, so its age starts over. */
	const entered = $derived([CREDITS, ...data.needs.map((n) => n.ref)].filter((ref) => have[ref]));
	const confirmAll = () => entered.forEach((ref) => setHave(ref, have[ref]));
	let everything = $state(untrack(() => !data.goals.length));
	let find = $state('');
	const stock = $derived([{ ref: CREDITS, name: 'Credits' }, ...data.all].filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())));
	const setHave = (ref: string, n: number) => { have[ref] = n; dates[ref] = Date.now(); saver.set('resources', ref, n); };
	const GROUPS = [
		['level', 'Level up', 'You crafted these already.'],
		['craft', 'Craft now', 'You have every part.'],
		['finish', 'Within reach', 'You have some of the parts.'],
		['buy', 'Simple blueprints', 'Sold for credits, made of common resources only.'],
		['frames', 'Warframes', 'The quickest first.'],
		['more', 'Other weapons and companions', 'The quickest first.']
	] as const;
	const FEW = 5;
	const open = $state<Record<string, boolean>>({});
	let prices = $state<Record<string, Price>>({});
	const anyEasy = $derived(GROUPS.some(([id]) => data.easy[id].length));
	onMount(() => followPrices([...new Set(data.easy.finish.flatMap((s) => s.missing.map((m) => m.id)))], (p) => (prices = { ...prices, ...p })));

	const amount = (n: number) => n.toLocaleString('en');
	async function mastered(ref: string) {
		saver.set('progress', ref, { goal: false, ...data.progress[ref], crafted: true, mastered: true });
		await saver.flush();
		await invalidateAll();
	}
	beforeNavigate(({ willUnload }) => {
		if (willUnload) void saver.flush(true);
		else if (saver.state !== 'saved') void saver.flush().then(() => invalidateAll());
	});
</script>

<svelte:head><title>Farming – Voidstock</title></svelte:head>
<div class="head"><h1>Farming</h1><div class="segments">{#each VIEWS as [id, name] (id)}<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>{name}</button>{/each}</div></div>
<div aria-live="polite">{#if saver.problem}<p class="notice error">{saver.problem} Trying again.</p>{/if}</div>

<Craft bind:this={craft} onchange={(now) => { Object.assign(have, now.resources); return invalidateAll(); }} />
{#if view === 'mastery'}
	<div class="stack">
	<Estimate items={data.scored} progress={data.progress} ranks={data.ranks} chart={data.chart} />
	{#each GROUPS as [id, title, hint] (id)}
		{const list = $derived(data.easy[id])}
		{#if list.length}
			<section class="card">
				<h2>{title}</h2><p class="small">{hint}</p>
				<ul class="rows">
					{#each open[id] ? list : list.slice(0, FEW) as s (s.ref)}
						<EasyItem {s} group={id} {prices} goal={!!data.progress[s.ref]?.goal} ongoal={() => goal(s.ref, true)} oncrafted={() => crafted(s.ref, s.name)} onmastered={() => mastered(s.ref)} />
					{/each}
				</ul>
				{#if list.length > FEW}<button type="button" class="quiet" aria-expanded={!!open[id]} onclick={() => (open[id] = !open[id])}>{open[id] ? 'Show fewer' : `Show ${list.length - FEW} more`}</button>{/if}
			</section>
		{/if}
	{/each}
	{#if !anyEasy}<p class="card empty">Nothing easy found. Enter your parts and relics in the checklist first.</p>{/if}
	<section class="card stack">
		<div class="between"><h2>{done} of {all} mastered</h2><a href={listUrl('mastered')}>Open checklist</a></div>
		<ul class="stack">{#each data.mastery as k (k.kind)}<li><div class="between"><span>{k.kind}</span><span class="small">{k.done} of {k.all}</span></div><div class="bar"><i style="width: {Math.round((k.done / k.all) * 100)}%"></i></div></li>{/each}</ul>
	</section>
	</div>
{:else if !data.goals.length && view === 'relics'}
	<p class="card empty">Add a goal first. Then you see what it needs here.</p>
{:else if view === 'goals'}
	<div class="stack">
		<div class="find">
			<TextBox type="search" placeholder="Add a warframe, weapon or companion" label="Add a goal" bind:value={search} />
			{#if found.length}<ul class="card rows found">{#each found as i (i.ref)}<li><button type="button" class="line" onclick={() => goal(i.ref, true)}><Icon name="plus" /><span class="grow"><strong>{i.name}</strong></span><span class="small">{i.kind}</span></button></li>{/each}</ul>{/if}
		</div>
		<ul class="card rows list">
			{#each data.goals as g (g.ref)}
				<li class="line"><span class="grow"><strong>{g.name}</strong><span class="small">{g.done ? 'Crafted' : g.parts ? `${g.parts.have} of ${g.parts.need} parts` : 'Not crafted'}{g.mr ? `, mastery rank ${g.mr}` : ''}{g.hours && !g.done ? `, ${g.hours} h to craft` : ''}</span>
					{#if g.parts && !g.done}<span class="bar"><i style="width: {Math.round((g.parts.have / g.parts.need) * 100)}%"></i></span>{/if}</span>
					{#if !g.done}<IconButton type="button" class="quiet" icon="hammer" label="{g.name} is crafted" onclick={() => crafted(g.ref, g.name)} />{/if}
					{#if g.slug}<a class="button icon quiet" href="{resolve('/parts')}?set={g.slug}" aria-label="Parts of {g.name}" title="Parts"><Icon name="layers" /></a>{/if}
					<IconButton type="button" class="quiet" icon="cross" label="Remove the goal {g.name}" onclick={() => goal(g.ref, false)} /></li>
			{:else}<li class="empty">Search for something you want to craft.</li>{/each}
		</ul>
		{#if data.missing.length || data.missingGear.length}
			<section class="card"><h2>Missing parts</h2>
				<ul class="rows">{#each data.missing as m (m.id)}<li class="line"><span class="grow"><strong>{m.name}</strong><span class="small">{drops.get(m.id)!.slice(0, 5).map((r) => r.name + (r.vaulted ? ' (vaulted)' : '')).join(', ') || 'No relic known'}</span></span><span class="number">{m.have} of {m.n}</span></li>{/each}
					{#each data.missingGear as m (m.id)}<li class="line"><span class="grow"><strong>{m.name}</strong><span class="small">{m.where ?? 'See the wiki'}</span></span><span class="number">{m.have} of {m.n}</span></li>{/each}</ul>
			</section>
		{/if}
	</div>
{:else if view === 'relics'}
	<ul class="card rows list">
		{#each data.relics as r (r.name)}
			<li class="line relic"><span class="grow"><strong>{r.name}{#if r.vaulted} <span class="badge">vaulted</span>{/if}</strong><span class="small">{r.gives.map((g) => `${g.name} ${Math.round(g.chance)}%`).join(', ')}</span>{#if r.places.length}<span class="small block">{r.places.slice(0, 2).map((p) => `${p.where} (${p.chance}%)`).join(' · ')}</span>{/if}</span>
				<Stepper value={mine[r.name] ?? r.owned} label={r.name} onchange={(n) => { mine[r.name] = n; saver.set('relics', r.name, n); }} /></li>
		{:else}<li class="empty">No prime parts are missing for your goals.</li>{/each}
	</ul>
{:else}
	<div class="stack">
	<div class="bar-filters">
		<div class="segments" role="group" aria-label="Filter"><button type="button" aria-pressed={!everything} onclick={() => (everything = false)}>For my goals</button><button type="button" aria-pressed={everything} onclick={() => (everything = true)}>Everything</button></div>
		{#if !everything && entered.length}<IconButton type="button" icon="check" label="These numbers are still right" onclick={confirmAll} />{/if}
		{#if everything}<TextBox type="search" placeholder="Search" label="Search" bind:value={find} />{/if}
	</div>
	<ul class="card rows list">
		{#if everything}
			{#each stock as r (r.ref)}
				<li class="line"><span class="grow"><strong>{r.name}</strong></span><span class="wide"><Stepper value={have[r.ref] ?? 0} max={9_999_999_999} label={r.name} onchange={(v) => setHave(r.ref, v)} /></span></li>
			{:else}<li class="empty">Nothing matches “{find}”.</li>{/each}
		{:else}
		{#if data.credits}<li class="line"><span class="grow"><strong>Credits</strong><span class="small">{(have[CREDITS] ?? 0) >= data.credits ? 'Enough' : `${amount(data.credits - (have[CREDITS] ?? 0))} more`} of {amount(data.credits)}{age(CREDITS)}</span></span>
			<span class="wide"><Stepper value={have[CREDITS] ?? 0} max={9_999_999_999} label="Credits" onchange={(v) => setHave(CREDITS, v)} /></span></li>{/if}
		{#each data.needs as n (n.ref)}
			<li class="line"><span class="grow"><strong>{n.name}</strong><span class="small">{(have[n.ref] ?? 0) >= n.n ? 'Enough' : `${(n.n - (have[n.ref] ?? 0)).toLocaleString('en')} more`} of {n.n.toLocaleString('en')}{age(n.ref)}</span></span>
				<span class="wide"><Stepper value={have[n.ref] ?? 0} max={9_999_999_999} label={n.name} onchange={(v) => setHave(n.ref, v)} /></span></li>
		{:else}<li class="empty">{data.goals.length ? 'Your goals need no resources.' : 'Add a goal to see what it needs.'}</li>{/each}
		{/if}
	</ul>
	</div>
{/if}

<style>
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.list { padding: 6px 12px; }
	.list .line { padding-inline: 4px; }
	.line .bar { display: block; max-width: 260px; height: 6px; margin-top: 5px; }
	.find { position: relative; max-width: 480px; }
	.found { position: absolute; z-index: 2; left: 0; right: 0; top: 46px; padding: 6px; }
	.bar-filters { display: flex; flex-wrap: wrap; gap: 10px; }
	.bar-filters :global(.text-box) { width: auto; flex: 1; min-width: 160px; max-width: 360px; }
	.block { display: block; }
	.wide :global(input) { width: 92px !important; }
	.relic { padding-block: 10px; }
	@media (max-width: 500px) { .relic { flex-wrap: wrap; } .relic .grow { flex-basis: 100%; } }
</style>
