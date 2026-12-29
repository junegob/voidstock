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
	section { display: grid; justify-items: center; gap: 10px; width: 100%; max-width: 520px; margin: 24px auto; padding: 28px 24px; text-align: center; }
	p { color: var(--muted); }
	.actions { justify-content: center; margin-top: 6px; }
</style>
