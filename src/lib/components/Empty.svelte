<script lang="ts">
	// What a page shows while there is nothing on it yet.
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';
	let { icon, title, text = '', children }: { icon: IconName; title: string; text?: string; /** What to do about it. */ children?: Snippet } = $props();
</script>

<section class="card">
	<span class="emblem"><Icon name={icon} /></span>
	<h2>{title}</h2>
	{#if text}<p>{text}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</section>

<style>
	section { display: grid; justify-items: center; gap: 10px; width: 100%; padding: 44px 24px 48px; text-align: center; }
	p { max-width: 480px; color: var(--muted); }
	.actions { justify-content: center; width: 100%; margin-top: 6px; }
</style>
