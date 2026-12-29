<script lang="ts">
	// The Mastery Rank, calculated from the marks. Missions can add a little.
	import { listUrl } from '#lib/lists.ts';
	import { estimate, pointsAt, rankName } from '#lib/mastery.ts';
	import type { Counts, ProgressMap } from '#lib/stock.ts';
	import type { Craftable } from '#lib/types.ts';
	let { items, progress, ranks, short = false }: { items: Pick<Craftable, 'ref' | 'points' | 'forty'>[]; progress: ProgressMap; ranks: Counts; /** One line, with a link to the rest. */ short?: boolean } = $props();
	const e = $derived(estimate(items, progress, ranks));
	const next = $derived(pointsAt(e.rank + 1));
	const part = $derived(Math.round(((e.points - pointsAt(e.rank)) / (next - pointsAt(e.rank))) * 1000) / 10);
	const name = $derived(rankName(e.rank) + (e.most > e.rank ? ` to ${e.most > 30 ? rankName(e.most) : e.most}` : ''));
	const amount = (n: number) => n.toLocaleString('en');
</script>

{#if short}
	<p class="line-only small"><strong>Estimated: {name}</strong>. <a href={listUrl('ranks')}>Details</a></p>
{:else}
<div class="card estimate">
	<p><strong>Estimated: {name}</strong> <span class="small">{amount(e.points)} points from what you marked</span></p>
	<div class="bar"><i style="width: {part}%"></i></div>
	<p class="small next">{amount(next - e.points)} points to {rankName(e.rank + 1)}</p>
	<p class="small">Missions and junctions are not counted. All of them give up to {amount(e.missions)} more.</p>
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
