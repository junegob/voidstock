<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Empty from '#lib/components/Empty.svelte';
	const title = $derived(page.status === 404 ? 'Not found' : 'That did not work');
</script>
<svelte:head><title>{title} – Voidstock</title></svelte:head>
<h1 class="visually-hidden">{title}</h1>
<Empty icon={page.status === 404 ? 'search' : 'refresh'} {title} text={page.error?.message}><a class="button" href={resolve('/')}>Back to the start</a></Empty>
