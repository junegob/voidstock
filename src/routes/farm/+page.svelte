<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Saver } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	let { data } = $props();
	const saver = new Saver();
	const VIEWS = [['goals', 'Goals'], ['relics', 'Relics'], ['resources', 'Resources'], ['mastery', 'Mastery']] as const;
	let view = $state<(typeof VIEWS)[number][0]>('goals');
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
	beforeNavigate(({ willUnload }) => {
		if (willUnload) void saver.flush(true);
		else if (saver.state !== 'saved') void saver.flush().then(() => invalidateAll());
	});
</script>

<svelte:head><title>Farming – Voidstock</title></svelte:head>
<div class="head"><h1>Farming</h1><div class="segments">{#each VIEWS as [id, name] (id)}<button type="button" aria-pressed={view === id} onclick={() => (view = id)}>{name}</button>{/each}</div></div>
<div aria-live="polite">{#if saver.problem}<p class="notice error">{saver.problem} Trying again.</p>{/if}</div>

{#if view === 'mastery'}
	<section class="card stack">
		<div class="between"><h2>{done} of {all} mastered</h2><a href={resolve('/import')}>Open checklist</a></div>
		<ul class="stack">{#each data.mastery as k (k.kind)}<li><div class="between"><span>{k.kind}</span><span class="small">{k.done} of {k.all}</span></div><div class="bar"><i style="width: {Math.round((k.done / k.all) * 100)}%"></i></div></li>{/each}</ul>
	</section>
{:else if !data.goals.length && view !== 'goals'}
	<p class="card empty">Add a goal first. Then you see what it needs here.</p>
{:else if view === 'goals'}
	<div class="stack">
		<div class="find">
			<input type="search" placeholder="Add a warframe, weapon or companion" aria-label="Add a goal" bind:value={search} />
			{#if found.length}<ul class="card rows found">{#each found as i (i.ref)}<li><button type="button" class="line" onclick={() => goal(i.ref, true)}><Icon name="plus" /><span class="grow"><strong>{i.name}</strong></span><span class="small">{i.kind}</span></button></li>{/each}</ul>{/if}
		</div>
		<ul class="card rows list">
			{#each data.goals as g (g.ref)}
				<li class="line"><span class="grow"><strong>{g.name}</strong><span class="small">{g.done ? 'Crafted' : g.parts ? `${g.parts.have} of ${g.parts.need} parts` : 'Not a prime'}{g.mr ? `, mastery rank ${g.mr}` : ''}{g.hours && !g.done ? `, ${g.hours} h to craft` : ''}</span>
					{#if g.parts && !g.done}<span class="bar"><i style="width: {Math.round((g.parts.have / g.parts.need) * 100)}%"></i></span>{/if}</span>
					{#if g.slug}<a class="button icon quiet" href="{resolve('/parts')}?set={g.slug}" aria-label="Parts of {g.name}" title="Parts"><Icon name="layers" /></a>{/if}
					<IconButton type="button" class="quiet" icon="cross" label="Remove the goal {g.name}" onclick={() => goal(g.ref, false)} /></li>
			{:else}<li class="empty">Search for something you want to craft.</li>{/each}
		</ul>
		{#if data.missing.length}
			<section class="card"><h2>Missing prime parts</h2>
				<ul class="rows">{#each data.missing as m (m.id)}<li class="line"><span class="grow"><strong>{m.name}</strong><span class="small">{drops.get(m.id)!.slice(0, 5).map((r) => r.name + (r.vaulted ? ' (vaulted)' : '')).join(', ') || 'No relic known'}</span></span><span class="number">{m.have} of {m.n}</span></li>{/each}</ul>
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
	<ul class="card rows list">
		{#if data.credits}<li class="line"><span class="grow"><strong>Credits</strong></span><span>{data.credits.toLocaleString('en')}</span></li>{/if}
		{#each data.needs as n (n.ref)}
			<li class="line"><span class="grow"><strong>{n.name}</strong><span class="small">{(have[n.ref] ?? 0) >= n.n ? 'Enough' : `${(n.n - (have[n.ref] ?? 0)).toLocaleString('en')} more`} of {n.n.toLocaleString('en')}</span></span>
				<span class="wide"><Stepper value={have[n.ref] ?? 0} max={9_999_999_999} label={n.name} onchange={(v) => { have[n.ref] = v; saver.set('resources', n.ref, v); }} /></span></li>
		{:else}<li class="empty">Your goals need no resources.</li>{/each}
	</ul>
{/if}

<style>
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.list { padding: 6px 12px; }
	.list .line { padding-inline: 4px; }
	.line .bar { display: block; max-width: 260px; height: 6px; margin-top: 5px; }
	.find { position: relative; max-width: 480px; }
	.found { position: absolute; z-index: 2; left: 0; right: 0; top: 46px; padding: 6px; }
	.block { display: block; }
	.wide :global(input) { width: 92px !important; }
	.relic { padding-block: 10px; }
	@media (max-width: 500px) { .relic { flex-wrap: wrap; } .relic .grow { flex-basis: 100%; } }
</style>
