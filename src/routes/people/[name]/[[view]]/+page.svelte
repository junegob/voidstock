<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Empty from '#lib/components/Empty.svelte';
	import GoalCard from '#lib/components/GoalCard.svelte';
	import HeroFigure from '#lib/components/HeroFigure.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import Lists from '#lib/components/Lists.svelte';
	import PageTitle from '#lib/components/PageTitle.svelte';
	import RivenCard from '#lib/components/RivenCard.svelte';
	import SaleCard from '#lib/components/SaleCard.svelte';
	import { splitKey } from '#lib/items.ts';
	import { isList } from '#lib/lists.ts';
	import { HIGHEST_RANK, RANKS } from '#lib/mastery.ts';
	import { judge, RIVEN_TABS } from '#lib/riven.ts';
	import type { Counts } from '#lib/stock.ts';
	import { viewsOf, viewUrl, type ViewId } from '#lib/views.ts';
	let { data } = $props();
	const name = $derived(data.person.name);
	const views = $derived(viewsOf(data.person.shown));
	const view = $derived(views.find((v) => v.id === page.params.view));
	const url = (id?: ViewId) => viewUrl(name, id);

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

	const amount = (n: number) => n.toLocaleString('en');
	const things = (n: number, one: string, more = `${one}s`) => `${amount(n)} ${n === 1 ? one : more}`;
	const sum = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
	/** One line for every page of the profile. */
	const figures = $derived.by((): Record<ViewId, string> => {
		const { parts, gear, relics, ranks, done, progress, items, missions, extras } = data.lists;
		const kinds = new Map(extras.map((x) => [x.id, x.kind as string]));
		const copies = (kind?: string) => Object.entries(parts).reduce((n, [key, x]) => n + (kinds.get(splitKey(key)?.id ?? key) === kind ? x : 0), 0);
		const feedable = items.filter((i) => i.helminth);
		return {
			primes: things(copies(), 'part'), blueprints: things(sum(gear), 'part'), relics: things(sum(relics), 'relic'), mods: things(copies('Mods'), 'mod'), arcanes: things(copies('Arcanes'), 'arcane'),
			mastered: `${amount(items.filter((i) => progress[i.ref]?.mastered).length)} of ${amount(items.length)}`, missions: `${missions.filter((m) => done[m.id]).length} of ${missions.length}`,
			ranks: `${RANKS.reduce((n, r) => n + (ranks[r] ?? 0), 0)} of ${RANKS.length * HIGHEST_RANK}`, helminth: `${feedable.filter((i) => progress[i.ref]?.helminth).length} of ${feedable.length}`,
			rivens: things(data.rivens.length, 'riven'), goals: things(data.goals.length, 'goal'), sales: things(data.sales.length, 'item')
		};
	});

	const weapons = $derived(new Map(data.weapons.map((w) => [w.slug, w])));
	const nameOf = (slug: string) => data.stats.find((s) => s.slug === slug)?.name ?? slug;
	const rivens = $derived(data.rivens.map((r) => ({ r, w: weapons.get(r.weapon), judged: judge(r, weapons.get(r.weapon), nameOf) })));
	let tab = $state<(typeof RIVEN_TABS)[number][0]>('all');
	const inTab = (t: string) => rivens.filter((x) => t === 'all' || x.judged?.advice.verdict === t);
</script>

<svelte:head><title>{view ? `${view.name}, ` : ''}{name} – Voidstock</title><meta name="robots" content="noindex, nofollow" /></svelte:head>

{#if view && isList(view.id)}
	{#key name}<Lists data={data.lists} step={view.id} look={{ name, url, progress: data.person.shown.includes('progress') }} />{/key}
{:else if view}
	<div class="head">
		<PageTitle section={name} href={url()} name={view.name} />
		{#if view.id === 'rivens' && rivens.length > 1}<div class="segments" role="group" aria-label="Rivens">{#each RIVEN_TABS as [id, label] (id)}<button type="button" aria-pressed={tab === id} onclick={() => (tab = id)}>{label} ({inTab(id).length})</button>{/each}</div>{/if}
	</div>
	{#if view.id === 'rivens'}
		{#if rivens.length}<ul class="riven-cards">{#each inTab(tab) as { r, w, judged } (r.id)}<RivenCard {r} name={w?.name ?? r.weapon} image={w?.image ?? null} {judged} {nameOf} />{:else}<li class="empty">None of these rivens.</li>{/each}</ul>
		{:else}<Empty icon="riven" title="No rivens yet" text="{name} has not entered any." />{/if}
	{:else if view.id === 'goals'}
		{#if data.goals.length}<ul class="part-cards">{#each data.goals as g (g.ref)}<GoalCard {g} />{/each}</ul>
		{:else}<Empty icon="star" title="No goals yet" text="{name} has not chosen any." />{/if}
	{:else if data.sales.length}
		<HeroFigure art={[...new Set(data.sales.flatMap((s) => s.image ?? []))].slice(0, 4)} title="For sale" amount={data.sales.reduce((n, s) => n + s.quantity * s.price, 0)} unit="platinum" text={things(data.sales.reduce((n, s) => n + s.quantity, 0), 'thing')} />
		<ul class="part-cards">{#each data.sales as s (s.id)}<SaleCard {s} />{/each}</ul>
	{:else}<Empty icon="tag" title="Nothing for sale" text="{name} has not marked anything." />{/if}
{:else}
	<div class="head"><PageTitle section="People" name={name} /></div>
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
	{#if views.length}
		<ul class="doors">{#each views as v (v.id)}<li class="card"><span class="emblem"><Icon name={v.icon} /></span><span class="grow"><a href={url(v.id)}>{v.name}</a><span class="small">{figures[v.id]}</span></span></li>{/each}</ul>
	{:else}<p class="empty card">Nothing is shown here.</p>{/if}
{/if}

<style>
	.own { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
	.title { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
	.match { margin-bottom: 16px; }
	.ideas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 18px 24px; }
	h3 { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 14px; }
	h3 :global(svg) { width: 17px; height: 17px; color: var(--accent); }
	.ideas li, .ideas p { padding: 3px 0; font-size: 14px; }
	.ideas strong { display: block; font-weight: 500; }
	.doors { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
	.doors li { position: relative; display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
	.doors li:hover { border-color: var(--accent); }
	.doors a { color: inherit; font-weight: 600; text-decoration: none; }
	.doors a::after { content: ''; position: absolute; inset: 0; }
	.doors .small { display: block; }
</style>
