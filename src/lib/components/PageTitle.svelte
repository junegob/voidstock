<script lang="ts">
	// "Trades > Sell", for every page inside a section of the menu. On phones the menu is closed, so it is a field to change the page.
	import { goto } from '$app/navigation';
	import Icon from './Icon.svelte';
	interface Entry { name: string; url: string }
	let { section, name, label, groups }: { section: string; name: string; /** Names the field on phones. */ label: string; groups: { name: string; pages: Entry[] }[] } = $props();
	const pages = $derived(groups.flatMap((g) => g.pages));
</script>

{#snippet options(list: Entry[])}{#each list as p (p.url)}<option value={p.url}>{p.name}</option>{/each}{/snippet}

<h1><span class="section">{section}</span> <span class="arrow"><Icon name="chevron" /></span> <span>{name}</span></h1>
<select aria-label={label} value={pages.find((p) => p.name === name)?.url} onchange={(e) => goto(e.currentTarget.value)}>
	{#if groups.length > 1}{#each groups as g (g.name)}<optgroup label={g.name}>{@render options(g.pages)}</optgroup>{/each}{:else}{@render options(pages)}{/if}
</select>

<style>
	h1 { display: flex; align-items: center; gap: 8px; margin-right: auto; }
	.section { color: var(--muted); font-weight: 500; }
	.arrow { display: grid; color: var(--accent); rotate: -90deg; }
	.arrow :global(svg) { width: 18px; height: 18px; }
	select { display: none; }
	@media (max-width: 800px) {
		h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		select { display: block; flex: 1; width: auto; min-width: 130px; }
	}
</style>
