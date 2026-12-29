<script lang="ts">
	import { untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { ago, followPrices, send } from '#lib/client.svelte.ts';
	import Empty from '#lib/components/Empty.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import RelicGem from '#lib/components/RelicGem.svelte';
	import RelicGroups from '#lib/components/RelicGroups.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { listUrl } from '#lib/lists.ts';
	import { byRelic, eraOf } from '#lib/relics.ts';
	import { rankRewards, suggestRelics } from '#lib/rewards.ts';
	import type { Price } from '#lib/types.ts';
	let { data } = $props();

	const PLACES = 4; // a full squad
	// Other pages link to one relic.
	let chosen = $state<string | null>(untrack(() => page.url.searchParams.get('relic')));
	let offered = $state<string[]>([]);
	let search = $state('');
	let other = $state('');
	let fetched = $state<Record<string, Price>>({});
	let problem = $state('');
	let busy = $state(false);
	let last = $state<{ relic: string; item: string | null; name: string; used: boolean } | null>(null);

	const prices = $derived({ ...data.prices, ...fetched });
	const parts = $derived(new Map(data.parts.map((p) => [p.id, p])));
	const relic = $derived(data.relics.find((r) => r.name === chosen) ?? null);
	const matches = (name: string, text: string) => { const n = name.toLowerCase(); return text.toLowerCase().split(/\s+/).filter(Boolean).every((w) => n.includes(w)); };
	const pool = $derived(data.relics.filter((r) => r.owned));
	// A fissure takes relics of one era, so that is chosen first. It stays chosen for the next one.
	const ALL = 'All';
	const FEW = 24;
	let era = $state(ALL);
	const eras = $derived([...new Set([...pool].sort(byRelic).map((r) => eraOf(r.name)))]);
	const tab = $derived(eras.includes(era) ? era : eras.length === 1 ? eras[0] : ALL);
	const ofEra = $derived(tab === ALL ? pool : pool.filter((r) => eraOf(r.name) === tab));
	const relics = $derived((search.trim() ? data.relics.filter((r) => matches(r.name, search)).slice(0, 40) : tab === ALL && pool.length > FEW ? [] : [...ofEra]).sort(byRelic));
	const found = $derived(other.trim().length > 1 ? data.parts.filter((p) => !offered.includes(p.id) && matches(p.name, other)).slice(0, 6) : []);
	const ranked = $derived(rankRewards(offered.map((id) => parts.get(id)!), data.needed, prices, data.threshold));
	const extra = $derived(offered.filter((id) => !relic?.rewards.some((x) => x.id === id)));

	/** From the chances of an intact relic: 25%, 11% and 2%. */
	const rarity = (id: string) => { const c = relic?.rewards.find((x) => x.id === id)?.chance; return c === undefined ? '' : c > 20 ? 'common' : c > 5 ? 'uncommon' : 'rare'; };
	const suggested = $derived(suggestRelics(ofEra, parts, data.needed, prices, data.threshold));

	// Prices are asked for as soon as the relic is chosen, because there are only seconds to pick.
	// Before that, those of all owned relics are, without hurry, to suggest one.
	const wanted = $derived([...new Set([...(relic ? [relic] : pool).flatMap((r) => r.rewards.map((x) => x.id)), ...offered])].join(' '));
	const hurry = $derived(!!relic);
	$effect(() => followPrices(wanted.split(' ').filter(Boolean), (p) => (fetched = { ...fetched, ...p }), hurry, hurry));

	function choose(name: string | null) {
		chosen = name;
		offered = [];
		search = other = problem = '';
	}
	function offer(id: string) {
		if (offered.includes(id)) offered = offered.filter((x) => x !== id);
		else if (offered.length < PLACES) offered = [...offered, id];
		other = '';
	}
	async function take(item: string | null) {
		if (!relic || busy) return;
		busy = true;
		problem = '';
		try {
			const { used } = await send<{ used: boolean }>('open', { relic: relic.name, item });
			last = { relic: relic.name, item, name: item ? parts.get(item)!.name : 'something else', used };
			offered = [];
			other = '';
			await invalidateAll();
		} catch (e) {
			problem = (e as Error).message;
		}
		busy = false;
	}
	async function undo() {
		if (!last || busy) return;
		busy = true;
		problem = '';
		try {
			await send('close', last);
			last = null;
			await invalidateAll();
		} catch (e) {
			problem = (e as Error).message;
		}
		busy = false;
	}
</script>

<svelte:head><title>Open a relic – Voidstock</title></svelte:head>

<div class="head"><h1>Open a relic</h1></div>
<div aria-live="polite">
	{#if problem}<p class="notice error">{problem}</p>{/if}
	{#if last}<div class="notice done"><span>Took {last.name} from {last.relic}</span><IconButton type="button" class="quiet" icon="undo" label="Undo: {last.name}" disabled={busy} onclick={undo} /></div>{/if}
</div>

{#if !data.relics.length}<NoData />
{:else if !relic}
	<div class="stack">
		<div class="controls">
			{#if eras.length > 1}<div class="segments" role="group" aria-label="Era">{#each [ALL, ...eras] as e (e)}<button type="button" aria-pressed={!search.trim() && tab === e} onclick={() => { era = e; search = ''; }}>{#if e !== ALL}<RelicGem name={e} size={16} />{/if}{e}</button>{/each}</div>{/if}
			<TextBox class="search" type="search" placeholder="Search all relics" label="Search all relics" autocomplete="off" bind:value={search} />
		</div>
		{#if ofEra.length > 1 && !search.trim() && (suggested.list.length || suggested.unsure)}
			<section class="card" aria-labelledby="next">
				<h2 id="next">{tab === ALL ? 'Best to open next' : `Best ${tab} to open next`}</h2>
				<ul class="rows">
					{#each suggested.list as s (s.name)}<li><button type="button" class="line" onclick={() => choose(s.name)}><RelicGem name={s.name} size={34} /><span class="grow"><strong>{s.name}</strong><span class="small block">{s.reason}</span></span></button></li>{/each}
				</ul>
				{#if suggested.unsure}<p class="small">Some prices are still missing, so this may change.</p>{/if}
			</section>
		{/if}
		{#if relics.length}
			<section class="yours">
				<h2>{search.trim() ? 'Found' : tab === ALL ? 'Your relics' : `Your ${tab} relics`}</h2>
				<RelicGroups {relics} eras={!!search.trim() || tab === ALL}>{#snippet tile(r, short)}<button type="button" class="pick" aria-label="{r.name}{r.owned ? `, ${r.owned} owned` : ''}" onclick={() => choose(r.name)}><span>{short}</span><b>{r.owned || ''}</b></button>{/snippet}</RelicGroups>
			</section>
		{:else if search.trim() || pool.length}<p class="empty">{search.trim() ? `Nothing matches “${search}”.` : 'Choose the era of your mission above to see your relics.'}</p>
		{:else}<Empty icon="relic" title="No relics entered yet" text="Search for the one you opened, or enter yours to see which to open next."><a class="button" href={listUrl('relics')}>Enter relics</a></Empty>{/if}
	</div>
{:else}
	<div class="stack">
		<section class="card stack opened rise" data-era={eraOf(relic.name)}>
			<div class="between"><RelicGem name={relic.name} size={48} /><h2>{relic.name} <span class="small">{relic.owned ? `${relic.owned} left` : 'none in your list'}</span></h2><IconButton type="button" class="quiet" icon="cross" label="Choose another relic" onclick={() => choose(null)} /></div>
			<p class="small">{relic.rewards.length ? 'Tap what is on offer. The best one is marked.' : 'Nothing this relic gives is tracked here.'}</p>
			<div class="many rewards">
				{#each [...relic.rewards.map((x) => x.id), ...extra] as id (id)}
					{const on = $derived(offered.includes(id))}
					<button type="button" class={['pick', 'reward', rarity(id), { on }]} aria-pressed={on} disabled={!on && offered.length >= PLACES} onclick={() => offer(id)}><Picture file={parts.get(id)!.image} size={40} /><span class="grow">{parts.get(id)!.name}</span>{#if on}<span class="pop"><Icon name="check" /></span>{/if}</button>
				{/each}
			</div>
			<div class="find">
				<TextBox type="search" placeholder="Reward from another relic" label="Reward from another relic" autocomplete="off" disabled={offered.length >= PLACES} bind:value={other} onkeydown={(e) => { if (e.key === 'Enter' && found.length) { e.preventDefault(); offer(found[0].id); } }} />
				{#if found.length}<ul class="card rows found">{#each found as p (p.id)}<li><button type="button" class="line" onclick={() => offer(p.id)}><Icon name="plus" /><span class="grow"><strong>{p.name}</strong></span></button></li>{/each}</ul>{/if}
			</div>
		</section>
		{#if ranked.list.length}
			<section class="card" aria-label="Which one to take">
				<ul class="rows">
					{#each ranked.list as r, i (r.id)}
						<li class={['line', { best: !i }]}><Picture file={parts.get(r.id)!.image} size={48} />
							<span class="grow"><strong>{r.name}</strong><span class="small block">{r.reason}{prices[r.id] ? ` · ${ago(prices[r.id].at)}` : ''}</span><span class="small block">{data.owned[r.id] ?? 0} owned{#if !i && ranked.list.length > 1}{' · '}<span class="tip">Best pick</span>{/if}</span></span>
							<button type="button" class={{ primary: !i }} disabled={busy} aria-label="Take {r.name}" onclick={() => take(r.id)}>Take</button></li>
					{/each}
				</ul>
				{#if ranked.unsure.length && ranked.list.length > 1}<p class="small">No price for {ranked.unsure.join(', ')}, so the best pick may be a different one.</p>{/if}
			</section>
		{/if}
		<button type="button" class="quiet other" disabled={busy} onclick={() => take(null)}>I took something else, such as Forma</button>
	</div>
{/if}

<style>
	.controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
	.controls :global(.search) { flex: 1 1 260px; max-width: 420px; }
	.controls .segments { flex: 0 1 auto; }
	.controls .segments > button { padding-inline: 11px; }
	.yours { display: grid; gap: 10px; }
	@media (max-width: 800px) { .controls { flex-flow: column nowrap; align-items: stretch; } .controls :global(.search) { flex: none; max-width: none; } }
	.done { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; padding-block: 4px; }
	.many { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 6px; }
	.pick { justify-content: space-between; font-weight: 500; font-size: 14px; white-space: normal; text-align: left; line-height: 1.2; touch-action: manipulation; }
	.pick b { color: var(--accent); font-size: 16px; }
	.on { background: var(--tint); }
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.between h2 { flex: 1; font-size: 20px; }
	.opened { background: radial-gradient(420px 200px at 0 0, color-mix(in oklab, var(--gem) 22%, transparent), transparent) var(--panel); }
	.rewards { grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; }
	/* Bronze, silver or gold, as in the game. */
	.reward { --rare: var(--edge); justify-content: flex-start; min-height: 56px; padding: 6px 12px 6px 14px; background: linear-gradient(90deg, color-mix(in oklab, var(--rare) 22%, transparent), transparent 55%) var(--raised); box-shadow: inset 4px 0 var(--rare); }
	.reward.on { background-color: var(--tint); border-color: var(--accent); }
	.common { --rare: #b5743f; }
	.uncommon { --rare: #a9b0c4; }
	.rare { --rare: #dba63a; }
	.best { border-radius: 8px; background: var(--tint); }
	.between h2 .small { font-weight: 400; margin-left: 6px; }
	.find { position: relative; max-width: 480px; }
	.found { position: absolute; z-index: 2; left: 0; right: 0; top: 46px; padding: 6px; }
	.block { display: block; }
	.tip { color: var(--accent); font-weight: 600; }
	.other { justify-self: start; }
</style>
