<script lang="ts">
	import { resolve } from '$app/paths';
	import Empty from '#lib/components/Empty.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	let { data } = $props();
	let search = $state('');
	const found = $derived(data.people.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase())));
	const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
	const facts = (p: (typeof data.people)[number]) => ([
		[p.forMe, 'gem', `Relics for ${many(p.forMe, 'part')} you need`], [p.forThem, 'relic', `You have relics for ${many(p.forThem, 'part')} they need`],
		[p.goals, 'star', many(p.goals, 'shared goal')], [p.relics, 'layers', `${many(p.relics, 'relic')} you both have`], [p.missions, 'planet', `${many(p.missions, 'mission')} you both miss`]
	] as [number, IconName, string][]).filter(([n]) => n);
</script>

<svelte:head><title>People – Voidstock</title></svelte:head>

<div class="head">
	<h1>People</h1>
	{#if data.people.length > 6}<div class="search"><TextBox type="search" label="Search people" placeholder="Search" bind:value={search} /></div>{/if}
</div>
{#if !data.open}
	<p class="notice mine"><Icon name="key" /><span class="grow">Your profile is private.</span><a class="button" href="{resolve('/account')}#profile">Change</a></p>
{/if}
{#if data.people.length}
	<ul class="people" aria-label="People">
		{#each found as p (p.name)}
			<li class="card rise">
				<div class="who"><span class="emblem"><Icon name="person" /></span><a href={resolve('/people/[name]', { name: p.name })}>{p.name}</a></div>
				<ul class="facts">{#each facts(p) as [, icon, text] (text)}<li><Icon name={icon} />{text}</li>{:else}<li>Nothing in common yet</li>{/each}</ul>
			</li>
		{:else}<li class="empty">Nobody with that name.</li>{/each}
	</ul>
{:else}
	<Empty icon="people" title="Nobody here yet" text="People appear here once they make their profile public." />
{/if}

<style>
	.search { width: min(100%, 300px); }
	.mine { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
	.people { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 12px; }
	.people > .card { position: relative; display: grid; align-content: start; gap: 12px; padding: 16px; }
	.people > .card:hover { border-color: var(--accent); }
	.who { display: flex; align-items: center; gap: 12px; min-width: 0; }
	.who a { min-width: 0; color: inherit; font-size: 16px; font-weight: 650; overflow-wrap: anywhere; text-decoration: none; }
	/* The whole card is the link. */
	.who a::after { content: ''; position: absolute; inset: 0; border-radius: 12px; }
	.facts { display: grid; gap: 6px; }
	.facts li { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 14px; }
	.facts :global(svg) { width: 17px; height: 17px; color: var(--accent); }
</style>
