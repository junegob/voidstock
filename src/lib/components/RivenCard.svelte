<script lang="ts">
	// A riven with its grades. With `onopen` the whole card opens it.
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Letter from './Letter.svelte';
	import Picture from './Picture.svelte';
	import { display, sizeOf, VERDICT, type EnteredStat, type Judged } from '#lib/riven.ts';
	let { r, name, image, judged, nameOf, current = false, onopen, action }: { r: { rank: number; rolls: number; stats: EnteredStat[] }; name: string; image: string | null; judged: Judged | null; nameOf: (slug: string) => string; current?: boolean; onopen?: () => void; /** The button in the corner. */ action?: Snippet } = $props();
</script>

<li class={['card', 'riven', 'rise', { current }]}>
	<div class="top">
		<span class="mark"><Icon name="riven" /></span>
		<Picture file={image} size={64} />
		<span class="grow">{#if onopen}<button type="button" class="name" aria-current={current} onclick={onopen}>{name}</button>{:else}<strong class="name">{name}</strong>{/if}<span class="small">Rank {r.rank}, {r.rolls} {r.rolls === 1 ? 'roll' : 'rolls'}</span></span>
		{#if action}<span class="corner">{@render action()}</span>{/if}
	</div>
	<ul class="lines">
		{#each r.stats as s, i (s.slug)}<li><Letter g={judged?.grades[i]} /><span class={['grow', { curse: s.curse }]}>{nameOf(s.slug)}</span><strong>{display(s.slug, sizeOf(s.slug, s.value), s.curse)}</strong></li>{/each}
	</ul>
	{#if judged}<p class="why"><span class={['badge', { accent: judged.advice.verdict === 'keep' }]}>{VERDICT[judged.advice.verdict]}</span><span class="small">{judged.advice.short}</span></p>{/if}
</li>

<style>
	.riven { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 0 14px 14px; overflow: hidden; }
	.why { display: grid; justify-items: start; gap: 4px; margin-top: auto; }
	.riven.current { outline: 2px solid var(--accent); outline-offset: -1px; }
	/* The purple of a riven, cut at June's 20 degrees. */
	.top { position: relative; display: flex; align-items: center; gap: 12px; margin: 0 -14px; padding: 10px 6px 10px 14px; background: linear-gradient(110deg, var(--tint) 62%, transparent 62.3%); }
	/* The riven symbol, large and faint behind the weapon. */
	.mark { position: absolute; left: 1px; top: 50%; translate: 0 -50%; color: var(--accent); opacity: 0.22; }
	.mark :global(svg) { width: 90px; height: 90px; stroke-width: 1; }
	.top :global(:is(img, i)) { position: relative; }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; font-size: 17px; font-weight: 700; text-align: left; white-space: normal; }
	button.name:hover { color: var(--accent); }
	/* The whole card opens it. */
	button.name::after { content: ''; position: absolute; inset: 0 0 -600px; }
	.top .small { display: block; }
	.corner { position: relative; z-index: 1; align-self: flex-start; }
	.lines { display: grid; gap: 6px; }
	.lines li { display: flex; align-items: center; gap: 10px; font-size: 14px; }
	.curse { color: var(--muted); }
</style>
