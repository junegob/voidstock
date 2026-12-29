<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Saver, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { bySection, highestRank, INTRINSICS, MASTERY, pieceName } from '#lib/mastery.ts';
	import { completion, isCrafted, type Counts, type ProgressMap } from '#lib/stock.ts';
	interface Buildable { ref: string; name: string; kind: string; parts: { id: string; name: string; n: number; other?: boolean }[] }
	let { data } = $props();

	// The page works on its own copy, so that every tap shows at once.
	const parts = $state<Counts>(untrack(() => ({ ...data.parts })));
	const gear = $state<Counts>(untrack(() => ({ ...data.gear })));
	const ranks = $state<Counts>(untrack(() => ({ ...data.ranks })));
	const relics = $state<Counts>(untrack(() => ({ ...data.relics })));
	const progress = $state<ProgressMap>(untrack(() => structuredClone($state.snapshot(data.progress))));
	const saver = new Saver();
	const STEPS = [['parts', 'Primes'], ['gear', 'Blueprints'], ['mastery', 'Mastered'], ['helminth', 'Helminth'], ['relics', 'Relics']] as const;
	let step = $state<(typeof STEPS)[number][0]>('parts');
	const FILTERS = {
		parts: [['all', 'All'], ['missing', 'Missing parts'], ['complete', 'Complete'], ['open', 'Not crafted']],
		gear: [['open', 'Not crafted'], ['missing', 'Missing parts'], ['complete', 'Complete'], ['all', 'All']],
		mastery: [['all', 'All'], ['open', 'To do'], ['crafted', 'Crafted'], ['done', 'Done']],
		helminth: [['all', 'All'], ['open', 'To do'], ['done', 'Done']],
		relics: [['all', 'All'], ['owned', 'Owned'], ['missing', 'Not owned'], ['current', 'Not vaulted']]
	} as const;
	let filter = $state<string>('all');
	let type = $state('');
	let search = $state('');
	let field = $state<HTMLInputElement>();
	let grid = $state<HTMLElement>();

	type Counted = 'parts' | 'relics' | 'gear' | 'ranks';
	type Kind = Counted | 'progress';
	const counts = { parts, relics, gear, ranks };
	const most = (kind: Counted, key: string) => (kind === 'ranks' ? highestRank(key) : 99_999);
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
	const copy = () => ({ parts: { ...parts }, gear: { ...gear }, relics: { ...relics }, ranks: { ...ranks }, progress: $state.snapshot(progress) as ProgressMap });
	let before = $state.raw(copy());
	function choose(to: string) {
		filter = to;
		before = copy();
	}
	const types = $derived(step === 'parts' ? [...new Set(data.primes.map((p) => p.kind))].sort() : step === 'gear' ? [...new Set(data.blueprints.map((i) => i.kind))].sort(bySection) : step === 'mastery' ? [...Object.keys(INTRINSICS), ...[...new Set(data.items.map((i) => i.kind))].sort(bySection)] : step === 'relics' ? [...new Set(data.relicNames.map((r) => r.name.split(' ')[0]))] : []);
	function setFits(p: Buildable, kind: 'parts' | 'gear') {
		const c = completion(p, before[kind]);
		return (!type || p.kind === type) && (filter === 'all' || (filter === 'missing' ? c.have > 0 && c.have < c.need : filter === 'complete' ? c.sets > 0 : !isCrafted(before.progress[p.ref])));
	}
	function itemFits(ref: string, which: 'mastered' | 'helminth') {
		const p = before.progress[ref];
		return filter === 'all' || (filter === 'crafted' ? !!p?.crafted && !p.mastered : (filter === 'done') === !!p?.[which]);
	}
	const relicFits = (r: { name: string; vaulted: boolean }) => (!type || r.name.startsWith(type + ' ')) && (filter === 'all' || (filter === 'current' ? !r.vaulted : (filter === 'owned') === !!before.relics[r.name]));
	const nothing = $derived(search ? `Nothing matches “${search}”${filter === 'all' ? '' : ' with this filter'}.` : 'Nothing here. Try another filter.');

	const words = $derived(search.toLowerCase().split(/\s+/).filter(Boolean));
	const fits = (name: string) => { const n = name.toLowerCase(); return words.every((w) => n.includes(w)); };
	const shownPrimes = $derived(data.primes.filter((p) => setFits(p, 'parts') && (fits(p.name) || p.parts.some((x) => fits(x.name)))));
	const shownGear = $derived(step === 'gear' ? data.blueprints.filter((p) => setFits(p, 'gear') && (fits(p.name) || p.parts.some((x) => fits(pieceName(p.name, x))))) : []);
	const gearKinds = $derived([...new Set(shownGear.map((i) => i.kind))].sort(bySection));
	const shownItems = $derived(step === 'mastery' ? data.items.filter((i) => (!type || i.kind === type) && itemFits(i.ref, 'mastered') && fits(i.name)) : []);
	const kinds = $derived([...new Set(shownItems.map((i) => i.kind))].sort(bySection));
	const intrinsics = $derived(step === 'mastery' ? Object.entries(INTRINSICS).map(([kind, list]) => ({ kind, list: list.filter((name) => (!type || type === kind) && fits(`${name} ${kind}`) && (filter === 'all' || (filter !== 'crafted' && (filter === 'done') === (before.ranks[name] ?? 0) >= 10))) })).filter((g) => g.list.length) : []);
	const askRank = $derived(step === 'mastery' && filter === 'all' && !type && fits(MASTERY));
	const feedable = $derived(data.items.filter((i) => i.helminth));
	const fed = $derived(feedable.filter((i) => progress[i.ref]?.helminth).length);
	const shownRelics = $derived(step === 'relics' ? data.relicNames.filter((r) => relicFits(r) && fits(r.name)) : []);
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
	async function go(to: typeof step) {
		step = to;
		search = '';
		type = '';
		choose(FILTERS[to][0][0]);
		await tick();
		scrollTo({ top: 0 });
	}
	async function finish() {
		await saver.flush();
		await send('imported').catch(() => {});
		await goto(resolve('/'), { invalidateAll: true });
	}
	beforeNavigate(({ willUnload, to }) => {
		// Leaving inside the app: the next page should show what was just tapped.
		if (!willUnload && saver.state !== 'saved' && to) void saver.flush().then(() => invalidateAll());
	});
	onMount(() => {
		const leave = () => void saver.flush(true);
		addEventListener('pagehide', leave);
		return () => removeEventListener('pagehide', leave);
	});
</script>

<svelte:head><title>Checklist – Voidstock</title></svelte:head>
<svelte:window onkeydown={keys} />

{#snippet flagButton(ref: string, name: string, which: 'mastered' | 'helminth', forty = false)}
	{const on = $derived(!!progress[ref]?.[which])}
	{const crafted = $derived(!!progress[ref]?.crafted)}
	<span class={['chip', 'flag', { has: on }]}>
		<button type="button" data-tap="1" class="tap" aria-pressed={on} onclick={() => flag(ref, name, which)}><span>{name}</span>{#if on}<Icon name="check" />{/if}</button>
		{#if which === 'mastered' && !on}<button type="button" class={['less', { made: crafted }]} aria-pressed={crafted} aria-label="Already crafted: {name}" title="Already crafted" onclick={() => flag(ref, name, 'crafted')}><Icon name="hammer" /></button>{/if}
		{#if which === 'mastered' && on && forty}<button type="button" class={['less', 'forty', { reached: progress[ref]?.maxed }]} aria-pressed={!!progress[ref]?.maxed} aria-label="Rank 40: {name}" title="Levelled to rank 40" onclick={() => flag(ref, name, 'maxed')}>40</button>{/if}
	</span>
{/snippet}

{#snippet chip(kind: Counted, key: string, name: string, short: string, need: number)}
	{const n = $derived(counts[kind][key] ?? 0)}
	<span class={['chip', { has: n > 0 }]}>
		<button type="button" data-tap="1" class="tap" aria-label="{name}: {n}. Add one" onclick={() => add(kind, key, name, 1)}>
			<span>{short}{#if need > 1}<small>{` ×${need}`}</small>{/if}</span>
		</button>
		{#if n || kind === 'relics' || kind === 'ranks'}<input class="count" type="number" inputmode="numeric" min="0" max={most(kind, key)} placeholder="0" value={n || ''} aria-label={name} title={kind === 'ranks' ? 'Type your rank' : 'Type how many you have'} onfocus={(e) => e.currentTarget.select()} onchange={(e) => typed(kind, key, name, e)} onkeydown={entered} />{/if}
		{#if n}<button type="button" class="less" data-less aria-label="One less: {name}" title="One less" onclick={() => add(kind, key, name, -1)}><Icon name="minus" /></button>{/if}
	</span>
{/snippet}

{#snippet card(p: Buildable, kind: 'parts' | 'gear', image: string | null)}
	{const c = $derived(completion(p, counts[kind]))}
	{const crafted = $derived(!!progress[p.ref]?.crafted || !!progress[p.ref]?.mastered)}
	<li class="card">
		<div class="title">
			{#if kind === 'parts'}<Picture file={image} size={36} />{/if}
			<h2>{p.name}{#if c.sets}<small class="badge accent">{c.sets} {c.sets === 1 ? 'set' : 'sets'}</small>{/if}</h2>
			<IconButton type="button" class="quiet" icon="layers" label="Add a full set of {p.name}" onclick={() => fullSet(p, kind)} />
			<button type="button" class={['icon', crafted ? 'on' : 'quiet']} aria-pressed={crafted} disabled={progress[p.ref]?.mastered} aria-label="Already crafted: {p.name}" title={progress[p.ref]?.mastered ? 'Mastered, so it was crafted' : 'Already crafted'} onclick={() => flag(p.ref, p.name, 'crafted')}><Icon name="hammer" /></button>
		</div>
		<div class="chips">{#each p.parts as x (x.id)}{@render chip(kind, x.id, kind === 'gear' ? pieceName(p.name, x) : x.name, 'short' in x ? String(x.short) : x.name, x.n)}{/each}</div>
	</li>
{/snippet}

<div class="bar-top">
	<div class="head">
		<h1>Checklist</h1>
		<div class="tools">
			<span class="small" role="status">{saver.state === 'saved' ? 'Saved' : saver.state === 'saving' ? 'Saving' : `${saver.problem} Trying again`}</span>
			<button type="button" onclick={finish}>{data.imported ? 'Done' : step === 'parts' && !total ? 'Skip' : 'Finish'}</button>
		</div>
	</div>
	<div class="controls">
		<div class="segments">{#each STEPS as [id, name] (id)}<button type="button" aria-pressed={step === id} onclick={() => go(id)}>{name}</button>{/each}</div>
		<TextBox bind:input={field} bind:value={search} type="search" placeholder="Search" label="Search" autocomplete="off" spellcheck="false" enterkeyhint="search" />
		<IconButton type="button" icon="undo" label={history.length ? `Undo: ${history.at(-1)!.what}` : 'Nothing to undo'} disabled={!history.length} onclick={undo} />
	</div>
</div>
<p class="visually-hidden" aria-live="polite">{said}</p>

{#if data.primes.length}
	<div class="filters">
		<div class="segments" role="group" aria-label="Filter">{#each FILTERS[step] as [id, name] (id)}<button type="button" aria-pressed={filter === id} onclick={() => choose(id)}>{name}</button>{/each}</div>
		{#if types.length}<select aria-label={step === 'relics' ? 'Era' : 'Type'} bind:value={type} onchange={() => choose(filter)}><option value="">{step === 'relics' ? 'All eras' : 'All types'}</option>{#each types as t (t)}<option>{t}</option>{/each}</select>{/if}
	</div>
{/if}
<div bind:this={grid}>
	{#if !data.primes.length}
		<NoData />
	{:else if step === 'parts'}
		<p class="hint">Tap a part for every copy you have, or type the number. Mark what you already crafted, so its spare parts can be sold.</p>
		<ul class="primes">
			{#each shownPrimes as p (p.id)}
				{@render card(p, 'parts', p.image)}
			{:else}<li class="empty">{nothing}</li>{/each}
		</ul>
	{:else if step === 'gear'}
		<p class="hint">Tap every blueprint and part you have of what isn’t prime. A finished part counts like its blueprint.</p>
		{#each gearKinds as kind (kind)}
			{const list = $derived(shownGear.filter((i) => i.kind === kind))}
			<h2 class="kind">{kind}</h2>
			{#if list.some((p) => p.parts.length > 1)}<ul class="primes">{#each list.filter((p) => p.parts.length > 1) as p (p.ref)}{@render card(p, 'gear', null)}{/each}</ul>{/if}
			<div class={['many', { below: list.some((p) => p.parts.length > 1) }]}>{#each list.filter((p) => p.parts.length === 1) as p (p.ref)}{@render chip('gear', p.parts[0].id, `${p.name} Blueprint`, p.name, 1)}{/each}</div>
		{:else}<p class="empty">{data.blueprints.length ? nothing : 'The list of blueprints is being updated. Try again in a few minutes.'}</p>{/each}
	{:else if step === 'mastery'}
		<p class="hint">Tap everything you levelled to the maximum. Use the hammer for what you crafted but did not level yet, and 40 for what you levelled that far.</p>
		{#if askRank}
			<h2 class="kind">{MASTERY}</h2>
			<div class="many">{@render chip('ranks', MASTERY, MASTERY, (ranks[MASTERY] ?? 0) > 30 ? `Legendary ${ranks[MASTERY] - 30}` : 'Your rank', 1)}</div>
			<p class="hint after">After 30, keep counting: Legendary 1 is 31, Legendary 2 is 32. Suggestions then know what you can use.</p>
		{/if}
		{#each intrinsics as g (g.kind)}
			<h2 class="kind">{g.kind}</h2>
			<div class="many">{#each g.list as name (name)}{@render chip('ranks', name, `${name} intrinsic`, name, 1)}{/each}</div>
		{/each}
		{#each kinds as kind (kind)}
			<h2 class="kind">{kind}</h2>
			<div class="many">
				{#each shownItems.filter((i) => i.kind === kind) as i (i.ref)}{@render flagButton(i.ref, i.name, 'mastered', i.forty)}{/each}
			</div>
		{/each}
		{#if !kinds.length && !intrinsics.length && !askRank}<p class="empty">{nothing}</p>{/if}
	{:else if step === 'helminth'}
		<p class="hint">Tap every warframe you gave to the Helminth. {fed} of {feedable.length} done.</p>
		<div class="many below">{#each feedable.filter((i) => itemFits(i.ref, 'helminth') && fits(i.name)) as i (i.ref)}{@render flagButton(i.ref, i.name, 'helminth')}{:else}<p class="empty">{feedable.length ? nothing : 'The list of warframes is being updated. Try again in a few minutes.'}</p>{/each}</div>
	{:else}
		<p class="hint">Tap a relic for every copy you have, or type the number. All refinements count together.</p>
		<div class="many below">{#each shownRelics as r (r.name)}{@render chip('relics', r.name, `${r.name} relic`, r.name, 1)}{:else}<p class="empty">{nothing}</p>{/each}</div>
	{/if}
</div>

<style>
	.bar-top { position: sticky; top: 0; z-index: 3; margin: -26px -4px 12px; padding: 20px 4px 12px; background: var(--bg); }
	.head { margin-bottom: 10px; }
	.tools, .controls { display: flex; align-items: center; gap: 10px; }
	.controls :global(.text-box) { flex: 1; min-width: 0; max-width: 360px; }
	.controls .segments { flex: none; }
	.primes { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px; margin-top: 12px; }
	.primes > li.card { padding: 10px 12px 12px; content-visibility: auto; contain-intrinsic-size: auto 190px; }
	.title { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
	h2 { flex: 1; min-width: 0; font-size: 15px; }
	h2 small { margin-left: 8px; }
	.on { background: var(--tint); color: var(--accent); }
	.on:disabled { opacity: 1; }
	.chips { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
	.chip { display: flex; min-width: 0; background: var(--raised); border-radius: 8px; }
	.chip.has { background: var(--tint); }
	.tap { flex: 1; min-width: 0; justify-content: space-between; padding: 6px 10px; background: none; font-weight: 500; font-size: 14px; white-space: normal; text-align: left; line-height: 1.2; touch-action: manipulation; user-select: none; }
	.tap:hover:not(:disabled) { border-color: transparent; }
	.tap:active { background: var(--tint); }
	.count { flex: none; width: 52px; padding: 2px; text-align: center; font-weight: 700; color: var(--accent); background: none; border-color: transparent; appearance: textfield; }
	.count::-webkit-inner-spin-button { display: none; }
	.count:hover, .count:focus { background: var(--panel); border-color: var(--edge); }
	.tap small { color: var(--muted); }
	.less { flex: none; width: 34px; padding: 0; background: none; color: var(--muted); touch-action: manipulation; }
	.kind { margin: 18px 0 8px; }
	.many { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 6px; }
	@media (max-width: 420px) { .controls .segments > button { font-size: 13px; } }
	.below { margin-top: 12px; }
	.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 10px; }
	.filters select { width: auto; flex: 1 1 140px; max-width: 360px; }
	.made { background: var(--tint); color: var(--accent); }
	.forty { font-size: 13px; }
	.reached, .reached:hover:not(:disabled) { background: var(--accent); color: var(--on-accent); }
	.after { margin-top: 6px; }
	.flag { content-visibility: auto; contain-intrinsic-size: auto 44px; }
	.many .empty { grid-column: 1 / -1; }
	@media (max-width: 800px) {
		.bar-top { top: 61px; margin: -18px -4px 10px; padding-top: 10px; }
		.controls { flex-wrap: wrap; }
		.controls .segments { width: 100%; }
		.controls .segments > button { flex: 1; }
		.controls .segments > button { padding-inline: 4px; }
		.controls :global(.text-box) { max-width: none; }
		.primes { grid-template-columns: minmax(0, 1fr); }
	}
</style>
