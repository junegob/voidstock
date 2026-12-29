<script lang="ts">
	import { TRADES, tradesUrl, type TradesId } from '#lib/pages.ts';
	import PageTitle from './PageTitle.svelte';
	let { current }: { current: TradesId } = $props();
	const name = $derived(TRADES.find((t) => t.id === current)!.name);
</script>

<svelte:head><title>{name} – Voidstock</title></svelte:head>
<PageTitle section="Trades" {name} label="Trades page" groups={[{ name: 'Trades', pages: TRADES.map((t) => ({ name: t.name, url: tradesUrl(t.id) })) }]} />
