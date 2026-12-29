<script lang="ts">
	import type { Snippet } from 'svelte';
	import { FARM, type FarmId } from '#lib/pages.ts';
	import PageTitle from './PageTitle.svelte';
	let { current, children }: { current: FarmId; children?: Snippet } = $props();
	const name = $derived(FARM.find((f) => f.id === current)!.name);
</script>

<svelte:head><title>{name} – Voidstock</title></svelte:head>
<div class="head">
	<PageTitle section="Farming" {name} />
	{@render children?.()}
</div>
