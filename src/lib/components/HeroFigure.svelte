<script lang="ts">
	// A banner around one number. Ducats adds a field to have parts picked for an amount.
	import type { Snippet } from 'svelte';
	import Hero from './Hero.svelte';
	let { art = [], title, amount, unit = '', text = '', part, need = $bindable(null), onpick, disabled = false, children }: { art?: string[]; title: string; amount: number | string; unit?: string; text?: string; /** How full the bar is, from 0 to 1. Without it there is none. */ part?: number; need?: number | null; /** Without it there is no field. */ onpick?: (n: number) => void; disabled?: boolean; children?: Snippet } = $props();
	const id = $props.id();
</script>

<Hero {art}>
	<p class="worth"><span>{title}</span><strong>{amount.toLocaleString('en')}{#if unit}{' '}<small>{unit}</small>{/if}</strong></p>
	{#if part !== undefined}<div class="bar"><i style="width: {Math.round(Math.min(1, part) * 1000) / 10}%"></i></div>{/if}
	{#if text}<p class="for">{text}</p>{/if}
	{#if onpick}
		<form onsubmit={(e) => { e.preventDefault(); if (need && need >= 1) onpick(Math.round(need)); }}>
			<label for={id}>How many {unit} do you need?</label>
			<div class="ask"><input {id} type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder="500" bind:value={need} /><button class="go" {disabled}>Pick for me</button></div>
		</form>
	{/if}
	{@render children?.()}
</Hero>

<style>
	.worth span { font-size: 14px; opacity: 0.85; }
	.worth strong { display: block; font-size: 40px; font-weight: 700; line-height: 1.1; }
	.worth small { font-size: 18px; font-weight: 600; opacity: 0.85; }
	.for { margin-top: 4px; font-size: 14px; opacity: 0.85; }
	form { margin-top: 16px; }
	.ask { display: flex; gap: 8px; margin-top: 4px; }
	input { width: 120px; color: var(--text); border-color: transparent; }
</style>
