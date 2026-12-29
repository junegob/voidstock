<script lang="ts">
	// "Trades > Sell", for every page inside a section of the menu. On phones only "Sell" fits.
	import Icon from './Icon.svelte';
	let { section, name, href }: { section: string; name: string; /** Makes the first part a link, which phones show too. */ href?: string } = $props();
</script>

<h1>{#if href}<a class="section" {href}>{section}</a>{:else}<span class="section">{section}</span>{/if} <span class={['arrow', { link: href }]}><Icon name="chevron" /></span> <span>{name}</span></h1>

<style>
	h1 { display: flex; align-items: center; gap: 8px; min-width: 0; margin-right: auto; }
	h1 > span:last-child { min-width: 0; overflow-wrap: anywhere; }
	.section { color: var(--muted); font-weight: 500; }
	a { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-decoration: none; }
	a:hover { color: var(--accent); }
	.arrow { flex: none; display: grid; color: var(--accent); rotate: -90deg; }
	.arrow :global(svg) { width: 18px; height: 18px; }
	@media (max-width: 800px) {
		h1 { font-size: 21px; }
		span.section { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		.arrow:not(.link) { display: none; }
	}
</style>
