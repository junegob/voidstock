<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Saver, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import { bySection } from '#lib/mastery.ts';
	import { completion, type Counts, type ProgressMap } from '#lib/stock.ts';
	import type { Prime } from '#lib/types.ts';
	let { data } = $props();

	// The page works on its own copy, so that every tap shows at once.
	const parts = $state<Counts>(untrack(() => ({ ...data.parts })));
	const relics = $state<Counts>(untrack(() => ({ ...data.relics })));
	const progress = $state<ProgressMap>(untrack(() => structuredClone($state.snapshot(data.progress))));
	const saver = new Saver();
	const STEPS = [['parts', 'Parts'], ['mastery', 'Mastered'], ['helminth', 'Helminth'], ['relics', 'Relics']] as const;
	let step = $state<(typeof STEPS)[number][0]>('parts');
	let search = $state('');
	let field = $state<HTMLInputElement>();
	let grid = $state<HTMLElement>();

	type Kind = 'parts' | 'relics' | 'progress';
	type Change = { kind: Kind; key: string; to: unknown };
	let history = $state.raw<{ what: string; back: Change[] }[]>([]);
	let said = $state('');
	const read = (c: { kind: Kind; key: string }) => (c.kind === 'progress' ? { crafted: false, mastered: false, goal: false, helminth: false, ...progress[c.key] } : ((c.kind === 'parts' ? parts : relics)[c.key] ?? 0));
	function write(changes: Change[]) {
		for (const c of changes) {
			if (c.kind === 'progress') progress[c.key] = c.to as object;
			else (c.kind === 'parts' ? parts : relics)[c.key] = c.to as number;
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
	const add = (kind: 'parts' | 'relics', key: string, name: string, by: number) => {
		const n = (read({ kind, key }) as number) + by;
		if (n >= 0 && n <= 99_999) change(`${name}: ${n}`, [{ kind, key, to: n }]);
	};
	const fullSet = (p: Prime) => change(`${p.name}: one full set`, p.parts.map((x) => ({ kind: 'parts', key: x.id, to: (parts[x.id] ?? 0) + x.n })));
	const flag = (ref: string, name: string, which: 'crafted' | 'mastered' | 'helminth') => {
		const now = read({ kind: 'progress', key: ref }) as Record<string, boolean>;
		change(`${name}: ${now[which] ? 'not ' : ''}${which === 'helminth' ? 'given to the Helminth' : which}`, [{ kind: 'progress', key: ref, to: { ...now, [which]: !now[which] } }]);
	};

	const words = $derived(search.toLowerCase().split(/\s+/).filter(Boolean));
	const fits = (name: string) => { const n = name.toLowerCase(); return words.every((w) => n.includes(w)); };
	const shownPrimes = $derived(data.primes.filter((p) => fits(p.name) || p.parts.some((x) => fits(x.name))));
	const shownItems = $derived(step === 'mastery' ? data.items.filter((i) => fits(i.name)) : []);
	const kinds = $derived([...new Set(shownItems.map((i) => i.kind))].sort(bySection));
	const feedable = $derived(data.items.filter((i) => i.helminth));
	const fed = $derived(feedable.filter((i) => progress[i.ref]?.helminth).length);
	const shownRelics = $derived(step === 'relics' ? data.relicNames.filter((r) => fits(r.name)) : []);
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

{#snippet flagButton(ref: string, name: string, which: 'mastered' | 'helminth')}
	{const on = $derived(!!progress[ref]?.[which])}
	<button type="button" data-tap="1" class={['flag', { on }]} aria-pressed={on} onclick={() => flag(ref, name, which)}><span>{name}</span>{#if on}<Icon name="check" />{/if}</button>
{/snippet}

{#snippet chip(kind: 'parts' | 'relics', key: string, name: string, short: string, need: number)}
	{const n = $derived((kind === 'parts' ? parts : relics)[key] ?? 0)}
	<span class={['chip', { has: n > 0 }]}>
		<button type="button" data-tap="1" class="tap" aria-label="{name}: {n}. Add one" onclick={() => add(kind, key, name, 1)}>
			<span>{short}{#if need > 1}<small>{` ×${need}`}</small>{/if}</span>{#if n}<b>{n}</b>{/if}
		</button>
		{#if n}<button type="button" class="less" data-less aria-label="One less: {name}" title="One less" onclick={() => add(kind, key, name, -1)}><Icon name="minus" /></button>{/if}
	</span>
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
		<input bind:this={field} bind:value={search} type="search" placeholder="Search" aria-label="Search" autocomplete="off" spellcheck="false" enterkeyhint="search" />
		<IconButton type="button" icon="undo" label={history.length ? `Undo: ${history.at(-1)!.what}` : 'Nothing to undo'} disabled={!history.length} onclick={undo} />
	</div>
</div>
<p class="visually-hidden" aria-live="polite">{said}</p>

<div bind:this={grid}>
	{#if !data.primes.length}
		<NoData />
	{:else if step === 'parts'}
		<p class="hint">Tap a part for every copy you have. Mark what you already crafted, so its spare parts can be sold.</p>
		<ul class="primes">
			{#each shownPrimes as p (p.id)}
				{const c = $derived(completion(p, parts))}
				{const crafted = $derived(!!progress[p.ref]?.crafted || !!progress[p.ref]?.mastered)}
				<li class="card">
					<div class="title">
						<Picture file={p.image} size={36} />
						<h2>{p.name}{#if c.sets}<small class="badge accent">{c.sets} {c.sets === 1 ? 'set' : 'sets'}</small>{/if}</h2>
						<IconButton type="button" class="quiet" icon="layers" label="Add a full set of {p.name}" onclick={() => fullSet(p)} />
						<button type="button" class={['icon', crafted ? 'on' : 'quiet']} aria-pressed={crafted} disabled={progress[p.ref]?.mastered} aria-label="Already crafted: {p.name}" title={progress[p.ref]?.mastered ? 'Mastered, so it was crafted' : 'Already crafted'} onclick={() => flag(p.ref, p.name, 'crafted')}><Icon name="hammer" /></button>
					</div>
					<div class="chips">{#each p.parts as x (x.id)}{@render chip('parts', x.id, x.name, x.short, x.n)}{/each}</div>
				</li>
			{:else}<li class="empty">Nothing matches “{search}”.</li>{/each}
		</ul>
	{:else if step === 'mastery'}
		<p class="hint">Tap everything you levelled to the maximum. Primes you mastered count as crafted.</p>
		{#each kinds as kind (kind)}
			<h2 class="kind">{kind}</h2>
			<div class="many">
				{#each shownItems.filter((i) => i.kind === kind) as i (i.ref)}{@render flagButton(i.ref, i.name, 'mastered')}{/each}
			</div>
		{:else}<p class="empty">Nothing matches “{search}”.</p>{/each}
	{:else if step === 'helminth'}
		<p class="hint">Tap every warframe you gave to the Helminth. {fed} of {feedable.length} done.</p>
		<div class="many below">{#each feedable.filter((i) => fits(i.name)) as i (i.ref)}{@render flagButton(i.ref, i.name, 'helminth')}{:else}<p class="empty">{search ? `Nothing matches “${search}”.` : 'The list of warframes is being updated. Try again in a few minutes.'}</p>{/each}</div>
	{:else}
		<p class="hint">Tap a relic for every copy you have, of any refinement.</p>
		<div class="many below">{#each shownRelics as r (r.name)}{@render chip('relics', r.name, `${r.name} relic`, r.name, 1)}{:else}<p class="empty">Nothing matches “{search}”.</p>{/each}</div>
	{/if}
</div>

<style>
	.bar-top { position: sticky; top: 0; z-index: 3; margin: -26px -4px 12px; padding: 20px 4px 12px; background: var(--bg); }
	.head { margin-bottom: 10px; }
	.tools, .controls { display: flex; align-items: center; gap: 10px; }
	.controls input { flex: 1; min-width: 0; max-width: 360px; }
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
	.tap b { font-size: 16px; color: var(--accent); }
	.tap small { color: var(--muted); }
	.less { flex: none; width: 34px; padding: 0; background: none; color: var(--muted); touch-action: manipulation; }
	.kind { margin: 18px 0 8px; }
	.many { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 6px; }
	.below { margin-top: 12px; }
	.flag { justify-content: space-between; font-weight: 500; font-size: 14px; white-space: normal; text-align: left; line-height: 1.2; content-visibility: auto; contain-intrinsic-size: auto 44px; }
	.many .empty { grid-column: 1 / -1; }
	@media (max-width: 800px) {
		.bar-top { top: 61px; margin: -18px -4px 10px; padding-top: 10px; }
		.controls { flex-wrap: wrap; }
		.controls .segments { width: 100%; }
		.controls .segments > button { flex: 1; }
		.controls input { max-width: none; }
		.primes { grid-template-columns: minmax(0, 1fr); }
	}
</style>
