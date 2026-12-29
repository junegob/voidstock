<script lang="ts">
	// A part on Sell and Ducats. With `href` the card is a link. Otherwise every tap adds a copy, and after the last one it starts again at none.
	import type { Snippet } from 'svelte';
	import Picture from './Picture.svelte';
	let { name, image, about, href, n = 0, max = 0, onchange, action, children }: { name: string; image: string | null; about: string; href?: string; n?: number; max?: number; onchange?: (n: number) => void; /** The button in the corner. */ action?: Snippet; /** What one is worth. */ children: Snippet } = $props();
</script>

<li class={['card', { chosen: n }]}>
	<div class="top">
		<Picture file={image} size={56} />
		<span class="grow">{#if href}<a class="name" {href} data-sveltekit-noscroll>{name}</a>{:else}<button type="button" class="name" aria-pressed={n > 0} disabled={!max} onclick={() => onchange?.(n < max ? n + 1 : 0)}>{name}</button>{/if}<span class="small">{#if n}<strong>{n} of {max} chosen</strong>{:else}{about}{/if}</span></span>
		{@render action?.()}
	</div>
	<div class="worth">{@render children()}</div>
</li>

<style>
	li { position: relative; display: flex; flex-direction: column; padding: 0; overflow: hidden; }
	li:hover { border-color: var(--accent); }
	.chosen { background: var(--tint); border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
	.top { display: flex; flex: 1; align-items: center; gap: 12px; padding: 12px 8px 10px 12px; }
	.top .small { display: block; margin-top: 2px; }
	.top .small strong { color: var(--accent); }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; color: inherit; font-weight: 600; line-height: 1.25; text-align: left; text-decoration: none; white-space: normal; }
	/* The whole card is the button or link. */
	.name::after { content: ''; position: absolute; inset: 0; }
	.name { touch-action: manipulation; }
	.top > :global(:is(a, button)) { position: relative; z-index: 1; align-self: flex-start; }
	.worth { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 7px 12px; border-top: 1px solid var(--line); }
	.worth > :global(strong) { display: flex; flex: none; align-items: center; gap: 5px; font-size: 18px; }
	.worth > :global(.small) { flex: 1; min-width: 0; }
</style>
