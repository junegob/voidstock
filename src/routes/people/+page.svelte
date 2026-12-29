<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	let { data } = $props();
	let name = $state(untrack(() => data.search));
</script>

<svelte:head><title>People – Voidstock</title></svelte:head>

<div class="head"><h1>People</h1></div>
{#if !data.open}
	<p class="notice mine"><Icon name="key" /><span class="grow">Your profile is private.</span><a class="button" href="{resolve('/account')}#profile">Change</a></p>
{/if}
<form class="card" role="search" action={resolve('/people')}>
	<label for="name">Name in Voidstock</label>
	<div class="ask"><TextBox id="name" name="name" label="Name in Voidstock" required maxlength={32} autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={name} /><button class="primary">Open</button></div>
	<div aria-live="polite">{#if data.search}<p class="notice error">No public profile with the name {data.search}.</p>{/if}</div>
</form>

<style>
	.mine { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
	form { display: grid; gap: 8px; max-width: 560px; }
	.ask { display: flex; gap: 8px; }
	.ask button { flex: none; }
	.notice.error { margin-top: 6px; overflow-wrap: anywhere; }
</style>
