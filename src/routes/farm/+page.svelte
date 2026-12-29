<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import EasyCard from '#lib/components/EasyCard.svelte';
	import EasyDetails from '#lib/components/EasyDetails.svelte';
	import FarmHead from '#lib/components/FarmHead.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Estimate from '#lib/components/Estimate.svelte';
	import HeroFigure from '#lib/components/HeroFigure.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import ResourceCard from '#lib/components/ResourceCard.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import RelicGem from '#lib/components/RelicGem.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { farmAt, farmUrl } from '#lib/pages.ts';
	import { listUrl } from '#lib/lists.ts';
	import { eraOf } from '#lib/relics.ts';
	import { CREDITS, easiest, HIGHEST_RANK, LIMITS, RANKS, RESOURCE_GROUPS, type Suggestion, type Suggestions } from '#lib/mastery.ts';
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
	const FEW = 12;
	let everything = $state(false);
	let picked = $state<keyof Suggestions>('level');
	const filled = $derived(GROUPS.filter(([id]) => data.easy[id].length));
	/** The chosen tab, or the first one with something in it. */
	const group = $derived(filled.find(([id]) => id === picked) ?? filled[0]);
	let detail = $state.raw<{ s: Suggestion; group: keyof Suggestions } | null>(null);

	const art = $derived(easiest(data.easy, 12).flatMap(({ s }) => s.image ?? []).slice(0, 4));
	const amount = (n: number) => n.toLocaleString('en');
	const levels = $derived(RANKS.reduce((n, name) => n + (data.ranks[name] ?? 0), 0));
	const covered = $derived([
		...data.mastery.map((k) => ({ name: k.kind, done: k.done, all: k.all, url: listUrl('mastered') })),
		{ name: 'Star chart points', done: data.chart, all: data.chartAll, url: listUrl('missions') },
		{ name: 'Intrinsics', done: levels, all: RANKS.length * HIGHEST_RANK, url: listUrl('ranks') }
	]);
	let prices = $state<Record<string, Price>>({});
	onMount(() => followPrices([...new Set(data.easy.finish.flatMap((s) => s.missing.map((m) => m.id)))], (p) => (prices = { ...prices, ...p })));

	let last = $state.raw<{ ref: string; name: string; before: { crafted: boolean; mastered: boolean; goal: boolean } } | null>(null);
	async function mark(ref: string, to: { crafted: boolean; mastered: boolean; goal: boolean }) {
		saver.set('progress', ref, to);
		await saver.flush();
		await invalidateAll();
	}
	async function mastered({ ref, name }: Suggestion) {
		const before = { crafted: false, mastered: false, goal: false, ...data.progress[ref] };
		await mark(ref, { ...before, crafted: true, mastered: true });
		last = { ref, name, before };
	}
	async function unmark() {
		if (!last) return;
		const { ref, before } = last;
		last = null;
		await mark(ref, before);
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

{#snippet finder()}
	<div class="find">
		<TextBox type="search" placeholder="Add a warframe, weapon or companion" label="Add a goal" bind:value={search} />
		{#if found.length}<ul class="card rows found">{#each found as i (i.ref)}<li><button type="button" class="line" onclick={() => goal(i.ref, true)}><Icon name="plus" /><span class="grow"><strong>{i.name}</strong></span><span class="small">{i.kind}</span></button></li>{/each}</ul>{/if}
	</div>
{/snippet}

<FarmHead current={view} />
<div aria-live="polite">{#if saver.problem}<p class="notice error">{saver.problem} Trying again.</p>{/if}</div>

<Craft bind:this={craft} onchange={(now) => { Object.assign(have, now.resources); return invalidateAll(); }} />
{#if view === 'mastery'}
	<Estimate items={data.scored} progress={data.progress} ranks={data.ranks} chart={data.chart} {art} easy={data.easy} />
	<div aria-live="polite">{#if last}<div class="notice undo"><span>{last.name} is mastered</span><IconButton type="button" class="quiet" icon="undo" label="Undo: {last.name} is mastered" onclick={unmark} /></div>{/if}</div>
	{#if group}
		{const [id, , hint] = $derived(group)}
		{const list = $derived(data.easy[id])}
		<div class="segments" role="group" aria-label="Easiest points">{#each filled as [g, title] (g)}<button type="button" aria-pressed={g === id} onclick={() => { picked = g; everything = false; }}>{title} <span class="count">{data.easy[g].length}{data.easy[g].length === LIMITS[g] ? '+' : ''}</span></button>{/each}</div>
		<p class="small hint">{hint}</p>
		<ul class="part-cards" aria-label={group[1]}>
			{#each everything ? list : list.slice(0, FEW) as s (s.ref)}
				<EasyCard {s} group={id} goal={!!data.progress[s.ref]?.goal} onopen={() => (detail = { s, group: id })} ongoal={() => goal(s.ref, !data.progress[s.ref]?.goal)} oncrafted={() => crafted(s.ref, s.name)} onmastered={() => mastered(s)} />
			{/each}
		</ul>
		{#if list.length > FEW}<button type="button" class="quiet all" aria-expanded={everything} onclick={() => (everything = !everything)}>{everything ? 'Show fewer' : `Show ${list.length - FEW} more`}</button>{/if}
	{:else}<p class="card empty">Nothing easy found. Enter your parts and relics in the <a href={listUrl()}>inventory</a> first.</p>{/if}
	<section class="covered">
		<h2>{done} of {all} mastered</h2>
		<ul>{#each covered as k (k.name)}<li class="card"><a href={k.url}>{k.name}</a><span class="small">{amount(k.done)} of {amount(k.all)}</span><div class="bar"><i style="width: {k.all ? Math.round((k.done / k.all) * 100) : 0}%"></i></div></li>{/each}</ul>
	</section>
	{#if detail}{const { s, group: from } = $derived(detail)}<EasyDetails {s} group={from} {prices} goal={!!data.progress[s.ref]?.goal} ongoal={() => goal(s.ref, !data.progress[s.ref]?.goal)} oncrafted={() => { detail = null; void crafted(s.ref, s.name); }} onclose={() => (detail = null)} />{/if}
{:else if view === 'relics' && !data.relics.length}
	<Empty icon="relic" title={data.goals.length ? 'No prime parts are missing' : 'No goals yet'} text={data.goals.length ? 'Your goals need nothing from relics.' : 'Add something you want to craft, and see which relics have its parts.'}><a class="button" href={farmUrl('goals')}>{data.goals.length ? 'Your goals' : 'Add a goal'}</a></Empty>
{:else if view === 'goals'}
	<div class="stack">
		{#if data.goals.length}
			{@render finder()}
			<ul class="part-cards">
				{#each data.goals as g (g.ref)}
					<li class="card goal">
						<div class="top">{#if g.image}<Picture file={g.image} size={72} />{:else}<span class="emblem"><Icon name="target" /></span>{/if}
							<span class="grow"><strong>{g.name}</strong><span class="small">{g.done ? 'Crafted' : g.parts ? `${g.parts.have} of ${g.parts.need} parts` : 'Not crafted'}</span>
								{#if g.parts && !g.done}<span class="bar"><i style="width: {Math.round((g.parts.have / g.parts.need) * 100)}%"></i></span>{/if}</span></div>
						<div class="foot"><span class="small grow">{[g.mr && `Mastery rank ${g.mr}`, g.hours && !g.done && `${g.hours} h to craft`].filter(Boolean).join(', ')}</span>
							{#if !g.done}<IconButton type="button" class="quiet" icon="hammer" label="{g.name} is crafted" onclick={() => crafted(g.ref, g.name)} />{/if}
							{#if g.slug}<a class="button icon quiet" href="{resolve('/farm/sets')}?set={g.slug}" aria-label="Parts of {g.name}" title="Parts"><Icon name="layers" /></a>{/if}
							<IconButton type="button" class="quiet" icon="cross" label="Remove the goal {g.name}" onclick={() => goal(g.ref, false)} /></div>
					</li>
				{/each}
			</ul>
		{:else}<Empty icon="target" title="What do you want to craft?" text="Choose something, and see which parts, relics and resources it still needs.">{@render finder()}</Empty>{/if}
		{#if data.missing.length || data.missingGear.length}
			<section><h2 class="kind">Missing parts</h2>
				<ul class="part-cards">
					{#each data.missing as m (m.id)}
						{const from = $derived(drops.get(m.id)!)}
						<li class="card part"><div class="between"><strong>{m.name}</strong><span class="badge">{m.have} of {m.n}</span></div>
							<p class="gems small">{#each from.slice(0, 5) as r (r.name)}<span class={{ gone: r.vaulted }} title={r.vaulted ? 'Vaulted' : r.owned ? `You have ${r.owned}` : 'Can be farmed'}><RelicGem name={r.name} size={15} />{r.name}{r.vaulted ? ' (vaulted)' : ''}</span>{:else}No relic known{/each}{#if from.length > 5}<a href={farmUrl('relics')}>{from.length - 5} more</a>{/if}</p></li>
					{/each}
					{#each data.missingGear as m (m.id)}<li class="card part"><div class="between"><strong>{m.name}</strong><span class="badge">{m.have} of {m.n}</span></div><p class="small">{m.where ?? 'See the wiki'}</p></li>{/each}
				</ul>
			</section>
		{/if}
	</div>
{:else if view === 'relics'}
	<ul class="part-cards">
		{#each data.relics as r (r.name)}
			<li class="card relic" data-era={eraOf(r.name)}>
				<div class="top"><RelicGem name={r.name} size={40} /><span class="grow"><strong>{r.name}</strong>{#if r.vaulted}<span class="badge">vaulted</span>{/if}</span>
					<Stepper value={mine[r.name] ?? r.owned} label={r.name} onchange={(n) => { mine[r.name] = n; saver.set('relics', r.name, n); }} /></div>
				<ul class="gives">{#each r.gives as g (g.id)}<li><span>{g.name}</span>{' '}<strong>{Math.round(g.chance)}%</strong></li>{/each}</ul>
				{#if r.places.length}<p class="small">{r.places.slice(0, 2).map((p) => `${p.where} (${p.chance}%)`).join(' · ')}</p>{/if}
			</li>
		{/each}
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
			<HeroFigure title="Resources for your goals" amount={ready} unit="of {wanted.length} ready" part={ready / wanted.length} text={ready === wanted.length ? 'You have everything.' : ''}>{#if entered.length}<button type="button" class="go" onclick={confirmAll}><Icon name="check" />These numbers are still right</button>{/if}</HeroFigure>
			{#if lacking.length}<section><h2 class="kind">Still needed</h2><ul class="stock">{#each lacking as n (n.ref)}{@render need(n)}{/each}</ul></section>{/if}
			{#if enough.length}<section><h2 class="kind">Enough</h2><ul class="stock">{#each enough as n (n.ref)}{@render need(n)}{/each}</ul></section>{/if}
		{/if}
	</div>
{/if}

<style>
	.undo { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; padding-block: 4px; }
	.count { margin-left: 2px; font-size: 13px; font-weight: 400; opacity: 0.8; }
	.hint { margin: 8px 0 10px; }
	.all { margin-top: 10px; }
	.covered { margin-top: 28px; }
	.covered ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 10px; margin-top: 10px; }
	.covered li { position: relative; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 10px; padding: 12px 14px; }
	.covered li:hover { border-color: var(--accent); }
	.covered a { color: inherit; font-weight: 600; text-decoration: none; }
	.covered a::after { content: ''; position: absolute; inset: 0; }
	.covered .bar { flex-basis: 100%; height: 6px; margin-top: 6px; }
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.find { position: relative; width: 100%; max-width: 480px; text-align: left; }
	.found { position: absolute; z-index: 2; left: 0; right: 0; top: 46px; padding: 6px; }
	.bar-filters { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
	.bar-filters :global(.text-box) { width: auto; flex: 1; min-width: 160px; max-width: 360px; }
	@media (max-width: 800px) { .bar-filters :global(.text-box) { flex-basis: 100%; max-width: none; } }
	.stock { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 10px; }
	.stock > .empty { grid-column: 1 / -1; }
	.kind { margin-bottom: 8px; }
	.stack > :global(.hero) { margin: 0; }
	.go { margin-top: 14px; }
	.goal { display: flex; flex-direction: column; padding: 0; }
	.top { display: flex; flex: 1; align-items: center; gap: 12px; }
	.goal .top { padding: 12px; }
	.goal .small { display: block; }
	.goal .bar { display: block; height: 6px; margin-top: 6px; }
	.foot { display: flex; align-items: center; gap: 2px; padding: 4px 6px 4px 12px; border-top: 1px solid var(--line); }
	.part { display: grid; align-content: start; gap: 8px; padding: 12px; }
	.gems { display: flex; flex-wrap: wrap; gap: 4px 12px; }
	.gems span { display: inline-flex; align-items: center; gap: 5px; }
	.gems span:not(.gone) { color: var(--text); }
	.relic { display: flex; flex-direction: column; gap: 10px; padding: 12px; background: radial-gradient(260px 120px at 0 0, color-mix(in oklab, var(--gem) 18%, transparent), transparent) var(--panel); }
	.relic .top { flex: none; }
	.relic .badge { margin-top: 2px; }
	.gives { display: grid; gap: 3px; font-size: 14px; }
	.gives li { display: flex; justify-content: space-between; gap: 10px; }
</style>
