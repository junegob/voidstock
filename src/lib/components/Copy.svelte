<script lang="ts">
	import IconButton from './IconButton.svelte';
	let { text, what }: { text: string; what: string } = $props();
	let done = $state(false);
	async function copy() {
		await navigator.clipboard.writeText(text);
		done = true;
		setTimeout(() => (done = false), 1500);
	}
</script>

<IconButton type="button" class="quiet" icon={done ? 'check' : 'copy'} label={done ? 'Copied' : `Copy ${what}`} onclick={copy} />
