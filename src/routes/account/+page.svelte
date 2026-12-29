<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { CHANGES } from '#lib/names.ts';
	import { Problem, send } from '#lib/client.svelte.ts';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { page } from '$app/state';
	import { GROUPS, type Group } from '#lib/sharing.ts';
	import { viewUrl } from '#lib/views.ts';
	let { data, form } = $props();
	const several = $derived(data.logins.filter((l) => l.connected).length > 1);
	let threshold = $state(untrack(() => data.settings?.threshold ?? 5));
	let marketName = $state(untrack(() => data.settings?.marketName ?? ''));
	let told = $state<{ ok: boolean; text: string } | null>(null);
	let name = $state(untrack(() => data.name));
	let named = $state<{ ok: boolean; text: string } | null>(null);
	async function rename(e: SubmitEvent) {
		e.preventDefault();
		try {
			await send('name', { name });
			await invalidateAll();
			name = data.name;
			named = { ok: true, text: 'Saved.' };
		} catch (e) {
			named = { ok: false, text: (e as Problem).message };
		}
	}
	let open = $state(untrack(() => data.sharing?.public ?? false));
	let shown = $state<Group[]>(untrack(() => data.sharing?.shown ?? []));
	let shared = $state<{ ok: boolean; text: string } | null>(null);
	const profile = $derived(viewUrl(data.name || '-'));
	/** Nothing is shown to anybody before this is saved. */
	async function share(e: SubmitEvent) {
		e.preventDefault();
		try {
			await send('sharing', { public: open, shown });
			await invalidateAll();
			shared = { ok: true, text: open ? 'Saved. Your profile is public.' : 'Saved. Your profile is private.' };
		} catch (e) {
			shared = { ok: false, text: (e as Problem).message };
		}
	}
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
{#snippet title(icon: IconName, text: string)}<div class="title"><span class="emblem"><Icon name={icon} /></span><h2>{text}</h2></div>{/snippet}

{#if data.settings}
	<div class="head"><h1>Account</h1><form method="POST" action="?/logout" use:enhance><button><Icon name="leave" />Log out</button></form></div>
	<div aria-live="polite">{#if form?.problem ?? data.problem}<p class="notice error">{form?.problem ?? data.problem}</p>{/if}</div>
	<div class="columns">
		<div class="stack">
		<form class="card form" onsubmit={rename}>
			{@render title('person', 'Name')}
			<label>Your name<TextBox label="Your name" required maxlength={32} autocomplete="off" spellcheck="false" bind:value={name} /><span>{data.changesLeft} of {CHANGES} changes left in 30 days.</span></label>
			<div class="actions"><button disabled={name.trim() === data.name}>{data.name ? 'Change' : 'Save name'}</button><span role="status" class={{ bad: named && !named.ok }}>{named?.text ?? ''}</span></div>
		</form>
		{#if data.name}
			<form class="card form" id="profile" onsubmit={share}>
				{@render title('people', 'Profile')}
				<label class="check"><input type="checkbox" bind:checked={open} /><span class="on"><strong>Public</strong>Anyone who knows your name or has the link can see it.</span></label>
				{#if open}
					<fieldset><legend>What others see</legend>
						{#each GROUPS as g (g.id)}<label class={['check', { apart: g.id === 'sales' }]}><input type="checkbox" value={g.id} bind:group={shown} /><span class="on"><strong>{g.name}</strong>{g.about}</span></label>{/each}
					</fieldset>
				{/if}
				<div class="actions"><button class="primary">Save profile</button><a class="button" href={profile}>{data.sharing?.public ? 'View' : 'Preview'}</a>{#if data.sharing?.public}<Copy text={page.url.origin + profile} what="the link" />{/if}<span role="status" class={{ bad: shared && !shared.ok }}>{shared?.text ?? ''}</span></div>
			</form>
		{/if}
		</div>
		<div class="stack">
			<section class="card">
				{@render title('key', 'Logins')}
				<ul>
					{#each data.logins as l (l.id)}
						<li>
							<span class="who"><strong>{l.name}</strong>{#if l.connected}<small>{l.user ?? 'Connected'}</small>{/if}</span>
							{#if !l.connected}<LoginButton provider={l.id} name={l.name} connect />
							{:else if several}<form method="POST" action="?/disconnect" use:enhance><input type="hidden" name="provider" value={l.id} /><button class="quiet">Disconnect</button></form>{/if}
						</li>
					{/each}
				</ul>
			</section>
			<form class="card form" onsubmit={save}>
				{@render title('tag', 'Selling')}
				<label>Sell from this price in platinum<input type="number" min="0" max="100000" required bind:value={threshold} /><span>Parts that sell for less are suggested for ducats.</span></label>
				<label>Your name at warframe.market<TextBox label="Your name at warframe.market" maxlength={200} autocomplete="off" spellcheck="false" bind:value={marketName} /><span>Optional. Shows your visible listings here. Never enter a password.</span></label>
				<div class="actions"><button class="primary">Save</button><span role="status" class={{ bad: told && !told.ok }}>{told?.text ?? ''}</span></div>
			</form>
			<section class="card data">
				{@render title('download', 'Your data')}
				<p class="hint">There are no backups you can ask for. Export your data now and then.</p>
				<div class="actions">
					<a class="button" href={resolve('/account/export')} data-sveltekit-reload download><Icon name="download" />Export my data</a>
					<form method="POST" action="?/delete" use:enhance={({ cancel }) => { if (!confirm('Delete your account with all parts, trades and rivens? This cannot be undone.')) cancel(); }}><button class="quiet danger">Delete account</button></form>
				</div>
			</section>
		</div>
	</div>
{:else}
	<div class="login">
		<div aria-live="polite">{#if form?.problem ?? data.problem}<p class="notice error">{form?.problem ?? data.problem}</p>{/if}</div>
		<section class="card">
			<span class="mark"><Logo /></span>
			<h1>Log in</h1>
			<div class="logins">{#each data.logins as l (l.id)}<LoginButton provider={l.id} name={l.name} to={data.to} />{/each}</div>
			<p class="hint">We don't get your email address. <a href="/privacy.html#voidstock" data-sveltekit-reload>What is stored</a></p>
			<p class="hint">By logging in you agree to the <a href="/terms.html" data-sveltekit-reload>terms of use</a>.</p>
		</section>
	</div>
{/if}

<style>
	.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 16px; align-items: start; }
	.title { display: flex; align-items: center; gap: 12px; }
	.data { display: grid; gap: 12px; }
	.login { max-width: 420px; margin: 6vh auto 0; }
	.login .card { display: grid; justify-items: center; gap: 12px; padding: 32px 28px; text-align: center; }
	.login p { margin: 0; }
	.mark { zoom: 1.7; }
	.logins { display: grid; gap: 10px; width: 100%; margin: 8px 0; }
	ul { margin-top: 6px; }
	li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 60px; }
	li + li { border-top: 1px solid var(--line); }
	.who { flex: 1; min-width: 0; }
	strong { display: block; font-weight: 600; }
	small { color: var(--muted); font-size: 13px; }
	fieldset { display: grid; gap: 10px; margin: 0; padding: 0; border: 0; }
	legend { margin-bottom: 10px; font-size: 14px; font-weight: 600; }
	.check { align-items: flex-start; }
	.on { color: var(--muted); font-size: 13px; }
	.on strong { color: var(--text); font-size: 14px; }
	.apart { padding-top: 12px; border-top: 1px solid var(--line); }
	.bad { color: var(--bad); }
</style>
