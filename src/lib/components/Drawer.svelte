<script lang="ts">
	// A panel fixed to the right edge, over the page. Escape and a click beside it close it too, but ask first if something would be lost.
	import type { Snippet } from 'svelte';
	import IconButton from './IconButton.svelte';
	let { title, label, unsaved = false, onclose, children }: { title: string; /** What the panel is for. */ label: string; unsaved?: boolean; onclose: () => void; children: Snippet } = $props();
	function show(dialog: HTMLDialogElement) {
		const before = document.activeElement as HTMLElement | null;
		dialog.showModal();
		return () => {
			dialog.close();
			before?.focus();
		};
	}
	function leave() {
		if (!unsaved || confirm('Close without saving?')) onclose();
	}
</script>

<!-- Only the area beside the panel belongs to the dialog itself. -->
<dialog aria-label={label} {@attach show} oncancel={(e) => { e.preventDefault(); leave(); }} onclose={onclose} onpointerdown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); leave(); } }}>
	<div class="inside">
		<header><h2>{title}</h2><IconButton type="button" class="quiet" icon="cross" label="Close" onclick={onclose} /></header>
		{@render children()}
	</div>
</dialog>

<style>
	dialog { position: fixed; inset: 0 0 0 auto; width: min(440px, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; color: var(--text); background: var(--panel); border: 0; border-left: 1px solid var(--line); overflow: hidden; }
	dialog::backdrop { background: rgb(0 0 0 / 0.45); }
	.inside { display: flex; flex-direction: column; height: 100%; }
	header { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 12px 12px 20px; border-bottom: 1px solid var(--line); }
	@media (max-width: 500px) { dialog { border-left: 0; } }
	@media (prefers-reduced-motion: no-preference) {
		dialog { animation: slide 0.22s cubic-bezier(0.2, 0.8, 0.3, 1); }
		dialog::backdrop { animation: fade 0.22s; }
	}
	@keyframes slide { from { transform: translateX(100%); } }
	@keyframes fade { from { opacity: 0; } }
</style>
