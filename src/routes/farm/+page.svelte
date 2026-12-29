<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import { CREDITS } from '#lib/mastery.ts';
	import type { MissingNeed, MissingPart, Suggestion } from '#lib/mastery.ts';
	import type { Price } from '#lib/types.ts';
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
		['finish', 'Within reach', 'What is missing, and where it comes from.'],
		['buy', 'Simple blueprints', 'Sold for credits, most in the market, some in a clan dojo. They need common resources only.'],
		['frames', 'Warframes', 'The quickest first, with where the parts come from.'],
		['more', 'Other weapons and companions', 'The quickest first.']
	] as const;
	const FEW = 5;
	const open = $state<Record<string, boolean>>({});
	let prices = $state<Record<string, Price>>({});
	const anyEasy = $derived(GROUPS.some(([id]) => data.easy[id].length));
	onMount(() => followPrices([...new Set(data.easy.finish.flatMap((s) => s.missing.map((m) => m.id)))], (p) => (prices = { ...prices, ...p })));

	const amount = (n: number) => n.toLocaleString('en');
	const needText = (n: MissingNeed) => `${n.name} ${amount(n.n)}`;
	/** The few rare things decide where to go. Bulk resources come along on the way. */
	const trips = (s: Suggestion) => s.needs.filter((n) => n.where && n.n <= 30).slice(0, 2);
	function source(m: MissingPart) {
		const price = prices[m.id]?.suggested;
		const from = m.mine.length ? `in your ${m.mine.map((r) => `${r.name} (${r.owned})`).join(', ')}` : m.farm ? `${m.farm.relic}, from ${m.farm.where}` : 'only in vaulted relics';
		return from + (price ? `, or ${price * m.n}\u00a0p` : '');
	}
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
	{#each GROUPS as [id, title, hint] (id)}
		{const list = $derived(data.easy[id])}
		{#if list.length}
			<section class="card">
				<h2>{title}</h2><p class="small">{hint}</p>
				<ul class="rows">
					{#each open[id] ? list : list.slice(0, FEW) as s (s.ref)}
						<li class="line easy">
							{#if s.slug}<Picture file={s.image} size={32} />{/if}
							<span class="grow"><strong>{s.name}</strong>
								{#if id === 'finish'}{#each s.missing as m (m.id)}<span class="small block">{m.name}{m.n > 1 ? ` ×${m.n}` : ''}: {source(m)}</span>{/each}
								{:else if id === 'craft'}{#if s.knowsNeeds}<span class="small block">{s.needs.length ? `Also needs ${s.needs.map(needText).join(', ')}` : 'You have the resources too'}</span>{/if}
								{:else if id === 'buy'}<span class="small block">{amount(s.blueprint)} credits{s.needs.length ? `, ${s.needs.map(needText).join(', ')}` : '. You have the resources'}</span>
									{#each trips(s) as n (n.name)}<span class="small block">{n.name}: {n.where}</span>{/each}
								{:else if id !== 'level'}{#each s.from as f (f.what + f.where)}<span class="small block">{f.what}: {f.where}{f.chance && f.chance < 100 ? `, ${f.chance < 1 ? 'under 1' : Math.round(f.chance)}%` : ''}</span>{:else}<span class="small block">See the wiki for where to get it</span>{/each}
									{#if s.knowsNeeds}<span class="small block">{s.needs.length ? `Needs ${s.needs.map(needText).join(', ')}` : 'You have the resources'}</span>{/if}{/if}
								{#if s.tooHigh}<span class="small block">Needs mastery rank {s.tooHigh}</span>{/if}
							</span>
							<span class="number"><strong>+{amount(s.points)}</strong></span>
							{#if id === 'level'}<IconButton type="button" class="quiet" icon="star" label="{s.name} is mastered" onclick={() => mastered(s.ref)} />
							{:else}
								{#if id === 'craft'}<IconButton type="button" class="quiet" icon="hammer" label="{s.name} is crafted" onclick={() => crafted(s.ref, s.name)} />{/if}
								{#if id !== 'craft' && id !== 'finish'}<a class="button icon quiet" href="https://wiki.warframe.com/w/{encodeURIComponent(s.name.replaceAll(' ', '_'))}" target="_blank" rel="noreferrer" aria-label="{s.name} in the Warframe Wiki" title="Warframe Wiki"><Icon name="external" /></a>{/if}
								{#if !data.progress[s.ref]?.goal}<IconButton type="button" class="quiet" icon="target" label="Make {s.name} a goal" onclick={() => goal(s.ref, true)} />{/if}
							{/if}
						</li>
					{/each}
				</ul>
				{#if list.length > FEW}<button type="button" class="quiet" aria-expanded={!!open[id]} onclick={() => (open[id] = !open[id])}>{open[id] ? 'Show fewer' : `Show ${list.length - FEW} more`}</button>{/if}
			</section>
		{/if}
	{/each}
	{#if !anyEasy}<p class="card empty">Nothing easy found. Enter your parts and relics in the checklist first.</p>{/if}
	<section class="card stack">
		<div class="between"><h2>{done} of {all} mastered</h2><a href={resolve('/import')}>Open checklist</a></div>
		<ul class="stack">{#each data.mastery as k (k.kind)}<li><div class="between"><span>{k.kind}</span><span class="small">{k.done} of {k.all}</span></div><div class="bar"><i style="width: {Math.round((k.done / k.all) * 100)}%"></i></div></li>{/each}</ul>
	</section>
	</div>
{:else if !data.goals.length && view === 'relics'}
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
					{#if !g.done}<IconButton type="button" class="quiet" icon="hammer" label="{g.name} is crafted" onclick={() => crafted(g.ref, g.name)} />{/if}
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
	<div class="stack">
	<div class="bar-filters">
		<div class="segments" role="group" aria-label="Filter"><button type="button" aria-pressed={!everything} onclick={() => (everything = false)}>For my goals</button><button type="button" aria-pressed={everything} onclick={() => (everything = true)}>Everything</button></div>
		{#if !everything && entered.length}<IconButton type="button" icon="check" label="These numbers are still right" onclick={confirmAll} />{/if}
		{#if everything}<input type="search" placeholder="Search" aria-label="Search" bind:value={find} />{/if}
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
	.bar-filters input { width: auto; flex: 1; min-width: 160px; max-width: 360px; }
	.block { display: block; }
	.easy { padding-block: 8px; }
	@media (max-width: 500px) { .easy { gap: 6px; } }
	.wide :global(input) { width: 92px !important; }
	.relic { padding-block: 10px; }
	@media (max-width: 500px) { .relic { flex-wrap: wrap; } .relic .grow { flex-basis: 100%; } }
</style>
