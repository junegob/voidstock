<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
</script>
<svelte:head><title>Something is missing – Voidstock</title></svelte:head>
<div class="narrow card">
<h1>{page.status === 404 ? 'Not found' : 'That did not work'}</h1>
<p>{page.error?.message}</p>
<p><a href={resolve('/')}>Back to the start</a></p>
</div>

<style>
	.narrow { display: grid; gap: 10px; }
</style>
