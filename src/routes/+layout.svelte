<script lang="ts">
	import '#lib/formal/formal.css';
	import '../app.css';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeButton from '#lib/components/ThemeButton.svelte';
	import { FARM, farmAt, farmUrl, TRADES, tradesAt, tradesUrl } from '#lib/pages.ts';
	import { listAt, listsOf, listUrl, SECTIONS } from '#lib/lists.ts';
	import type { Group } from '#lib/sharing.ts';
	import { viewsOf, viewUrl } from '#lib/views.ts';
	let { data, children } = $props();

	// On a wide screen the menu shrinks to icons and stays that way; on a phone it opens and closes.
	let phone = $state(false);
	let small = $state(false);
	let open = $state(false);
	onMount(() => {
		small = document.documentElement.dataset.menu === 'small';
		const narrow = matchMedia('(max-width: 800px)');
		const read = () => (phone = narrow.matches);
		read();
		narrow.addEventListener('change', read);
		return () => narrow.removeEventListener('change', read);
	});
	// Trades, Farming, Inventory and Progress fold out in place. Going to one of their pages unfolds them too.
	const list = $derived(page.route.id === '/[section]/[[list]]' ? listAt(page.params.section, page.params.list) : undefined);
	const trading = $derived(tradesAt(page.route.id));
	const farming = $derived(farmAt(page.route.id, page.url.searchParams.get('view')));
	/** The profile that is open. Its pages are in the menu, like one's own. */
	const person = $derived(page.route.id === '/people/[name]/[[view]]' ? (page.data.person as { name: string; shown: Group[] } | undefined) : undefined);
	const views = $derived(person ? viewsOf(person.shown) : []);
	const theirs = $derived(views.find((v) => v.id === page.params.view)?.section);
	const inside = $derived({ theirInventory: theirs === 'inventory', theirProgress: theirs === 'progress', farm: !!farming, trades: !!trading, inventory: list?.section === 'inventory', progress: list?.section === 'progress' });
	const unfolded = $state(untrack(() => ({ ...inside })));
	afterNavigate(({ from }) => {
		open = false;
		if (inside.theirInventory) unfolded.theirInventory = true;
		if (inside.theirProgress) unfolded.theirProgress = true;
		if (from?.route.id === page.route.id && from?.params?.section === page.params.section) return;
		if (inside.trades) unfolded.trades = true;
		if (farming) unfolded.farm = true;
		if (list) unfolded[list.section] = true;
	});
	function toggle() {
		if (phone) return void (open = !open);
		small = !small;
		document.documentElement.dataset.menu = small ? 'small' : 'full';
		try {
			localStorage.setItem('voidstock:menu', small ? 'small' : 'full');
		} catch {
			// lasts until the page closes
		}
	}
	const label = $derived(phone ? (open ? 'Close menu' : 'Open menu') : small ? 'Expand menu' : 'Collapse menu');
</script>

{#snippet item(href: string, icon: IconName, text: string, current: boolean)}
	<a {href} title={small ? text : undefined} aria-current={current ? 'page' : undefined}><Icon name={icon} /><span class="text">{text}</span></a>
{/snippet}

{#snippet profile()}
	{#if person}<div class="sub" role="group" aria-label="Profile of {person.name}">
		{@render item(viewUrl(person.name), 'person', person.name, !page.params.view)}
		{#snippet pages(section?: string)}{#each views.filter((v) => v.section === section) as v (v.id)}{@render item(viewUrl(person.name, v.id), v.icon, v.name, page.params.view === v.id)}{/each}{/snippet}
		{@render pages()}
		{#each SECTIONS as s (s.id)}
			{#snippet lists()}{@render pages(s.id)}{/snippet}
			{#if views.some((v) => v.section === s.id)}{@render fold(s.id === 'inventory' ? 'theirInventory' : 'theirProgress', s.icon, s.name, lists)}{/if}
		{/each}
	</div>{/if}
{/snippet}

{#snippet fold(id: keyof typeof unfolded, icon: IconName, text: string, items: Snippet)}
	<button type="button" class={['fold', { within: inside[id] && !unfolded[id] }]} title={small ? text : undefined} aria-expanded={unfolded[id]} aria-controls="menu-{id}" onclick={() => (unfolded[id] = !unfolded[id])}><Icon name={icon} /><span class="text">{text}</span><span class={['turn', { unfolded: unfolded[id] }]}><Icon name="chevron" /></span></button>
	<div class="sub" id="menu-{id}" role="group" aria-label={text} hidden={!unfolded[id]}>{@render items()}</div>
{/snippet}

<!-- At the end of the menu, as in most apps. On phones it is in the top bar, because the menu is closed there. -->
{#snippet account()}
	{const label = $derived(!data.signedIn ? 'Log in' : data.userName ? `Account: ${data.userName}` : 'Account')}
	<a class="account" href={resolve('/account')} title={label} aria-label={label} aria-current={page.route.id === '/account' ? 'page' : undefined}>
		<Icon name="person" /><span class="text">{data.signedIn ? (data.userName ?? 'Account') : 'Log in'}</span>
	</a>
{/snippet}

<div class={['shell', { open }]}>
	<header>
		<div class="top">
			<a class="brand" href={resolve('/')} title="Voidstock"><Logo /><span class="text">Voidstock</span></a>
			<div class="on-phone">{@render account()}</div>
			<IconButton type="button" class="quiet" icon={phone ? (open ? 'cross' : 'bars') : 'menu'} {label} aria-expanded={phone ? open : !small} aria-controls="menu" onclick={toggle} />
		</div>
		<div class="menu" id="menu">
			<nav aria-label="Pages">
				{@render item(resolve('/'), 'home', 'Overview', page.route.id === '/')}
				{#if data.signedIn}
					{@render item(resolve('/open'), 'relic', 'Open a relic', page.route.id === '/open')}
					{#snippet trades()}{#each TRADES as t (t.id)}{@render item(tradesUrl(t.id), t.icon, t.name, trading === t.id)}{/each}{/snippet}
					{@render fold('trades', 'swap', 'Trades', trades)}
					{@render item(resolve('/baro'), 'bag', 'Baro Ki’Teer', page.route.id === '/baro')}
					{@render item(resolve('/rivens'), 'riven', 'Rivens', page.route.id === '/rivens')}
					{@render item(resolve('/people'), 'people', 'People', page.route.id === '/people')}
					{@render profile()}
					{#snippet farm()}{#each FARM as f (f.id)}{@render item(farmUrl(f.id), f.icon, f.name, farming === f.id)}{/each}{/snippet}
					{@render fold('farm', 'target', 'Farming', farm)}
					{#each SECTIONS as s (s.id)}
						{#snippet lists()}{#each listsOf(s.id) as l (l.id)}{@render item(listUrl(l.id), l.icon, l.name, list?.id === l.id)}{/each}{/snippet}
						{@render fold(s.id, s.icon, s.name, lists)}
					{/each}
				{:else}{@render profile()}{/if}
			</nav>
			<div class="foot"><div class="on-desktop">{@render account()}</div><ThemeButton /></div>
		</div>
	</header>
	<div class="page">
		<main>{@render children()}</main>
		<footer>
			<p><a href="/" data-sveltekit-reload>junegob.eu</a> <a href="/privacy.html" data-sveltekit-reload>Privacy</a> <a href="/terms.html" data-sveltekit-reload>Terms</a> <a href="https://github.com/junegob/voidstock">Source</a></p>
			<p>Unofficial, not affiliated with Digital Extremes. Warframe © Digital Extremes. Data: warframe.market, WFCD, Warframe Wiki.</p>
		</footer>
	</div>
</div>

<style>
	.shell { display: grid; grid-template-columns: 236px minmax(0, 1fr); min-height: 100vh; min-height: 100dvh; }
	header { position: sticky; top: 0; z-index: 4; display: flex; flex-direction: column; gap: 18px; height: 100vh; height: 100dvh; padding: 16px 12px 12px; background: var(--panel); border-right: 1px solid var(--line); }
	.top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.brand { display: flex; align-items: center; gap: 10px; padding-left: 8px; color: inherit; font-size: 17px; font-weight: 700; text-decoration: none; white-space: nowrap; }
	.menu { flex: 1; display: flex; flex-direction: column; min-height: 0; }
	nav { flex: 1; display: grid; align-content: start; gap: 2px; overflow-y: auto; }
	nav :is(a, .fold) { display: flex; align-items: center; gap: 12px; min-height: 40px; padding: 6px 10px; border-radius: 8px; color: var(--muted); font-weight: 600; text-decoration: none; }
	.fold { justify-content: flex-start; width: 100%; background: none; border: 0; }
	nav :is(a, .fold):hover { background: var(--raised); color: var(--text); }
	nav :is(a[aria-current], .within) { background: var(--tint); color: var(--text); }
	nav :is(a[aria-current], .within) > :global(svg) { color: var(--accent); }
	nav :is(a, .fold) > :global(svg) { width: 22px; }
	.turn { margin-left: auto; rotate: -90deg; }
	.turn.unfolded { rotate: 0deg; }
	.turn :global(svg) { width: 16px; }
	.sub:not([hidden]) { display: grid; gap: 2px; padding-left: 22px; }
	nav .sub :is(a, .fold) { min-height: 36px; font-size: 14px; }
	nav .sub :is(a, .fold) > :global(svg) { width: 18px; }
	nav .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.foot { display: flex; align-items: center; gap: 4px; padding-top: 8px; }
	.on-desktop { flex: 1; min-width: 0; }
	.on-phone { display: none; }
	.account { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 4px 10px 4px 7px; border-radius: 8px; color: var(--muted); font-weight: 600; text-decoration: none; }
	.account:hover { background: var(--raised); color: var(--text); }
	.account[aria-current] { background: var(--tint); color: var(--text); }
	.account :global(svg) { width: 22px; }
	.account .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.page { display: flex; flex-direction: column; min-width: 0; padding: 26px 32px 0; }
	main { flex: 1; width: 100%; }
	footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 24px; margin-top: 36px; padding-bottom: 16px; font-size: 11px; color: var(--muted); }
	/* At the right edge of the window, also when it needs a line of its own. */
	footer p:last-child { margin-left: auto; text-align: right; }
	footer p:first-child { display: flex; flex-wrap: wrap; gap: 4px 16px; }
	footer a { color: inherit; }

	@media (min-width: 801px) {
		:global([data-menu='small']) .shell { grid-template-columns: 66px minmax(0, 1fr); }
		:global([data-menu='small']) .text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		:global([data-menu='small']) :is(.top, .foot) { flex-direction: column; }
		:global([data-menu='small']) .sub { padding-left: 0; }
		/* There is no room for a scrollbar. It still scrolls. */
		:global([data-menu='small']) nav { scrollbar-width: none; }
		:global([data-menu='small']) nav :is(a, .fold) { justify-content: center; padding-inline: 0; }
		:global([data-menu='small']) .turn { display: none; }
		:global([data-menu='small']) .on-desktop { flex: none; }
		:global([data-menu='small']) .account { padding: 6px; }
		:global([data-menu='small']) .brand { padding: 7px 0; }
	}
	@media (max-width: 800px) {
		.shell { display: block; }
		header { height: auto; max-height: 100dvh; gap: 0; padding: 8px 14px; border-right: 0; border-bottom: 1px solid var(--line); }
		.brand { padding: 0; margin-right: auto; }
		.on-desktop { display: none; }
		.on-phone { display: block; min-width: 0; }
		.on-phone .account { min-height: 44px; max-width: 45vw; }
		.menu { display: none; padding-top: 8px; }
		.open .menu { display: flex; }
		nav :is(a, .fold), nav .sub :is(a, .fold) { min-height: 44px; }
		.page { min-height: calc(100dvh - 57px); padding: 18px 14px 0; }
		footer p:last-child { margin-left: 0; text-align: left; }
	}
</style>
