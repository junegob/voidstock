<script lang="ts">
	// The banner of the overview and the login page: the logo's mark, large, and pictures of items on it.
	import type { Snippet } from 'svelte';
	import Picture from './Picture.svelte';
	let { art, children }: { art: string[]; children: Snippet } = $props();
</script>

<section class="hero">
	<span class="mark"></span>
	<div class="text">{@render children()}</div>
	{#if art.length}<div class="art" aria-hidden="true">{#each new Set(art) as file, i (file)}<span style:--i={i}><Picture {file} size={104} /></span>{/each}</div>{/if}
</section>

<style>
	/* The same in light and dark, so the text on it is always white. */
	.hero { position: relative; display: flex; align-items: center; gap: 24px; min-height: 196px; margin-bottom: 16px; padding: 24px 28px; overflow: hidden; border-radius: 12px; background: linear-gradient(110deg, #2b1a57, #55349a 60%, #6b43b8); color: #fff; }
	.mark { position: absolute; inset: 0 -120px 0 auto; width: calc(120px + min(42%, 400px)); background: #b391e6; opacity: 0.22; transform: skewX(-20deg); }
	.text { position: relative; flex: 1; min-width: 0; max-width: 460px; }
	/* What the pages put in it. */
	.text :global(.bar) { height: 10px; margin-top: 8px; background: rgb(255 255 255 / 18%); }
	.text :global(.bar > i) { background: #d9c4ff; }
	.text :global(.go) { background: #fff; color: #3b2374; }
	.hero:not(:has(.art)) { min-height: 0; }
	.art { position: relative; display: flex; margin-left: auto; padding-right: 6px; }
	.art span { margin-left: -14px; filter: drop-shadow(0 6px 10px rgb(20 8 50 / 45%)); translate: 0 calc((mod(var(--i), 2) - 0.5) * 26px); }
	.art :global(i) { visibility: hidden; }
	@media (max-width: 1000px) { .art span:nth-child(n + 3) { display: none; } }
	@media (max-width: 640px) {
		.hero { min-height: 0; padding: 20px 18px; }
		/* The picture is next to the first line, and the rest goes below it. */
		.text > :global(:first-child) { padding-right: 92px; }
		.hero:has(.art) .text > :global(:first-child + .bar) { margin-right: 92px; }
		.art { position: absolute; top: 14px; right: 8px; opacity: 0.9; }
		.art span:nth-child(n + 2) { display: none; }
	}
	@media (prefers-reduced-motion: no-preference) {
		.art span { animation: arrive 0.5s calc(var(--i) * 70ms) backwards cubic-bezier(0.2, 0.8, 0.3, 1); }
		@keyframes arrive { from { opacity: 0; transform: translateX(28px); } }
	}
</style>
