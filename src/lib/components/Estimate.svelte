<script lang="ts">
	// The Mastery Rank, calculated from the marks.
	import { listUrl } from '#lib/lists.ts';
	import { pointsAt, pointsOf, rankFor, rankName } from '#lib/mastery.ts';
	import type { Counts, ProgressMap } from '#lib/stock.ts';
	import type { Craftable } from '#lib/types.ts';
	let { items, progress, ranks, chart, short = false }: { items: Pick<Craftable, 'ref' | 'points' | 'forty'>[]; progress: ProgressMap; ranks: Counts; /** Points from missions. */ chart: number; /** One line, with a link to the rest. */ short?: boolean } = $props();
	const points = $derived(pointsOf(items, progress, ranks, chart));
	const e = $derived({ points, rank: rankFor(points) });
	const next = $derived(pointsAt(e.rank + 1));
	const part = $derived(Math.round(((e.points - pointsAt(e.rank)) / (next - pointsAt(e.rank))) * 1000) / 10);
	const amount = (n: number) => n.toLocaleString('en');
</script>

{#if short}
	<p class="line-only small"><strong>Estimated: {rankName(e.rank)}</strong>. <a href={listUrl('ranks')}>Details</a></p>
{:else}
<div class="card estimate">
	<p><strong>Estimated: {rankName(e.rank)}</strong> <span class="small">{amount(e.points)} points from what you marked</span></p>
	<div class="bar"><i style="width: {part}%"></i></div>
	<p class="small next">{amount(next - e.points)} points to {rankName(e.rank + 1)}</p>
	<p class="small">{#if chart}{amount(chart)} of them from missions and junctions.{:else}Missions and junctions give points too. <a href={listUrl('missions')}>Mark them on the star chart</a>.{/if}</p>
</div>
{/if}

<style>
	.estimate { display: grid; gap: 4px; margin: 14px 0; padding: 12px 16px; }
	:global(.stack) > .estimate { margin: 0; }
	p { margin: 0; }
	.bar { margin-top: 4px; }
	.next { text-align: right; }
	.line-only { margin: 4px 0 14px; }
	.line-only strong { color: var(--text); }
</style>
