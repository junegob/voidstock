<script lang="ts">
	// The lists of Inventory and Progress. With `look` they show those of somebody else, and nothing can be changed.
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Saver, send } from '#lib/client.svelte.ts';
	import HeroFigure from './HeroFigure.svelte';
	import ExtraCard from './ExtraCard.svelte';
	import Estimate from './Estimate.svelte';
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import NoData from './NoData.svelte';
	import PageTitle from './PageTitle.svelte';
	import Picture from './Picture.svelte';
	import RelicGem from './RelicGem.svelte';
	import RelicGroups from './RelicGroups.svelte';
	import StarChart from './StarChart.svelte';
	import TextBox from './TextBox.svelte';
	import { fitsTab, keyOf, rankedName, ranksOf } from '#lib/items.ts';
	import { HELMINTH_ABILITY } from '#lib/helminth.ts';
	import { EXTRA_LISTS, LISTS, SECTIONS, tabOf, tabsOf, type ListId } from '#lib/lists.ts';
	import { bySection, chartPoints, HIGHEST_RANK, INTRINSICS, pieceName } from '#lib/mastery.ts';
	import type { ListData } from '#lib/server/lists.ts';
	import { completion, isCrafted, type Counts, type ProgressMap } from '#lib/stock.ts';
	interface Buildable { ref: string; name: string; kind: string; parts: { id: string; name: string; n: number; other?: boolean }[] }
	let { data, step, look }: { data: ListData; step: ListId; look?: { name: string; url: (id?: ListId) => string; /** Whether their progress is shown. */ progress: boolean } } = $props();

	// The page works on its own copy, so that every tap shows at once.
	const parts = $state<Counts>(untrack(() => ({ ...data.parts })));
	const gear = $state<Counts>(untrack(() => ({ ...data.gear })));
	const ranks = $state<Counts>(untrack(() => ({ ...data.ranks })));
	const missions = $state<Counts>(untrack(() => ({ ...data.done })));
	const chart = $derived(chartPoints(data.missions, missions));
	const images = $derived(new Map(data.items.map((i) => [i.ref, i.image])));
	const marked = $derived(data.missions.reduce((n, m) => n + (missions[m.id] ?? 0), 0));
	const relics = $state<Counts>(untrack(() => ({ ...data.relics })));
	const progress = $state<ProgressMap>(untrack(() => structuredClone($state.snapshot(data.progress))));
	const saver = new Saver();
	const list = $derived(LISTS.find((l) => l.id === step)!);
	const section = $derived(SECTIONS.find((s) => s.id === list.section)!);
	const FILTERS = {
		primes: [['all', 'Everything'], ['missing', 'Missing parts'], ['complete', 'Complete'], ['open', 'Not crafted']],
		blueprints: [['open', 'Not crafted'], ['missing', 'Missing parts'], ['complete', 'Complete'], ['all', 'Everything']],
		mastered: [['all', 'Everything'], ['open', 'To do'], ['crafted', 'Crafted'], ['done', 'Done']],
		ranks: [['all', 'Everything']],
		missions: [['all', 'Everything'], ['open', 'To do'], ['steel', 'Steel Path to do']],
		helminth: [['all', 'Everything'], ['open', 'To do'], ['done', 'Done']],
		mods: [['owned', 'Owned'], ['all', 'Everything']],
		arcanes: [['owned', 'Owned'], ['all', 'Everything']],
		relics: [['owned', 'Owned'], ['all', 'Everything'], ['missing', 'Not owned'], ['current', 'Not vaulted']]
	} as const;
	/** Whatever was entered stays in reach, also at a rank that is not offered. */
	const ranksFor = (x: { id: string; max: number; arcane?: boolean; charges?: boolean }) => Array.from({ length: x.max + 1 }, (_, r) => r).filter((r) => ranksOf(x).includes(r) || data.parts[keyOf(x.id, r)]);
	const chargesAt = (x: { max: number }, rank: number) => (x.max - rank === 1 ? '1 charge' : `${x.max - rank} charges`);
	const has = (kind: string) => data.extras.some((x) => x.kind === kind && ranksFor(x).some((r) => data.parts[keyOf(x.id, r)]));
	// Every list keeps its own tab and filter.
	const filters = $state<Record<ListId, string>>(untrack(() => ({ primes: look ? 'owned' : 'all', blueprints: look ? 'owned' : 'open', mastered: 'all', ranks: 'all', missions: 'all', helminth: 'all', mods: look || has('Mods') ? 'owned' : 'all', arcanes: look || has('Arcanes') ? 'owned' : 'all', relics: look || Object.values(data.relics).some((n) => n > 0) ? 'owned' : 'all' })));
	/** Of somebody else, what they have is what matters. */
	const choices = $derived.by((): [string, string][] => {
		const all = FILTERS[step].map(([id, name]): [string, string] => [id, name]);
		return !look || (step !== 'primes' && step !== 'blueprints') ? all : [['owned', 'Owned'], ...all.filter(([id]) => id !== 'open' || look.progress)];
	});
	const filter = $derived(filters[step]);
	const chosen = $state<Partial<Record<ListId, string>>>({});
	let search = $state('');
	let field = $state<HTMLInputElement>();
	let grid = $state<HTMLElement>();

	type Counted = 'parts' | 'relics' | 'gear' | 'ranks' | 'missions';
	type Kind = Counted | 'progress';
	const counts = { parts, relics, gear, ranks, missions };
	const most = (kind: Counted, key: string) => (kind === 'ranks' ? HIGHEST_RANK : 99_999);
	type Change = { kind: Kind; key: string; to: unknown };
	let history = $state.raw<{ what: string; back: Change[] }[]>([]);
	let said = $state('');
	const read = (c: { kind: Kind; key: string }) => (c.kind === 'progress' ? { crafted: false, mastered: false, goal: false, helminth: false, maxed: false, ...progress[c.key] } : (counts[c.kind][c.key] ?? 0));
	function write(changes: Change[]) {
		for (const c of changes) {
			if (c.kind === 'progress') progress[c.key] = c.to as object;
			else counts[c.kind][c.key] = c.to as number;
			saver.set(c.kind, c.key, c.to);
		}
	}
	function change(what: string, changes: Change[]) {
		history = [...history.slice(-199), { what, back: changes.map((c) => ({ ...c, to: read(c) })) }];
		write(changes);
		said = what;
	}
	function undo() {
		const last = history.at(-1);
		if (!last) return;
		history = history.slice(0, -1);
		write(last.back);
		said = `Undone: ${last.what}`;
	}
	const add = (kind: Counted, key: string, name: string, by: number) => {
		const n = (read({ kind, key }) as number) + by;
		if (n >= 0 && n <= most(kind, key)) change(`${name}: ${n}`, [{ kind, key, to: n }]);
	};
	function typed(kind: Counted, key: string, name: string, e: Event & { currentTarget: HTMLInputElement }) {
		const old = read({ kind, key }) as number;
		const n = Math.min(most(kind, key), Math.max(0, Math.round(Number(e.currentTarget.value)) || 0));
		e.currentTarget.value = n ? String(n) : '';
		if (n !== old) change(`${name}: ${n}`, [{ kind, key, to: n }]);
	}
	function entered(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (e.key !== 'Enter') return;
		e.preventDefault(); // or the key would tap the button that gets the focus
		e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-tap]')?.focus();
	}
	const fullSet = (p: Buildable, kind: 'parts' | 'gear') => change(`${p.name}: one full set`, p.parts.map((x) => ({ kind, key: x.id, to: (counts[kind][x.id] ?? 0) + x.n })));
	const flag = (ref: string, name: string, which: 'crafted' | 'mastered' | 'helminth' | 'maxed') => {
		const now = read({ kind: 'progress', key: ref }) as Record<string, boolean>;
		change(`${name}: ${now[which] ? 'not ' : ''}${which === 'helminth' ? 'given to the Helminth' : which === 'maxed' ? 'at rank 40' : which}`, [{ kind: 'progress', key: ref, to: { ...now, [which]: !now[which], ...(which === 'mastered' && now.mastered && { maxed: false }) } }]);
	};

	// Filters look at how things were when they were chosen. Otherwise whatever is tapped would vanish and the rest would move under the finger.
	const copy = () => ({ parts: { ...parts }, gear: { ...gear }, relics: { ...relics }, ranks: { ...ranks }, missions: { ...missions }, progress: $state.snapshot(progress) as ProgressMap });
	let before = $state.raw(copy());
	function choose(to: string) {
		filters[step] = to;
		before = copy();
	}
	const words = $derived(search.toLowerCase().split(/\s+/).filter(Boolean));
	const ALL = 'All';
	const extraList = $derived(EXTRA_LISTS[step]);
	const extras = $derived(data.extras.filter((x) => x.kind === extraList?.kind));
	const tabs = $derived.by(() => {
		if (step === 'ranks' || step === 'missions' || step === 'helminth') return [];
		// Of somebody else, only the tabs with something in them.
		const only = !!look && filter === 'owned';
		// All of them come first, as in the game.
		if (extraList) return [ALL, ...extraList.tabs.filter((t) => extras.some((x) => fitsTab(x.type, t) && (!only || holds(x, parts))))];
		const found = step === 'relics' ? [...new Set(data.relicNames.filter((r) => !only || relics[r.name]).map((r) => r.name.split(' ')[0]))] : tabsOf((step === 'primes' ? data.primes.filter((p) => !only || completion(p, parts).have) : step === 'blueprints' ? data.blueprints.filter((p) => !only || completion(p, gear).have) : data.items).map((i) => i.kind));
		return found.length > 1 ? [...found, ALL] : [];
	});
	/** Searching goes through the whole list, whatever tab is open. */
	const tab = $derived(words.length || !tabs.length ? ALL : tabs.includes(chosen[step] ?? '') ? chosen[step]! : tabs[0]);
	function openTab(to: string) {
		shownMost = FEW;
		chosen[step] = to;
		search = '';
		before = copy();
		scrollTo({ top: 0 });
	}
	const inTab = (kind: string) => tab === ALL || tabOf(kind) === tab;
	function setFits(p: Buildable, kind: 'parts' | 'gear') {
		const c = completion(p, before[kind]);
		return inTab(p.kind) && (filter === 'all' || (filter === 'owned' ? c.have > 0 : filter === 'missing' ? c.have > 0 && c.have < c.need : filter === 'complete' ? c.sets > 0 : !isCrafted(before.progress[p.ref])));
	}
	function itemFits(ref: string, which: 'mastered' | 'helminth') {
		const p = before.progress[ref];
		return filter === 'all' || (filter === 'crafted' ? !!p?.crafted && !p.mastered : (filter === 'done') === !!p?.[which]);
	}
	const relicFits = (r: { name: string; vaulted: boolean }) => (tab === ALL || r.name.startsWith(tab + ' ')) && (filter === 'all' || (filter === 'current' ? !r.vaulted : filter === 'missing' ? !before.relics[r.name]
		// Searching among the owned ones finds the others too, because that is how a new one is added.
		: (!look && words.length > 0) || !!before.relics[r.name] || !!relics[r.name]));
	const none = $derived(look ? 'Nothing entered yet.' : 'None of these yet.');
	const nothing = $derived(!search && look && filter === 'owned' ? none : search ? `Nothing matches “${search}”${filter === 'all' || filter === 'owned' ? '' : ' with this filter'}.` : 'Nothing here. Try another filter.');

	const fits = (name: string) => { const n = name.toLowerCase(); return words.every((w) => n.includes(w)); };
	const shownPrimes = $derived(data.primes.filter((p) => setFits(p, 'parts') && (fits(p.name) || p.parts.some((x) => fits(x.name)))));
	const shownGear = $derived(step === 'blueprints' ? data.blueprints.filter((p) => setFits(p, 'gear') && (fits(p.name) || p.parts.some((x) => fits(pieceName(p.name, x))))) : []);
	const gearKinds = $derived([...new Set(shownGear.map((i) => i.kind))].sort(bySection));
	const shownItems = $derived(step === 'mastered' ? data.items.filter((i) => inTab(i.kind) && itemFits(i.ref, 'mastered') && fits(i.name)) : []);
	const kinds = $derived([...new Set(shownItems.map((i) => i.kind))].sort(bySection));
	const feedable = $derived(data.items.filter((i) => i.helminth).map((i) => ({ ...i, ability: HELMINTH_ABILITY[i.name] })).sort((a, b) => (a.ability ?? a.name).localeCompare(b.ability ?? b.name)));
	const fed = $derived(feedable.filter((i) => progress[i.ref]?.helminth).length);
	const shownRelics = $derived(step === 'relics' ? data.relicNames.filter((r) => relicFits(r) && fits(r.name)) : []);
	const ORDERS = [['rarity', 'Rarity'], ['name', 'A to Z']] as const;
	let order = $state<(typeof ORDERS)[number][0]>('rarity');
	const FEW = 60;
	let shownMost = $state(FEW);
	const holds = (x: { id: string; max: number; arcane?: boolean; charges?: boolean }, counts: Counts) => ranksFor(x).some((r) => counts[keyOf(x.id, r)] > 0);
	const extrasFitting = $derived(extraList ? extras.filter((x) => (tab === ALL || fitsTab(x.type, tab)) && fits(x.name) && (filter === 'all' || (!look && words.length > 0) || holds(x, before.parts) || holds(x, parts))) : []);
	// They come by rarity.
	const extrasFound = $derived(order === 'name' ? extrasFitting.toSorted((a, b) => a.name.localeCompare(b.name)) : extrasFitting);
	const missionFits = (m: (typeof data.missions)[number]) => fits(`${m.name} ${m.planet} ${m.type}`) && (filter === 'all' || (before.missions[m.id] ?? 0) < (filter === 'open' ? 1 : 2));
	const total = $derived(Object.values(parts).reduce((a, b) => a + b, 0));

	const targets = () => [...(grid?.querySelectorAll<HTMLElement>('[data-tap]') ?? [])];
	function keys(e: KeyboardEvent) {
		const typing = e.target === field;
		if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !(typing && search)) { e.preventDefault(); return undo(); }
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === '/' && !typing) { e.preventDefault(); field?.focus(); return field?.select(); }
		if (typing) {
			if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); targets()[0]?.focus(); }
			if (e.key === 'Escape') search = '';
			return;
		}
		const here = document.activeElement as HTMLElement | null;
		if (!here?.dataset.tap) return;
		if (e.key === 'Backspace' || e.key === '-') { e.preventDefault(); here.parentElement?.querySelector<HTMLButtonElement>('[data-less]')?.click(); return; }
		// Digits go straight into the count next to it.
		if (/^\d$/.test(e.key)) return here.parentElement?.querySelector<HTMLInputElement>('.count')?.focus();
		if (e.key === '+') { e.preventDefault(); return here.click(); }
		const list = targets();
		const i = list.indexOf(here);
		if (e.key === 'ArrowRight') { e.preventDefault(); list[i + 1]?.focus(); }
		if (e.key === 'ArrowLeft') { e.preventDefault(); list[i - 1]?.focus(); }
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const box = here.getBoundingClientRect();
			const down = e.key === 'ArrowDown';
			// The nearest one in the next row, whatever set it belongs to.
			const next = list.map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => (down ? r.top > box.bottom - 4 : r.bottom < box.top + 4))
				.sort((a, b) => Math.abs(a.r.top - box.top) - Math.abs(b.r.top - box.top) || Math.abs(a.r.left - box.left) - Math.abs(b.r.left - box.left))[0];
			(next?.el ?? (down ? null : field))?.focus();
		}
	}
	async function finish() {
		await saver.flush();
		await send('imported').catch(() => {});
		await goto(resolve('/'), { invalidateAll: true });
	}
	beforeNavigate(({ willUnload, from, to }) => {
		if (!willUnload && to?.route.id === from?.route.id) {
			shownMost = FEW;
			search = '';
			before = copy();
			return;
		}
		// Leaving inside the app: the next page should show what was just tapped.
		if (!willUnload && saver.state !== 'saved' && to) void saver.flush().then(() => invalidateAll());
	});
	onMount(() => {
		const leave = () => void saver.flush(true);
		addEventListener('pagehide', leave);
		return () => removeEventListener('pagehide', leave);
	});
</script>

<svelte:window onkeydown={keys} />

{#snippet flagButton(ref: string, name: string, which: 'mastered' | 'helminth', image: string | null, forty = false, ability = '')}
	{const on = $derived(!!progress[ref]?.[which])}
	{const crafted = $derived(!!progress[ref]?.crafted)}
	<span class={['chip', 'flag', { has: on }]}>
		{#if look}
			<span class="tap"><Picture file={image} size={92} />{#if ability}<span><strong>{ability}</strong>{' '}<small class="of">{name}</small></span>{:else}<span>{name}</span>{/if}{#if on}<span class="won" role="img" aria-label={which === 'mastered' ? 'Mastered' : 'Given to the Helminth'}><Icon name={which === 'mastered' ? 'laurel' : 'check'} /></span>{/if}</span>
			{#if which === 'mastered' && !on && crafted}<span class="less made" role="img" aria-label="Crafted" title="Crafted"><Icon name="hammer" /></span>{/if}
			{#if which === 'mastered' && on && forty && progress[ref]?.maxed}<span class="less forty reached" title="Levelled to rank 40">40</span>{/if}
		{:else}
		<button type="button" data-tap="1" class="tap" aria-pressed={on} onclick={() => flag(ref, name, which)}><Picture file={image} size={92} />{#if ability}<span><strong>{ability}</strong>{' '}<small class="of">{name}</small></span>{:else}<span>{name}</span>{/if}{#if on}<span class="won pop"><Icon name={which === 'mastered' ? 'laurel' : 'check'} /></span>{/if}</button>
		{#if which === 'mastered' && !on}<button type="button" class={['less', { made: crafted }]} aria-pressed={crafted} aria-label="Already crafted: {name}" title="Already crafted" onclick={() => flag(ref, name, 'crafted')}><Icon name="hammer" /></button>{/if}
		{#if which === 'mastered' && on && forty}<button type="button" class={['less', 'forty', { reached: progress[ref]?.maxed }]} aria-pressed={!!progress[ref]?.maxed} aria-label="Rank 40: {name}" title="Levelled to rank 40" onclick={() => flag(ref, name, 'maxed')}>40</button>{/if}
		{/if}
	</span>
{/snippet}

{#snippet rankCounts(x: { id: string; name: string; max: number; arcane?: boolean; charges?: boolean })}
	{const all = $derived(ranksFor(x).map((r) => ({ r, key: keyOf(x.id, r), name: rankedName(x, r), n: parts[keyOf(x.id, r)] ?? 0 })))}
	{#if !look}<div class="ranks"><span aria-hidden="true">{x.charges ? 'Charges' : 'Rank'}</span>{#each all as { r, key, name, n } (r)}<button type="button" data-tap="1" class={{ has: n > 0 }} aria-label="{name}: {n}. Add one" title={x.charges ? `Add a copy with ${chargesAt(x, r)}` : `Add a copy at rank ${r}`} onclick={() => add('parts', key, name, 1)}>{x.charges ? x.max - r : r === x.max && !x.arcane ? 'Max' : r}</button>{/each}</div>{/if}
	{#each all.filter((a) => a.n) as { r, key, name, n } (r)}
		<div class="chip has held">
			<span>{x.charges ? chargesAt(x, r) : `Rank ${r}`}</span>
			{#if look}<b class="count">{n}</b>{:else}<input class="count" type="number" inputmode="numeric" min="0" max={most('parts', key)} value={n} aria-label={name} title="Type how many you have" onfocus={(e) => e.currentTarget.select()} onchange={(e) => typed('parts', key, name, e)} onkeydown={entered} />
			<button type="button" class="less" data-less aria-label="One less: {name}" title="One less" onclick={() => add('parts', key, name, -1)}><Icon name="minus" /></button>{/if}
		</div>
	{/each}
{/snippet}

{#snippet chip(kind: Counted, key: string, name: string, short: string, need: number)}
	{const n = $derived(counts[kind][key] ?? 0)}
	<span class={['chip', { has: n > 0 }]}>
		{#if look}<span class="tap"><span>{short}{#if need > 1}<small>{` ×${need}`}</small>{/if}</span></span>{#if n || kind === 'ranks'}<b class="count">{n}</b>{/if}
		{:else}<button type="button" data-tap="1" class="tap" aria-label="{name}: {n}. Add one" onclick={() => add(kind, key, name, 1)}>
			<span>{short}{#if need > 1}<small>{` ×${need}`}</small>{/if}</span>
		</button>
		{#if n || kind === 'relics' || kind === 'ranks'}<input class="count" type="number" inputmode="numeric" min="0" max={most(kind, key)} placeholder="0" value={n || ''} aria-label={name} title={kind === 'ranks' ? 'Type your rank' : 'Type how many you have'} onfocus={(e) => e.currentTarget.select()} onchange={(e) => typed(kind, key, name, e)} onkeydown={entered} />{/if}
		{#if n}<button type="button" class="less" data-less aria-label="One less: {name}" title="One less" onclick={() => add(kind, key, name, -1)}><Icon name="minus" /></button>{/if}{/if}
		{#if kind === 'ranks'}<span class="pips" aria-hidden="true">{#each { length: HIGHEST_RANK }, i}<i class={{ full: i < n }}></i>{/each}</span>{/if}
	</span>
{/snippet}

{#snippet card(p: Buildable, kind: 'parts' | 'gear', image: string | null)}
	{const c = $derived(completion(p, counts[kind]))}
	{const crafted = $derived(!!progress[p.ref]?.crafted || !!progress[p.ref]?.mastered)}
	<li class={['card', { complete: c.sets }]}>
		<div class="title">
			{#if image}<Picture file={image} size={52} />{/if}
			<h2>{p.name}{#if c.sets}<small class="badge accent">{c.sets} {c.sets === 1 ? 'set' : 'sets'}</small>{/if}</h2>
			{#if look}{#if crafted}<span class="less made" role="img" aria-label="Crafted" title="Crafted"><Icon name="hammer" /></span>{/if}
			{:else}<IconButton type="button" class="quiet" icon="layers" label="Add a full set of {p.name}" onclick={() => fullSet(p, kind)} />
			<button type="button" class={['icon', crafted ? 'on' : 'quiet']} aria-pressed={crafted} disabled={progress[p.ref]?.mastered} aria-label="Already crafted: {p.name}" title={progress[p.ref]?.mastered ? 'Mastered, so it was crafted' : 'Already crafted'} onclick={() => flag(p.ref, p.name, 'crafted')}><Icon name="hammer" /></button>{/if}
		</div>
		<div class="bar"><i style="width: {c.sets ? 100 : Math.round((c.have / c.need) * 100)}%"></i></div>
		<div class="chips">{#each p.parts as x (x.id)}{@render chip(kind, x.id, kind === 'gear' ? pieceName(p.name, x) : x.name, 'short' in x ? String(x.short) : x.name, x.n)}{/each}</div>
	</li>
{/snippet}

<div class="bar-top">
	<div class="head">
		<PageTitle section={look?.name ?? section.name} href={look?.url()} name={list.name} />
		{#if !look}<div class="tools">
			<span class="small" role="status">{saver.state === 'saved' ? 'Saved' : saver.state === 'saving' ? 'Saving' : `${saver.problem} Trying again`}</span>
			<IconButton type="button" icon="undo" label={history.length ? `Undo: ${history.at(-1)!.what}` : 'Nothing to undo'} disabled={!history.length} onclick={undo} />
			{#if !data.imported}<button type="button" onclick={finish}>{step === 'primes' && !total ? 'Skip' : 'Finish'}</button>{/if}
		</div>{/if}
	</div>
	{#if data.primes.length && step !== 'ranks'}
		<div class="controls">
			{#if tabs.length}<div class="segments" role="group" aria-label={step === 'relics' ? 'Era' : 'Type'}>{#each tabs as t (t)}<button type="button" aria-pressed={tab === t} onclick={() => openTab(t)}>{#if step === 'relics' && t !== ALL}<RelicGem name={t} size={16} />{/if}{t}</button>{/each}</div>{/if}
			<div class="find">
				<TextBox bind:input={field} bind:value={search} type="search" placeholder="Search" label="Search" autocomplete="off" spellcheck="false" enterkeyhint="search" />
				<select aria-label="Show" value={filter} onchange={(e) => choose(e.currentTarget.value)}>{#each choices as [id, name] (id)}<option value={id}>{name}</option>{/each}</select>
			</div>
		</div>
	{/if}
</div>
<p class="visually-hidden" aria-live="polite">{said}</p>

<div bind:this={grid}>
	{#if !data.primes.length}
		<NoData />
	{:else if step === 'primes'}
		{#if !look}<p class="hint">Tap a part for every copy you have, or type the number. The hammer marks what you crafted, so its spare parts can be sold.</p>{/if}
		<ul class="primes">
			{#each shownPrimes as p (p.id)}
				{@render card(p, 'parts', p.image)}
			{:else}<li class="empty">{nothing}</li>{/each}
		</ul>
	{:else if step === 'blueprints'}
		{#if !look}<p class="hint">Tap every blueprint and part you have. A finished part counts like its blueprint.</p>{/if}
		{#each gearKinds as kind (kind)}
			{const list = $derived(shownGear.filter((i) => i.kind === kind))}
			{#if gearKinds.length > 1 || tab === ALL}<h2 class="kind">{kind}</h2>{/if}
			{#if list.some((p) => p.parts.length > 1)}<ul class="primes">{#each list.filter((p) => p.parts.length > 1) as p (p.ref)}{@render card(p, 'gear', images.get(p.ref) ?? null)}{/each}</ul>{/if}
			<div class={['many', { below: list.some((p) => p.parts.length > 1) }]}>{#each list.filter((p) => p.parts.length === 1) as p (p.ref)}{@render chip('gear', p.parts[0].id, `${p.name} Blueprint`, p.name, 1)}{/each}</div>
		{:else}<p class="empty">{data.blueprints.length ? nothing : 'The list of blueprints is being updated. Try again in a few minutes.'}</p>{/each}
	{:else if extraList}
		<div class="adding">
			<div class="segments" role="group" aria-label="Order">{#each ORDERS as [id, name] (id)}<button type="button" aria-pressed={order === id} onclick={() => { order = id; shownMost = FEW; }}>{name}</button>{/each}</div>
			{#if look}<!-- The menu next to the search does this. -->{:else if filter === 'owned'}<button type="button" class="primary" onclick={() => choose('all')}><Icon name="plus" />Add {step}</button>
			{:else if extras.some((x) => holds(x, parts))}<button type="button" onclick={() => choose('owned')}><Icon name="check" />Show only mine</button>{/if}
		</div>
		<ul class="primes">
			{#each extrasFound.slice(0, shownMost) as x (x.id)}
				<ExtraCard name={x.name} image={x.image} rarity={x.rarity} type={x.type} arcane={!!x.arcane} unlisted={!!x.unlisted} owned={holds(x, parts)}>
					{#if x.max}{@render rankCounts(x)}{:else}{@render chip('parts', x.id, x.name, 'Copies', 1)}{/if}
				</ExtraCard>
			{:else}<li class="empty">{!extras.length ? 'This list is being updated. Try again in a few minutes.' : filter === 'owned' && !search ? none : nothing}</li>{/each}
		</ul>
		{#if extrasFound.length > shownMost}<button type="button" class="more" onclick={() => (shownMost += FEW)}>Show more</button>{/if}
	{:else if step === 'mastered'}
		{#if !look}<p class="hint">Tap what you levelled to the maximum. The hammer marks what is crafted, but not levelled yet.</p>{/if}
		{#if !words.length}<Estimate items={data.items} {progress} {ranks} {chart} short theirs={look?.url} />{/if}
		{#each kinds as kind (kind)}
			{const every = $derived(data.items.filter((i) => i.kind === kind))}
			<h2 class="kind">{kind} <span class="small">{every.filter((i) => progress[i.ref]?.mastered).length} of {every.length}</span></h2>
			<div class="codex">
				{#each shownItems.filter((i) => i.kind === kind) as i (i.ref)}{@render flagButton(i.ref, i.name, 'mastered', i.image, i.forty)}{/each}
			</div>
		{:else}<p class="empty">{nothing}</p>{/each}
	{:else if step === 'ranks'}
		<Estimate items={data.items} {progress} {ranks} {chart} theirs={look?.url} art={data.items.filter((i) => progress[i.ref]?.mastered).flatMap((i) => i.image ?? []).slice(0, 4)} />
		{#each Object.entries(INTRINSICS) as [kind, names] (kind)}
			<h2 class="kind">{kind}</h2>
			<div class="many intrinsics">{#each names as name (name)}{@render chip('ranks', name, `${name} intrinsic`, name, 1)}{/each}</div>
		{/each}
	{:else if step === 'missions'}
		{#if data.missions.length && !words.length}<HeroFigure title="From missions and junctions" amount={chart} unit="points" part={marked / (data.missions.length * 2)} text="{marked.toLocaleString('en')} of {(data.missions.length * 2).toLocaleString('en')} done, counting the Steel Path" />{/if}
		{#if !look}<p class="hint">Tap Normal or Steel Path to mark a whole planet, or open it for single missions. The Origin System's special regions and Railjack give no mastery points.</p>{/if}
		{#if data.missions.length}
			<StarChart missions={data.missions} done={missions} unfold={words.length > 0 || filter !== 'all'} set={look ? undefined : (what, to) => change(what, Object.entries(to).map(([key, n]) => ({ kind: 'missions', key, to: n })))}
				fits={missionFits} />
			{#if !data.missions.some(missionFits)}<p class="empty">{nothing}</p>{/if}
		{:else}<p class="empty">The star chart is being updated. Try again in a few minutes.</p>{/if}
	{:else if step === 'helminth'}
		<p class="hint">{look ? '' : 'Tap every warframe you gave to the Helminth. '}{fed} of {feedable.length} done.</p>
		<div class="codex below">{#each feedable.filter((i) => itemFits(i.ref, 'helminth') && fits(`${i.name} ${i.ability ?? ''}`)) as i (i.ref)}{@render flagButton(i.ref, i.name, 'helminth', i.image, false, i.ability)}{:else}<p class="empty">{feedable.length ? nothing : 'The list of warframes is being updated. Try again in a few minutes.'}</p>{/each}</div>
	{:else}
		{#if !look}<div class="adding">
			<p class="hint">Tap a relic for every copy you have, or type the number. All refinements count together.</p>
			{#if filter === 'owned'}<button type="button" class="primary" onclick={() => choose('all')}><Icon name="plus" />Add relics</button>
			{:else if Object.values(relics).some((n) => n > 0)}<button type="button" onclick={() => choose('owned')}><Icon name="check" />Show only mine</button>{/if}
		</div>{/if}
		<div class="relics">
			<RelicGroups relics={shownRelics} eras={tab === ALL}>{#snippet tile(r, short)}{@render chip('relics', r.name, `${r.name} relic`, short, 1)}{/snippet}</RelicGroups>
			{#if !shownRelics.length}<p class="empty">{filter === 'owned' && !search ? none : nothing}</p>{/if}
		</div>
	{/if}
</div>

<style>
	.bar-top { position: sticky; top: 0; z-index: 3; margin: -26px -4px 12px; padding: 20px 4px 12px; background: var(--bg); }
	.head { margin-bottom: 10px; }
	.head { flex-wrap: nowrap; min-height: 40px; }
	.tools, .controls, .find { display: flex; align-items: center; gap: 10px; }
	.tools { margin: 0; }
	.controls { flex-wrap: wrap; justify-content: space-between; }
	.controls .segments { flex: 0 1 auto; }
	.controls .segments > button { padding-inline: 11px; }
	.find { flex: 1 1 260px; max-width: 420px; }
	.find :global(.text-box) { flex: 1; }
	.find select { flex: none; width: auto; }
	.primes { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px; margin-top: 12px; }
	.primes > li.card { padding: 10px 12px 12px; content-visibility: auto; contain-intrinsic-size: auto 220px; }
	.title { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
	h2 { flex: 1; min-width: 0; font-size: 15px; }
	h2 small { margin-left: 8px; }
	.on { background: var(--tint); color: var(--accent); }
	.on:disabled { opacity: 1; }
	.card .bar { height: 4px; margin-bottom: 10px; }
	.complete { border-color: var(--accent); background: linear-gradient(var(--tint), var(--panel) 80px); }
	.chips { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
	.chip { display: flex; min-width: 0; background: var(--raised); border-radius: 8px; }
	.chip.has { background: var(--tint); }
	.ranks { display: flex; align-items: center; gap: 6px; }
	.ranks span { margin-right: 4px; color: var(--muted); font-size: 13px; }
	.ranks button { flex: 1; min-width: 0; max-width: 56px; min-height: 38px; padding: 0; font-variant-numeric: tabular-nums; }
	.ranks .has { background: var(--accent); color: var(--on-accent); }
	.held { align-items: center; }
	.held span { flex: 1; padding-left: 12px; font-size: 14px; }
	.tap { flex: 1; min-width: 0; justify-content: space-between; padding: 6px 10px; background: none; font-weight: 500; font-size: 14px; white-space: normal; text-align: left; line-height: 1.2; touch-action: manipulation; user-select: none; }
	.tap:hover:not(:disabled) { border-color: transparent; }
	button.tap:active { background: var(--tint); }
	@media (prefers-reduced-motion: no-preference) { .chip { transition: scale 0.12s, background-color 0.15s; } .chip:has(.tap:active) { scale: 0.96; } }
	.count { flex: none; width: 52px; padding: 2px; text-align: center; font-weight: 700; color: var(--accent); background: none; border-color: transparent; appearance: textfield; }
	/* The same places without the buttons, for the lists of somebody else. */
	span.tap { display: flex; align-items: center; min-height: 40px; }
	.flag span.tap { min-height: 0; }
	b.count { align-self: center; line-height: 1.2; }
	.held:has(> b) { min-height: 36px; }
	span.less { display: grid; place-items: center; height: 34px; border-radius: 8px; }
	.count::-webkit-inner-spin-button { display: none; }
	input.count:hover, input.count:focus { background: var(--panel); border-color: var(--edge); }
	.tap strong { font-weight: 600; }
	.of { display: block; margin-top: 2px; font-size: 13px; }
	.tap small { color: var(--muted); }
	.less { flex: none; width: 34px; padding: 0; background: none; color: var(--muted); touch-action: manipulation; }
	.kind { margin: 18px 0 8px; }
	.many { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 6px; }
	.intrinsics { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; }
	.intrinsics .tap { padding-inline: 8px 0; }
	.intrinsics .chip { flex-wrap: wrap; padding: 4px 6px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; }
	.intrinsics .chip.has { border-color: var(--accent); background: linear-gradient(var(--tint), var(--panel)); }
	.pips { display: flex; flex-basis: 100%; gap: 3px; padding: 4px 12px 0; }
	.pips i { flex: 1; height: 6px; background: var(--raised); transform: skewX(-20deg); }
	.pips .full { background: var(--accent); }
	.relics { margin-top: 12px; }
	.adding { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; }
	.adding > button { flex: none; }
	/* A wall of zeros says nothing. */
	.relics .chip:not(:hover, :focus-within) .count::placeholder { color: transparent; }
	.more { display: flex; margin: 14px auto 0; }
	.below { margin-top: 12px; }
	.made { background: var(--tint); color: var(--accent); }
	.forty { font-size: 13px; }
	.reached, .reached:hover:not(:disabled) { background: var(--accent); color: var(--on-accent); }
	/* Like the game's codex: a picture, the name below it, and a laurel on what is mastered. */
	.codex { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; }
	.flag { position: relative; content-visibility: auto; contain-intrinsic-size: auto 148px; border-bottom: 3px solid transparent; overflow: hidden; }
	.flag.has { border-bottom-color: var(--accent); }
	.flag .tap { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 6px; padding: 8px 10px; }
	.flag .tap > :global(:is(img, i)) { align-self: center; margin-top: 4px; }
	.flag .tap > :global(i) { visibility: hidden; }
	.won { position: absolute; top: 7px; right: 7px; color: var(--accent); }
	.won :global(svg) { width: 24px; height: 24px; }
	.flag > .less { position: absolute; top: 4px; right: 4px; min-height: 34px; border-radius: 8px; }
	.flag > .forty { right: auto; left: 4px; }
	.codex .empty { grid-column: 1 / -1; }
	@media (max-width: 800px) {
		.codex { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); }
		.flag .tap { padding-inline: 8px; font-size: 13px; }
		.bar-top { top: 61px; margin: -18px -4px 10px; padding-top: 10px; }
		.controls { flex-flow: column-reverse nowrap; align-items: stretch; }
		.find { flex: none; max-width: none; }
		.primes { grid-template-columns: minmax(0, 1fr); }
		.adding { flex-wrap: wrap; }
		.adding > .hint { flex-basis: 100%; }
		.adding > button { flex: 1; }
	}
</style>
