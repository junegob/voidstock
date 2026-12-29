<script lang="ts">
	// "Trades > Sell", for every page inside a section of the menu. On phones only "Sell" fits.
	import Icon from './Icon.svelte';
	let { section, name }: { section: string; name: string } = $props();
</script>

<h1><span class="section">{section}</span> <span class="arrow"><Icon name="chevron" /></span> <span>{name}</span></h1>

<style>
	h1 { display: flex; align-items: center; gap: 8px; margin-right: auto; }
	.section { color: var(--muted); font-weight: 500; }
	.arrow { display: grid; color: var(--accent); rotate: -90deg; }
	.arrow :global(svg) { width: 18px; height: 18px; }
	@media (max-width: 800px) {
		h1 { font-size: 21px; }
		.section { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		.arrow { display: none; }
	}
</style>
