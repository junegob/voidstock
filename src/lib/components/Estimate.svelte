<script lang="ts">
	// What the marks add up to, next to the rank somebody typed, to show whether something was forgotten.
	import { listUrl } from '#lib/lists.ts';
	import { estimate, pointsAt, rankName } from '#lib/mastery.ts';
	import type { Counts, ProgressMap } from '#lib/stock.ts';
	import type { Craftable } from '#lib/types.ts';
	let { items, progress, ranks, short = false }: { items: Pick<Craftable, 'ref' | 'points' | 'forty'>[]; progress: ProgressMap; ranks: Counts; /** One line, with a link to the rest. */ short?: boolean } = $props();
	const e = $derived(estimate(items, progress, ranks));
	const next = $derived(pointsAt(e.rank + 1));
	const part = $derived(Math.round(((e.points - pointsAt(e.rank)) / (next - pointsAt(e.rank))) * 1000) / 10);
	const amount = (n: number) => n.toLocaleString('en');
</script>

{#if short}
	<p class="line-only small"><strong>Estimated: {rankName(e.rank)}</strong>{e.verdict === 'missing' ? `, but you entered ${rankName(e.typed)}. Something is probably not marked yet.` : e.verdict === 'more' ? `, but you entered ${rankName(e.typed)}.` : '.'} <a href={listUrl('ranks')}>{e.verdict === 'unknown' ? 'Enter your rank' : 'Details'}</a></p>
{:else}
<div class="card estimate">
	<p><strong>Estimated: {rankName(e.rank)}</strong> <span class="small">{amount(e.points)} points from what you marked</span></p>
	<div class="bar"><i style="width: {part}%"></i></div>
	<p class="small next">{amount(next - e.points)} points to {rankName(e.rank + 1)}</p>
	<p class="small">
		{#if e.verdict === 'unknown'}<a href={listUrl('ranks')}>Enter your rank</a> to see if something is missing.
		{:else if e.verdict === 'fits'}That fits your rank. Nothing seems to be missing.
		{:else if e.verdict === 'missions'}You entered {rankName(e.typed)}. The {amount(e.gap)} points in between can come from missions, which are not counted here.
		{:else if e.verdict === 'missing'}You entered {rankName(e.typed)}. At least {amount(e.gap)} points are missing, and missions give {amount(e.missions)} at most. Some items or intrinsics are probably not marked yet.
		{:else}You entered {rankName(e.typed)}. Your marks give more, so your rank is out of date, a rank-up test is open, or something is marked by mistake.{/if}
	</p>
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
