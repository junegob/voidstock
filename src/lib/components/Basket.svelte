<script lang="ts">
	// What is chosen, at the bottom of the window, with the one thing to do with it.
	import Icon from './Icon.svelte';
	let { total, about, action, busy = false, ondo, onclear }: { total: string; about: string; action: string; busy?: boolean; ondo: () => void; onclear: () => void } = $props();
</script>

<div class="basket" role="region" aria-label="Chosen parts">
	<p role="status"><strong>{total}</strong><span class="small">{about}</span></p>
	<button type="button" class="quiet" onclick={onclear}>Clear</button>
	<button type="button" class="primary" disabled={busy} onclick={ondo}><Icon name="check" />{action}</button>
</div>

<style>
	.basket { position: sticky; bottom: 12px; z-index: 2; display: flex; align-items: center; gap: 8px; margin-top: 16px; padding: 10px 12px 10px 18px; background: var(--panel); border: 1px solid var(--accent); border-radius: 12px; }
	p { flex: 1; min-width: 0; }
	strong { display: block; font-size: 18px; }
	@media (prefers-reduced-motion: no-preference) {
		.basket { animation: up 0.2s cubic-bezier(0.2, 0.8, 0.3, 1); }
		@keyframes up { from { opacity: 0; transform: translateY(16px); } }
	}
</style>
