<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import PageTitle from '#lib/components/PageTitle.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import RelicGem from '#lib/components/RelicGem.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { display, sizeOf } from '#lib/riven.ts';
	import { GROUPS, type Group } from '#lib/sharing.ts';
	let { data } = $props();
	const tabs = $derived(GROUPS.filter((g) => data.person.shown.includes(g.id)));
	let chosen = $state<Group | null>(null);
	const tab = $derived(tabs.find((t) => t.id === chosen)?.id ?? tabs[0]?.id);
	let search = $state('');
	const fits = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());
	const p = $derived(data.profile);
	const searchable = $derived(tab === 'inventory' || tab === 'relics' || tab === 'sales');
	/** The same relic can hold several parts, and the same part can be in several relics. */
	const byPart = (list: { relic: string; part: string }[]) => [...new Set(list.map((x) => x.part))].map((part) => ({ part, relics: list.filter((x) => x.part === part).map((x) => x.relic) }));
	const byPlace = (list: { name: string; planet: string; steel: boolean }[]) => [...new Set(list.map((m) => m.planet + (m.steel ? ', Steel Path' : '')))].map((place) => ({ part: place, relics: list.filter((m) => m.planet + (m.steel ? ', Steel Path' : '') === place).map((m) => m.name) }));
	const ideas = $derived(data.match ? ([
		['gem', 'They have relics for parts you need', byPart(data.match.forMe)], ['relic', 'You have relics for parts they need', byPart(data.match.forThem)],
		['star', 'You both want', data.match.goals.map((g) => ({ part: g, relics: [] }))], ['layers', 'Relics you both have', data.match.relics.map((r) => ({ part: r, relics: [] }))],
		['planet', 'Missions you both miss', byPlace(data.match.missions)]
	] as [IconName, string, { part: string; relics: string[] }[]][]).filter(([, , list]) => list.length) : []);
	const FEW = 6;
	const few = (list: string[], most = 4) => list.slice(0, most).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');
</script>

<svelte:head><title>{data.person.name} – Voidstock</title><meta name="robots" content="noindex, nofollow" /></svelte:head>

{#snippet cards(list: { name: string; image: string | null; n: number | null; about?: string }[])}
	<ul class="things">{#each list as x, i (i)}<li class="card"><Picture file={x.image} size={44} /><span class="grow"><strong>{x.name}</strong>{#if x.about}<span class="small">{x.about}</span>{/if}</span>{#if x.n !== null}<b>{x.n}</b>{/if}</li>{/each}</ul>
{/snippet}
{#snippet nothing(text = 'Nothing entered yet.')}<p class="empty card">{text}</p>{/snippet}

<div class="head">
	<PageTitle section="People" name={data.person.name} />
</div>

{#if data.mine}
	<p class="notice own"><Icon name={data.person.public ? 'people' : 'key'} /><span class="grow">{data.person.public ? 'This is what others see.' : 'Your profile is private. Only you can see this preview.'}</span><a class="button" href="{resolve('/account')}#profile">Change</a></p>
{:else if !data.signedIn}
	<p class="notice own"><Icon name="people" /><span class="grow">Log in to see what you could do together.</span><a class="button" href="{resolve('/account')}?to={encodeURIComponent(page.url.pathname)}">Log in</a></p>
{:else}
	<section class="card match" aria-label="Together">
		<div class="title"><span class="emblem"><Icon name="people" /></span><h2>Together</h2></div>
		{#if ideas.length}
			<div class="ideas">
				{#each ideas as [icon, title, list] (title)}
					<div><h3><Icon name={icon} />{title}</h3>{#if list.some((x) => x.relics.length)}<ul>{#each list.slice(0, FEW) as x (x.part)}<li><strong>{x.part}</strong><span class="small">{few(x.relics)}</span></li>{/each}{#if list.length > FEW}<li class="small">and {list.length - FEW} more</li>{/if}</ul>{:else}<p>{few(list.map((x) => x.part), 12)}</p>{/if}</div>
				{/each}
			</div>
		{:else}<p class="small">Nothing in common yet.</p>{/if}
	</section>
{/if}

{#if tabs.length}
	<div class="tools">
		<div class="segments" role="group" aria-label="Show">{#each tabs as t (t.id)}<button type="button" aria-pressed={tab === t.id} onclick={() => (chosen = t.id)}>{t.name}</button>{/each}</div>
		{#if searchable}<div class="search"><TextBox type="search" label="Search" placeholder="Search" bind:value={search} /></div>{/if}
	</div>
	{#if tab === 'inventory'}
		{const lists = $derived((p.inventory ?? []).map((l) => ({ ...l, things: l.things.filter((x) => fits(x.name)) })).filter((l) => l.things.length))}
		{#each lists as l (l.title)}<section><h2>{l.title}</h2>{@render cards(l.things)}</section>{:else}{@render nothing(search ? 'Nothing found.' : undefined)}{/each}
	{:else if tab === 'relics'}
		{const list = $derived((p.relics ?? []).filter((r) => fits(r.name)))}
		{#if list.length}<ul class="things small-ones">{#each list as r (r.name)}<li class="card"><RelicGem name={r.name} size={26} /><span class="grow"><strong>{r.name}</strong>{#if r.vaulted}<span class="small">Vaulted</span>{/if}</span><b>{r.n}</b></li>{/each}</ul>{:else}{@render nothing(search ? 'Nothing found.' : undefined)}{/if}
	{:else if tab === 'rivens'}
		{#if p.rivens?.length}
			<ul class="things">{#each p.rivens as r (r.id)}<li class="card riven"><div class="line"><Picture file={r.image} size={44} /><span class="grow"><strong>{r.weapon}</strong><span class="small">Rank {r.rank}, {r.rolls} {r.rolls === 1 ? 'roll' : 'rolls'}</span></span></div><ul>{#each r.stats as s (s.slug)}<li><span class={['grow', { curse: s.curse }]}>{s.name}</span><b>{display(s.slug, sizeOf(s.slug, s.value), s.curse)}</b></li>{/each}</ul></li>{/each}</ul>
		{:else}{@render nothing()}{/if}
	{:else if tab === 'progress' && p.progress}
		<section class="card rank"><span class="emblem"><Icon name="laurel" /></span><span class="grow"><span class="small">Estimated</span><strong>{p.progress.rank}</strong></span></section>
		<section><h2>Mastered</h2><div class="folds">{#each p.progress.mastered as m (m.title)}<details class="card"><summary><strong>{m.title}</strong><span class="small">{m.done.length} of {m.all}</span><span class="bar"><i style="width: {m.all ? (m.done.length / m.all) * 100 : 0}%"></i></span></summary><p>{m.done.join(', ') || 'None yet'}</p></details>{/each}</div></section>
		{#if p.progress.chart.length}<section><h2>Star chart</h2><ul class="things small-ones">{#each p.progress.chart as c (c.planet)}<li class="card"><span class="grow"><strong>{c.planet}</strong><span class="small">{c.done} of {c.all}{c.steel ? `, Steel Path ${c.steel}` : ''}</span></span></li>{/each}</ul></section>{/if}
		{#each p.progress.intrinsics as g (g.title)}<section><h2>{g.title}</h2><ul class="things small-ones">{#each g.ranks as r (r.name)}<li class="card"><span class="grow"><strong>{r.name}</strong></span><b>{r.rank}</b></li>{/each}</ul></section>{/each}
		{#if p.progress.helminth.length}<section><h2>Helminth</h2><p class="card">{p.progress.helminth.join(', ')}</p></section>{/if}
	{:else if tab === 'goals'}
		{#if p.goals?.length}{@render cards(p.goals.map((g) => ({ name: g.name, image: g.image, n: null, about: g.have !== null && g.need ? `${g.have} of ${g.need} parts` : undefined })))}{:else}{@render nothing()}{/if}
	{:else if tab === 'sales'}
		{const list = $derived((p.sales ?? []).filter((s) => fits(s.name)))}
		{#if list.length}<ul class="things">{#each list as s (s.id)}<li class="card"><Picture file={s.image} size={44} /><span class="grow"><strong>{s.name}</strong>{#if s.quantity > 1}<span class="small">{s.quantity} copies</span>{/if}</span><b>{s.price.toLocaleString('en')} p</b></li>{/each}</ul>{:else}{@render nothing(search ? 'Nothing found.' : 'Nothing for sale.')}{/if}
	{/if}
{:else}{@render nothing('Nothing is shown here.')}{/if}

<style>
	.head :global(h1) { overflow-wrap: anywhere; }
	.own { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
	.title { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
	.match { margin-bottom: 20px; }
	.ideas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 18px 24px; }
	h3 { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 14px; }
	h3 :global(svg) { width: 17px; height: 17px; color: var(--accent); }
	.ideas li, .ideas p { padding: 3px 0; font-size: 14px; }
	.ideas strong { display: block; font-weight: 500; }
	.search { width: min(100%, 280px); }
	@media (max-width: 640px) { .search { width: 100%; } }
	section + section { margin-top: 22px; }
	section > h2 { margin-bottom: 10px; }
	.things { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 10px; }
	.small-ones { grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr)); }
	.things > .card { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 14px; content-visibility: auto; contain-intrinsic-size: auto 60px; }
	.things .small { display: block; }
	b { font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.things > .riven { display: block; padding: 10px 14px; contain-intrinsic-size: auto 170px; }
	.riven .line { padding: 0; }
	.riven ul { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
	.riven li { display: flex; gap: 10px; padding: 2px 0; font-size: 14px; }
	.curse { color: var(--bad); }
	.rank { display: flex; align-items: center; gap: 14px; padding: 14px 18px; }
	.rank strong { font-size: 20px; }
	.folds { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 10px; align-items: start; }
	details { padding: 0; }
	summary { display: grid; grid-template-columns: 1fr auto; gap: 8px; padding: 12px 14px; cursor: pointer; }
	summary .bar { grid-column: 1 / -1; }
	details p { padding: 0 14px 14px; color: var(--muted); font-size: 14px; }
</style>
