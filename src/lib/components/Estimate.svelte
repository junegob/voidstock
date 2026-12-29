<script lang="ts">
	// The Mastery Rank, calculated from the marks.
	import Hero from './Hero.svelte';
	import { listUrl, type ListId } from '#lib/lists.ts';
	import { pointsAt, pointsOf, rankFor, rankName, wayTo, type Suggestions } from '#lib/mastery.ts';
	import type { Counts, ProgressMap } from '#lib/stock.ts';
	import type { Craftable } from '#lib/types.ts';
	let { items, progress, ranks, chart, art = [], easy, short = false, theirs }: { items: Pick<Craftable, 'ref' | 'points' | 'forty'>[]; progress: ProgressMap; ranks: Counts; /** Points from missions. */ chart: number; art?: string[]; /** To say what the next rank takes. */ easy?: Suggestions; /** One line, with a link to the rest. */ short?: boolean; /** The addresses of the lists, if this is about somebody else. */ theirs?: (id?: ListId) => string } = $props();
	const points = $derived(pointsOf(items, progress, ranks, chart));
	const rank = $derived(rankFor(points));
	const [from, to] = $derived([pointsAt(rank), pointsAt(rank + 1)]);
	const way = $derived(easy && wayTo(easy, to - points));
	const at = $derived(theirs ?? listUrl);
	const amount = (n: number) => n.toLocaleString('en');
</script>

{#if short}
	<p class="line-only small"><strong>Estimated: {rankName(rank)}</strong>. <a href={at('ranks')}>Details</a></p>
{:else}
	<Hero {art}>
		<p class="rank"><span>Estimated from what {theirs ? 'they' : 'you'} marked</span><strong>{rankName(rank)}</strong></p>
		<div class="bar"><i style="width: {Math.round(((points - from) / (to - from)) * 1000) / 10}%"></i></div>
		<p><strong>{amount(to - points)} points</strong> to {rankName(rank + 1)}</p>
		{#if way}<p class="small">{way.levelling ? `Levelling ${way.n === 1 ? 'one thing' : `${way.n} things`} you already crafted gets you there.` : way.n === 1 ? 'The easiest thing below gets you there.' : `The ${way.n} easiest things below get you there.`}</p>
		{:else if theirs}<p class="small">{amount(points)} points so far{#if chart}, {amount(chart)} of them from missions and junctions{/if}.</p>
		{:else if !easy}<p class="small">You have {amount(points)}. {#if chart}{amount(chart)} of them from missions and junctions.{:else}Missions and junctions give points too. <a href={listUrl('missions')}>Mark them on the star chart</a>.{/if}</p>{/if}
	</Hero>
{/if}

<style>
	.rank span { display: block; font-size: 14px; opacity: 0.85; }
	.rank strong { font-size: 32px; font-weight: 700; line-height: 1.2; }
	.bar { margin-block: 10px 8px; }
	.small:not(.line-only) { color: inherit; font-size: 14px; opacity: 0.85; }
	.small:not(.line-only) a { color: inherit; }
	.line-only { margin: 4px 0 14px; }
	.line-only strong { color: var(--text); }
</style>
