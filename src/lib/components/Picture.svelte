<script lang="ts">
	import { resolve } from '$app/paths';
	/** Decorative: the name is always next to it. */
	let { file, size = 40 }: { file: string | null; size?: number } = $props();
	let broken = $state(false);
	// Not `onerror`: Svelte would write that into the page, where the content security policy blocks it.
	function watch(img: HTMLImageElement) {
		const fail = () => (broken = true);
		if (img.complete && !img.naturalWidth && img.currentSrc) fail();
		img.addEventListener('error', fail);
		return () => img.removeEventListener('error', fail);
	}
</script>

{#if file && !broken}<img src={resolve('/img/[file]', { file })} alt="" width={size} height={size} loading="lazy" decoding="async" {@attach watch} />{:else}<i style:width="{size}px" style:height="{size}px"></i>{/if}

<style>
	img, i { display: block; flex: none; object-fit: contain; border-radius: 6px; }
	i { background: var(--raised); }
</style>
