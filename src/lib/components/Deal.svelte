<script lang="ts">
	// How good it is to trade a part in, by colour, sign and word.
	import Icon from './Icon.svelte';
	import { dealOf, DEALS } from '#lib/stock.ts';
	let { ducats, platinum }: { ducats: number; platinum: number } = $props();
	const SIGNS = { 1: 'down', 2: 'minus', 3: 'up', 4: 'star' } as const;
	const deal = $derived(dealOf(ducats, platinum));
</script>

<span class="deal" data-level={deal.level} title="{deal.rate >= 10 ? Math.round(deal.rate) : deal.rate.toFixed(1)} ducats per platinum. 20 or more is great, under 5 is poor."><Icon name={SIGNS[deal.level]} />{DEALS[deal.level]}</span>

<style>
	.deal { --tone: var(--bad); display: flex; flex: none; align-items: center; gap: 5px; padding: 3px 10px 3px 7px; border-radius: 8px; background: color-mix(in srgb, var(--tone) 15%, transparent); color: var(--tone); font-size: 13px; font-weight: 650; }
	.deal :global(svg) { width: 16px; height: 16px; }
	[data-level='2'] { --tone: var(--warn); }
	[data-level='3'] { --tone: light-dark(#4b6b10, #bccb62); }
	[data-level='4'] { --tone: light-dark(#1d6f35, #7fd08a); }
</style>
