<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import IconButton from './IconButton.svelte';
	/** A text field with a button that empties it. The label is named here as well, so that the button does not become part of it. */
	let { label, value = $bindable(''), input = $bindable(), class: kind = '', ...rest }: { label: string; value?: string; input?: HTMLInputElement; class?: string } & Omit<HTMLInputAttributes, 'value' | 'class'> = $props();
	function clear() {
		value = '';
		input?.focus();
	}
</script>

<span class={['text-box', kind]}>
	<input aria-label={label} {...rest} bind:this={input} bind:value />
	{#if value && !rest.disabled}<IconButton type="button" class="quiet" icon="cross" label="Clear" onclick={clear} />{/if}
</span>

<style>
	.text-box { position: relative; display: block; min-width: 0; width: 100%; color: var(--text); font-size: 15px; font-weight: 400; }
	input { display: block; padding-right: 44px; }
	/* Chrome has a cross of its own, only in search fields. */
	input::-webkit-search-cancel-button { display: none; }
	.text-box > :global(button) { position: absolute; inset: 0 0 0 auto; min-height: 0; background: none; }
	.text-box > :global(button svg) { width: 16px; height: 16px; }
</style>
