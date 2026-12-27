<script lang="ts">
	import Icon from './Icon.svelte';
	let { value, label, max = 99_999, onchange }: { value: number; label: string; max?: number; onchange: (n: number) => void } = $props();
	function typed(e: Event & { currentTarget: HTMLInputElement }) {
		const n = Math.min(max, Math.max(0, Math.round(Number(e.currentTarget.value)) || 0));
		e.currentTarget.value = String(n);
		onchange(n);
	}
</script>

<span class="stepper">
	<button type="button" class="icon quiet" disabled={value <= 0} aria-label="One less: {label}" title="One less" onclick={() => onchange(value - 1)}><Icon name="minus" /></button>
	<input type="number" inputmode="numeric" min="0" {max} {value} aria-label={label} onchange={typed} onfocus={(e) => e.currentTarget.select()} />
	<button type="button" class="icon quiet" disabled={value >= max} aria-label="One more: {label}" title="One more" onclick={() => onchange(value + 1)}><Icon name="plus" /></button>
</span>

<style>
	.stepper { display: inline-flex; align-items: center; flex: none; }
	input { width: 64px !important; text-align: center; appearance: textfield; }
	input::-webkit-inner-spin-button { display: none; }
</style>
