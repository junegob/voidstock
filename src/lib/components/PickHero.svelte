<script lang="ts">
	// The banner of Sell and Ducats: what is there, and a field to have parts picked for a number.
	import Hero from './Hero.svelte';
	let { art, title, amount, unit, text, need = $bindable(null), onpick, disabled = false }: { art: string[]; title: string; amount: number; unit: string; text: string; need?: number | null; /** Without it there is no field. */ onpick?: (n: number) => void; disabled?: boolean } = $props();
	const id = $props.id();
</script>

<Hero {art}>
	<p class="worth"><span>{title}</span><strong>{amount.toLocaleString('en')} <small>{unit}</small></strong></p>
	<p class="for">{text}</p>
	{#if onpick}
		<form onsubmit={(e) => { e.preventDefault(); if (need && need >= 1) onpick(Math.round(need)); }}>
			<label for={id}>{unit === 'ducats' ? 'How many ducats do you need?' : 'How much platinum do you need?'}</label>
			<div><input {id} type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder={unit === 'ducats' ? '500' : '100'} bind:value={need} /><button class="go" {disabled}>Pick for me</button></div>
		</form>
	{/if}
</Hero>

<style>
	.worth span { font-size: 14px; opacity: 0.85; }
	.worth strong { display: block; font-size: 40px; font-weight: 700; line-height: 1.1; }
	.worth small { font-size: 18px; font-weight: 600; opacity: 0.85; }
	.for { margin-top: 4px; font-size: 14px; opacity: 0.85; }
	form { margin-top: 16px; }
	div { display: flex; gap: 8px; margin-top: 4px; }
	input { width: 120px; color: var(--text); border-color: transparent; }
	.go { background: #fff; color: #3b2374; }
</style>
