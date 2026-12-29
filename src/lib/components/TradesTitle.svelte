<script lang="ts">
	import { TRADES, type TradesId } from '#lib/pages.ts';
	import PageTitle from './PageTitle.svelte';
	let { current }: { current: TradesId } = $props();
	const name = $derived(TRADES.find((t) => t.id === current)!.name);
</script>

<svelte:head><title>{name} – Voidstock</title></svelte:head>
<PageTitle section="Trades" {name} />
