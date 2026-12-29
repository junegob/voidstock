<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Problem, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	let { data, form } = $props();
	const several = $derived(data.logins.filter((l) => l.connected).length > 1);
	let threshold = $state(untrack(() => data.settings?.threshold ?? 5));
	let marketName = $state(untrack(() => data.settings?.marketName ?? ''));
	let told = $state<{ ok: boolean; text: string } | null>(null);
	async function save(e: SubmitEvent) {
		e.preventDefault();
		try {
			await send('settings', { threshold, marketName });
			told = { ok: true, text: 'Saved.' };
			await invalidateAll();
			marketName = data.settings?.marketName ?? '';
		} catch (e) {
			told = { ok: false, text: (e as Problem).message };
		}
	}
</script>

<svelte:head><title>{data.settings ? 'Account' : 'Log in'} – Voidstock</title></svelte:head>
<h1>{data.settings ? 'Account' : 'Log in'}</h1>
<div class="narrow form">
	<div aria-live="polite">{#if form?.problem ?? data.problem}<p class="notice error">{form?.problem ?? data.problem}</p>{/if}</div>
	{#if data.settings}
		<form class="card form" onsubmit={save}>
			<label>Sell from this price in platinum<input type="number" min="0" max="100000" required bind:value={threshold} /><span>Parts that sell for less are suggested for ducats.</span></label>
			<label>Your name at warframe.market<TextBox label="Your name at warframe.market" maxlength={200} autocomplete="off" spellcheck="false" bind:value={marketName} /><span>Optional. Shows your visible listings here. Never enter a password.</span></label>
			<div class="actions"><button class="primary">Save</button><span role="status" class={{ bad: told && !told.ok }}>{told?.text ?? ''}</span></div>
		</form>
		<ul class="card">
			{#each data.logins as l (l.id)}
				<li>
					<span class="who"><strong>{l.name}</strong>{#if l.connected}<small>{l.user ?? 'Connected'}</small>{/if}</span>
					{#if !l.connected}<LoginButton provider={l.id} name={l.name} connect />
					{:else if several}<form method="POST" action="?/disconnect" use:enhance><input type="hidden" name="provider" value={l.id} /><button class="quiet">Disconnect</button></form>{/if}
				</li>
			{/each}
		</ul>
		<div class="actions">
			<a class="button" href={resolve('/account/export')} data-sveltekit-reload download><Icon name="download" />Export my data</a>
			<form method="POST" action="?/logout" use:enhance><button>Log out</button></form>
			<form method="POST" action="?/delete" use:enhance={({ cancel }) => { if (!confirm('Delete your account with all parts, trades and rivens? This cannot be undone.')) cancel(); }}><button class="quiet danger">Delete account</button></form>
		</div>
		<p class="hint">There are no backups you can ask for. Export your data now and then.</p>
	{:else}
		<div class="card logins">{#each data.logins as l (l.id)}<LoginButton provider={l.id} name={l.name} to={data.to} />{/each}</div>
		<p class="hint">We don't get your email address. <a href="/privacy.html#voidstock" data-sveltekit-reload>What is stored</a></p>
		<p class="hint">By logging in you agree to the <a href="/terms.html" data-sveltekit-reload>terms of use</a>.</p>
	{/if}
</div>

<style>
	h1 { margin-bottom: 16px; }
	.logins { display: grid; gap: 10px; }
	ul { padding-block: 6px; }
	li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 60px; }
	li + li { border-top: 1px solid var(--line); }
	.who { flex: 1; min-width: 0; }
	strong { display: block; font-weight: 600; }
	small { color: var(--muted); font-size: 13px; }
	.bad { color: var(--bad); }
</style>
