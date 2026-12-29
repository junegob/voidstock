<script lang="ts">
	// A part to choose copies of, on Sell and Ducats. Every tap on the card adds one, and after the last one it starts again at none.
	import type { Snippet } from 'svelte';
	import Picture from './Picture.svelte';
	let { name, image, about, value, n, max, sum, onchange, extra, children }: { name: string; image: string | null; about: string; /** What one is worth. */ value: Snippet; n: number; max: number; /** What the chosen ones are worth. */ sum: string; onchange: (n: number) => void; /** A line of its own. */ extra?: Snippet; /** Buttons at the end. */ children: Snippet } = $props();
</script>

<li class={['card', 'part', { chosen: n }]}>
	<div class="top">
		<Picture file={image} size={56} />
		<span class="grow"><button type="button" class="name" aria-pressed={n > 0} disabled={!max} onclick={() => onchange(n < max ? n + 1 : 0)}>{name}</button><span class="small">{about}</span></span>
		<span class="value">{@render value()}</span>
	</div>
	{#if extra}<div class="extra">{@render extra()}</div>{/if}
	<div class="bottom">
		<p class="sum">{#if n}<strong>{n} of {max}</strong> · {sum}{/if}</p>
		{@render children()}
	</div>
</li>

<style>
	.part { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 12px; }
	.part.chosen { background: var(--tint); outline: 2px solid var(--accent); outline-offset: -1px; }
	.top { display: flex; align-items: flex-start; gap: 12px; }
	.top .small { display: block; }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; font-weight: 600; line-height: 1.25; text-align: left; white-space: normal; }
	/* The whole card chooses it. */
	.name::after { content: ''; position: absolute; inset: 0; }
	.name { touch-action: manipulation; }
	.value { display: flex; flex: none; align-items: center; gap: 4px; font-weight: 700; }
	/* Lines up the buttons of cards in a row. */
	.top { flex: 1; }
	.bottom { display: flex; align-items: center; gap: 10px; }
	.bottom > :global(:is(a, button)) { position: relative; z-index: 1; }
	.extra { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
	.sum { flex: 1; color: var(--accent); }
</style>
