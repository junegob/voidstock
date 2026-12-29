<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, followPrices, Saver } from '#lib/client.svelte.ts';
	import Craft from '#lib/components/Craft.svelte';
	import Drawer from '#lib/components/Drawer.svelte';
	import FarmHead from '#lib/components/FarmHead.svelte';
	import HeroFigure from '#lib/components/HeroFigure.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import RelicGem from '#lib/components/RelicGem.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import Toggle from '#lib/components/Toggle.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { availableCopies, completion, copiesOnSale, isCrafted, protectedCopies, type Counts, type ProgressMap } from '#lib/stock.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	const owned = $state<Counts>(untrack(() => ({ ...data.owned })));
	const progress = $state<ProgressMap>(untrack(() => structuredClone($state.snapshot(data.progress))));
	const saver = new Saver();
	const TABS = [['craft', 'To craft'], ['new', 'Not started'], ['done', 'Finished'], ['all', 'All']] as const;
	let tab = $state<(typeof TABS)[number][0]>('craft');
	let search = $state('');

	const onSale = $derived(copiesOnSale(data.sales, data.primes));
	const kept = $derived(protectedCopies(data.primes, owned, progress));
	const free = $derived(availableCopies(owned, onSale, kept));
	const list = $derived(data.primes.map((p) => ({ p, c: completion(p, owned), spare: p.parts.reduce((n, x) => n + (free[x.id] ?? 0), 0) })));
	type Row = (typeof list)[number];
	const done = $derived(list.filter(({ p }) => isCrafted(progress[p.ref])).length);
	/** How many parts are missing, a second blade counts too. */
	const lacks = (r: Row) => r.c.need - r.c.have;
	const reachable = (r: Row) => r.c.missing.filter((x) => data.inMine[x.id]).length;
	const farmable = $derived(new Set(data.farmable));
	const groupOf = (r: Row) => (isCrafted(progress[r.p.ref]) ? 'done' : r.c.sets ? 'ready' : lacks(r) === 1 ? 'last' : r.c.have ? 'started' : 'new');
	const GROUPS = [['ready', 'Ready to craft'], ['last', 'One part missing'], ['started', 'In progress'], ['new', 'Not started'], ['done', 'Finished']] as const;
	/** Searching goes through all sets, whatever tab is open. */
	const words = $derived(search.trim().toLowerCase());
	const groups = $derived(GROUPS.map(([id, name]) => ({ id, name, rows: list.filter((r) => groupOf(r) === id && r.p.name.toLowerCase().includes(words))
		// Goals first, then what is closest, then what your own relics can give.
		.sort((a, b) => Number(!!progress[b.p.ref]?.goal) - Number(!!progress[a.p.ref]?.goal) || (id === 'done' ? 0 : lacks(a) - lacks(b) || reachable(b) - reachable(a)) || a.p.name.localeCompare(b.p.name)) }))
		.filter(({ id, rows }) => rows.length && (words || tab === 'all' || (tab === 'craft' ? id !== 'new' && id !== 'done' : tab === id))));
	const ready = $derived(list.filter((r) => groupOf(r) === 'ready'));
	const last = $derived(list.filter((r) => groupOf(r) === 'last'));
	const art = $derived([...ready, ...last, ...list.filter((r) => groupOf(r) === 'started'), ...list].flatMap((r) => r.p.image ?? []).slice(0, 4));
	const EMPTY = { craft: 'Nothing started yet. Enter your parts in the inventory, or look at the sets you have not started.', new: 'You have started every set.', done: 'Nothing crafted yet.', all: 'No sets here.' };
	const open = $derived(list.find((x) => x.p.slug === data.open));

	let prices = $state<Record<string, Price | null>>({});
	$effect(() => {
		const ids = open?.p.parts.map((x) => x.id) ?? [];
		prices = untrack(() => data.prices);
		return followPrices(ids, (p) => (prices = p));
	});
	function count(id: string, n: number) {
		owned[id] = n;
		saver.set('parts', id, n);
	}
	function flag(ref: string, which: 'crafted' | 'mastered' | 'goal') {
		const now = { crafted: false, mastered: false, goal: false, ...progress[ref] };
		progress[ref] = { ...now, [which]: !now[which] };
		saver.set('progress', ref, { ...now, [which]: !now[which] });
	}
	const close = () => goto(resolve('/farm/sets'), { reset: false });
	let craft = $state<Craft>();
	async function crafted(ref: string, name: string) {
		if (progress[ref]?.mastered) return;
		if (progress[ref]?.crafted) return flag(ref, 'crafted');
		await saver.flush();
		// The question, and undoing it, are on the page itself.
		if (open) await close();
		await craft?.ask(ref, name);
	}
	beforeNavigate(({ willUnload }) => {
		if (willUnload) void saver.flush(true);
		else if (saver.state !== 'saved') void saver.flush().then(() => invalidateAll());
	});
</script>

{#snippet card({ p, c, spare }: Row, group: string)}
	<li class={['card', 'set', { ready: group === 'ready' }]}>
		<a class="about" href="?set={p.slug}" data-sveltekit-noscroll>
			<Picture file={p.image} size={72} />
			<span class="grow"><strong>{p.name}</strong>
				<span class="badges">{#if progress[p.ref]?.goal}<span class="badge accent">Goal</span>{/if}{#if spare}<span class="badge">{spare} spare</span>{/if}</span>
				{#if group !== 'done'}<span class="pips" role="img" aria-label="{c.have} of {c.need} parts">{#each { length: c.need }, i}<i class={{ full: i < c.have }}></i>{/each}</span>{/if}
			</span>
		</a>
		{#if group === 'ready'}<button type="button" class="craft" aria-label="I crafted {p.name}" onclick={() => crafted(p.ref, p.name)}><Icon name="hammer" />I crafted it</button>
		{:else if group === 'last' || group === 'started'}
			<ul class="lacking">
				{#each c.missing as x (x.id)}
					{const mine = $derived(data.inMine[x.id] ?? [])}
					<li><span>{x.n > 1 ? `${x.n} ` : ''}{x.short}</span>
						{#if mine.length}<span class="from">{#each mine.slice(0, 2) as name (name)}<a href="{resolve('/open')}?relic={encodeURIComponent(name)}" title="You have this relic"><RelicGem {name} size={15} />{name}</a>{/each}{#if mine.length > 2}<span class="small">+{mine.length - 2}</span>{/if}</span>
						{:else}<span class="small">{farmable.has(x.id) ? 'Relic can be farmed' : 'Vaulted, trade for it'}</span>{/if}</li>
				{/each}
			</ul>
		{/if}
	</li>
{/snippet}

<FarmHead current="sets">
	<span class="small" role="status">{saver.state === 'saved' ? '' : saver.state === 'saving' ? 'Saving' : `${saver.problem} Trying again`}</span>
</FarmHead>
<Craft bind:this={craft} onchange={(now) => { Object.assign(owned, now.parts); Object.assign(progress, now.progress); }} />
{#if !data.primes.length}<NoData />{:else}
	<HeroFigure title="Primes crafted" amount={done} unit="of {data.primes.length}" part={done / data.primes.length} {art} text={ready.length || last.length ? [ready.length && `${ready.length} ready to craft`, last.length && `${last.length} missing one part`].filter(Boolean).join(', ') : ''} />
		<div class="stack">
			<div class="filters">
				<div class="segments" role="group" aria-label="Sets">{#each TABS as [id, name] (id)}<button type="button" aria-pressed={!words && tab === id} onclick={() => { tab = id; search = ''; }}>{name}</button>{/each}</div>
				<TextBox type="search" placeholder="Search all sets" label="Search all sets" bind:value={search} />
			</div>
			{#each groups as g (g.id)}
				<section>
					<h2>{g.name} <span class="small">{g.rows.length}</span></h2>
					<ul class="sets">{#each g.rows as r (r.p.id)}{@render card(r, g.id)}{/each}</ul>
				</section>
			{:else}<p class="empty">{words ? `Nothing matches “${search}”.` : EMPTY[tab]}</p>{/each}
		</div>
		{#if open}
			{const { p, c } = $derived(open)}
			<Drawer title={p.name} label="Parts of {p.name}" onclose={() => void close()}>
				<div class="body">
				<div class="stage"><Picture file={p.image} size={128} /></div>
				<div class="flags">
					<Toggle icon="hammer" label="Crafted" on={isCrafted(progress[p.ref])} onclick={() => crafted(p.ref, p.name)} />
					<Toggle icon="star" label="Mastered" on={!!progress[p.ref]?.mastered} onclick={() => flag(p.ref, 'mastered')} />
					<Toggle icon="target" label="Goal" on={!!progress[p.ref]?.goal} onclick={() => flag(p.ref, 'goal')} />
				</div>
				<p class="small">{c.sets ? `${c.sets} complete ${c.sets === 1 ? 'set' : 'sets'}` : `Missing: ${c.missing.map((x) => (x.n > 1 ? `${x.n} ${x.short}` : x.short)).join(', ')}`}</p>
				<ul class="rows">
					{#each p.parts as x (x.id)}
						{const n = $derived(owned[x.id] ?? 0)}
						{const sources = $derived(data.sources.filter((s) => s.part === x.id))}
						<li class="part">
							<div class="top"><span class="grow"><strong>{x.short}{#if x.n > 1}{' '}<span class="small">×{x.n} per set</span>{/if}</strong>
								<span class="small">{x.ducats} ducats{#if prices[x.id]}{' · '}{prices[x.id]!.suggested ?? 'no sellers'}{prices[x.id]!.suggested ? ' p' : ''}, {ago(prices[x.id]!.at)}{/if}</span></span>
								<Stepper value={n} label={x.name} onchange={(v) => count(x.id, v)} /></div>
							{#if n}
								<div class="state">
									{#if kept[x.id]}<span class="badge">{kept[x.id]} kept for crafting</span>{/if}
									{#if onSale[x.id]}<span class="badge">{onSale[x.id]} for sale</span>{/if}
									{#if free[x.id]}<span class="badge accent">{free[x.id]} spare</span><a href="{resolve('/sell')}?item={x.id}">Sell</a>{/if}
								</div>
							{/if}
							{#if sources.length}
								<details open={!n}><summary class="small">{sources.length} {sources.length === 1 ? 'relic' : 'relics'}{#if sources.some((s) => s.owned)}, {sources.reduce((a, s) => a + s.owned, 0)} owned{/if}</summary>
									<ul class="sources">{#each sources as s (s.relic)}<li class="small"><span class="from">{#if s.owned}<a href="{resolve('/open')}?relic={encodeURIComponent(s.relic)}"><RelicGem name={s.relic} size={15} />{s.relic}</a> {s.owned} owned{:else}<RelicGem name={s.relic} size={15} />{s.relic}{/if}</span><span>{s.vaulted ? 'vaulted, ' : ''}{Math.round(s.chance)}%</span></li>{/each}</ul>
								</details>
							{/if}
						</li>
					{/each}
				</ul>
				</div>
			</Drawer>
		{/if}
{/if}

<style>
	.filters { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.filters :global(.text-box) { width: auto; flex: 1 1 220px; max-width: 420px; }
	.stack > section > h2 { margin: 6px 0 10px; }
	.stack h2 .small { margin-left: 4px; font-weight: 500; }
	.sets { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 12px; }
	.set { display: flex; flex-direction: column; gap: 10px; padding: 12px; content-visibility: auto; contain-intrinsic-size: auto 160px; }
	.set.ready { border-color: var(--accent); background: linear-gradient(var(--tint), var(--panel) 90px); }
	.body { display: grid; flex: 1; align-content: start; gap: 16px; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; overscroll-behavior: contain; }
	.craft { margin-top: auto; background: var(--tint); color: var(--accent); }
	.about { display: flex; align-items: center; gap: 12px; color: inherit; text-decoration: none; border-radius: 8px; }
	.about:hover strong { color: var(--accent); }
	.about strong { font-size: 16px; }
	.badges { display: flex; gap: 6px; }
	.pips { display: flex; gap: 4px; max-width: 170px; margin-top: 8px; }
	.pips i { flex: 1; height: 6px; background: var(--raised); transform: skewX(-20deg); }
	.pips .full { background: var(--accent); }
	.lacking { display: grid; gap: 6px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 14px; }
	.lacking li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 10px; }
	.from, .from a { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 5px; }
	.from { gap: 4px 10px; }
	.stage { display: grid; place-items: center; padding: 10px; border-radius: 8px; background: linear-gradient(110deg, #2b1a57, #55349a 60%, #6b43b8); }
	@media (max-width: 800px) { .filters { flex-flow: column nowrap; align-items: stretch; } .filters :global(.text-box) { flex: none; max-width: none; } }
	.flags, .state { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.part { display: grid; gap: 8px; padding: 10px 0; }
	.top { display: flex; align-items: center; gap: 8px; }
	.sources { display: grid; gap: 2px; margin-top: 6px; max-height: 190px; overflow-y: auto; }
	.sources li { display: flex; justify-content: space-between; gap: 10px; padding-right: 6px; }
</style>
