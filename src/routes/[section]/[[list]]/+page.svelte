<script lang="ts">
	import { page } from '$app/state';
	import Lists from '#lib/components/Lists.svelte';
	import { listAt } from '#lib/lists.ts';
	let { data } = $props();
	const list = $derived(listAt(page.params.section, page.params.list)!);
</script>

<svelte:head><title>{list.name} – Voidstock</title></svelte:head>
<Lists {data} step={list.id} />
