<script lang="ts">
	// Something that is for sale.
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Picture from './Picture.svelte';
	let { s, about = '', children }: { s: { name: string; image: string | null; quantity: number; price: number }; about?: string; /** The buttons. */ children?: Snippet } = $props();
</script>

<li class="card">
	<div class="top">
		{#if s.image}<Picture file={s.image} size={56} />{:else}<span class="blank"><Icon name="tag" /></span>{/if}
		<span class="grow"><strong>{s.name}</strong><span class="small">{s.quantity} × {s.price} p{about}</span></span>
		<strong>{(s.quantity * s.price).toLocaleString('en')} p</strong>
	</div>
	{@render children?.()}
</li>

<style>
	li { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
	.top { display: flex; align-items: flex-start; gap: 12px; }
	.small { display: block; }
	.blank { display: grid; flex: none; place-items: center; width: 56px; height: 56px; border-radius: 8px; background: var(--tint); color: var(--accent); }
</style>
