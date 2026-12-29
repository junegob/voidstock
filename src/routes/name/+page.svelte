<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { Problem, send } from '#lib/client.svelte.ts';
	import Logo from '#lib/components/Logo.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { NAME_RULE } from '#lib/names.ts';
	let { data } = $props();
	let name = $state(untrack(() => data.idea));
	let problem = $state('');
	async function save(e: SubmitEvent) {
		e.preventDefault();
		problem = '';
		try {
			await send('name', { name });
			await goto(data.to, { invalidateAll: true });
		} catch (e) {
			problem = (e as Problem).message;
		}
	}
</script>

<svelte:head><title>Choose a name – Voidstock</title></svelte:head>

<form class="card" onsubmit={save}>
	<span class="mark"><Logo /></span>
	<h1>Choose a name</h1>
	<div class="field"><TextBox label="Your name" required maxlength={32} autocomplete="off" spellcheck="false" bind:value={name} /></div>
	<p class="hint">{NAME_RULE}</p>
	<div aria-live="polite">{#if problem}<p class="notice error">{problem}</p>{/if}</div>
	<button class="primary">Continue</button>
</form>

<style>
	form { display: grid; justify-items: center; gap: 12px; max-width: 420px; margin: 6vh auto 0; padding: 32px 28px; text-align: center; }
	p { margin: 0; }
	.mark { zoom: 1.7; }
	.field, button { width: 100%; }
</style>
