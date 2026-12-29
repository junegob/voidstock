<script lang="ts">
	// Something to craft, and how much of it is there.
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Picture from './Picture.svelte';
	let { g, children }: { g: { name: string; image: string | null; mr?: number | null; hours?: number | null; done: boolean; parts: { have: number; need: number } | null }; /** The buttons. */ children?: Snippet } = $props();
	const facts = $derived([g.mr && `Mastery rank ${g.mr}`, g.hours && !g.done && `${g.hours} h to craft`].filter(Boolean).join(', '));
</script>

<li class="card">
	<div class="top">{#if g.image}<Picture file={g.image} size={72} />{:else}<span class="emblem"><Icon name="target" /></span>{/if}
		<span class="grow"><strong>{g.name}</strong><span class="small">{g.done ? 'Crafted' : g.parts ? `${g.parts.have} of ${g.parts.need} parts` : 'Not crafted'}</span>
			{#if g.parts && !g.done}<span class="bar"><i style="width: {Math.round((g.parts.have / g.parts.need) * 100)}%"></i></span>{/if}</span></div>
	{#if facts || children}<div class="foot"><span class="small grow">{facts}</span>{@render children?.()}</div>{/if}
</li>

<style>
	li { display: flex; flex-direction: column; padding: 0; }
	.top { display: flex; flex: 1; align-items: center; gap: 12px; padding: 12px; }
	.small { display: block; }
	.bar { display: block; height: 6px; margin-top: 6px; }
	.foot { display: flex; align-items: center; gap: 2px; min-height: 44px; padding: 4px 6px 4px 12px; border-top: 1px solid var(--line); }
</style>
