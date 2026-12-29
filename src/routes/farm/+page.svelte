<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import EasyItem from '#lib/components/EasyItem.svelte';
	import Estimate from '#lib/components/Estimate.svelte';
	import FarmHead from '#lib/components/FarmHead.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import ResourceCard from '#lib/components/ResourceCard.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { farmAt, farmUrl } from '#lib/pages.ts';
	import { listUrl } from '#lib/lists.ts';
	import { CREDITS, RESOURCE_GROUPS } from '#lib/mastery.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();
	const saver = new Saver();
	const view = $derived(farmAt('/farm', page.url.searchParams.get('view'))!);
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
	/** Entering the same number again confirms it, so its age starts over. */
	const entered = $derived([CREDITS, ...data.needs.map((n) => n.ref)].filter((ref) => have[ref]));
	const confirmAll = () => entered.forEach((ref) => setHave(ref, have[ref]));
	const FOR_GOALS = 'For my goals';
	let tab = $state<string>(untrack(() => (data.goals.length ? FOR_GOALS : RESOURCE_GROUPS[0])));
	let find = $state('');
	const stock = $derived([{ ref: CREDITS, name: 'Credits', image: null, where: null, group: RESOURCE_GROUPS[0] as string }, ...data.all]);
	const known = $derived(new Map(stock.map((r) => [r.ref, r])));
	const words = $derived(find.trim().toLowerCase());
	/** Searching goes through all of them, by name or place, whatever tab is open. */
	const shown = $derived(stock.filter((r) => (words ? `${r.name} ${r.where ?? ''}`.toLowerCase().includes(words) : r.group === tab)));
	const wanted = $derived([...(data.credits ? [{ ref: CREDITS, name: 'Credits', n: data.credits, by: [] as string[] }] : []), ...data.needs]);
	// Sorted by the numbers from the server, so that nothing moves away while typing.
	const lacking = $derived(wanted.filter((n) => (data.resources[n.ref] ?? 0) < n.n).sort((a, b) => (data.resources[b.ref] ?? 0) / b.n - (data.resources[a.ref] ?? 0) / a.n));
	const enough = $derived(wanted.filter((n) => !lacking.includes(n)));
	const ready = $derived(wanted.filter((n) => (have[n.ref] ?? 0) >= n.n).length);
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

{#snippet need(n: (typeof wanted)[number])}
	{const r = $derived(known.get(n.ref))}
	<ResourceCard name={n.name} image={r?.image ?? null} where={r?.where ?? null} have={have[n.ref] ?? 0} need={n.n} by={n.by} at={dates[n.ref]} onchange={(v) => setHave(n.ref, v)} />
{/snippet}

<FarmHead current={view} />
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
	{#if !anyEasy}<p class="card empty">Nothing easy found. Enter your parts and relics in the inventory first.</p>{/if}
	<section class="card stack">
		<div class="between"><h2>{done} of {all} mastered</h2><a href={listUrl('mastered')}>Mark more</a></div>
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
					{#if g.slug}<a class="button icon quiet" href="{resolve('/farm/sets')}?set={g.slug}" aria-label="Parts of {g.name}" title="Parts"><Icon name="layers" /></a>{/if}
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
			<div class="segments" role="group" aria-label="Resources">{#each [FOR_GOALS, ...RESOURCE_GROUPS] as t (t)}<button type="button" aria-pressed={!words && tab === t} onclick={() => { tab = t; find = ''; }}>{t}</button>{/each}</div>
			<TextBox type="search" placeholder="Search by name or place" label="Search" bind:value={find} />
		</div>
		<p class="small">Type what you have. 250k and 1.5m work too, and +500 adds what you just found.</p>
		{#if words || tab !== FOR_GOALS}
			<ul class="stock">{#each shown as r (r.ref)}<ResourceCard name={r.name} image={r.image} where={r.where} have={have[r.ref] ?? 0} onchange={(v) => setHave(r.ref, v)} />{:else}<li class="empty">Nothing matches “{find}”.</li>{/each}</ul>
		{:else if !wanted.length}
			<p class="card empty">{data.goals.length ? 'Your goals need no resources.' : 'Add a goal, and you see here what it needs.'} <a href={farmUrl('goals')}>{data.goals.length ? 'Your goals' : 'Add a goal'}</a></p>
		{:else}
			<section class="card ready">
				<div class="between"><h2>{ready === wanted.length ? 'You have everything for your goals' : `${ready} of ${wanted.length} ready`}</h2>{#if entered.length}<button type="button" onclick={confirmAll}><Icon name="check" />These numbers are still right</button>{/if}</div>
				<div class="bar"><i style="width: {Math.round((ready / wanted.length) * 100)}%"></i></div>
			</section>
			{#if lacking.length}<section><h2 class="kind">Still needed</h2><ul class="stock">{#each lacking as n (n.ref)}{@render need(n)}{/each}</ul></section>{/if}
			{#if enough.length}<section><h2 class="kind">Enough</h2><ul class="stock">{#each enough as n (n.ref)}{@render need(n)}{/each}</ul></section>{/if}
		{/if}
	</div>
{/if}

<style>
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.list { padding: 6px 12px; }
	.list .line { padding-inline: 4px; }
	.line .bar { display: block; max-width: 260px; height: 6px; margin-top: 5px; }
	.find { position: relative; max-width: 480px; }
	.found { position: absolute; z-index: 2; left: 0; right: 0; top: 46px; padding: 6px; }
	.bar-filters { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
	.bar-filters :global(.text-box) { width: auto; flex: 1; min-width: 160px; max-width: 360px; }
	@media (max-width: 800px) { .bar-filters :global(.text-box) { flex-basis: 100%; max-width: none; } }
	.block { display: block; }
	.stock { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 10px; }
	.stock > .empty { grid-column: 1 / -1; }
	.kind { margin-bottom: 8px; }
	.ready { display: grid; gap: 10px; }
	.ready .between { flex-wrap: wrap; min-height: 40px; }
	.ready .bar { height: 8px; }
	.relic { padding-block: 10px; }
	@media (max-width: 500px) { .relic { flex-wrap: wrap; } .relic .grow { flex-basis: 100%; } }
</style>
