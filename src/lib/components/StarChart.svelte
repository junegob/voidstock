<script lang="ts">
	// Missions and junctions by planet. Most people finished whole planets, so those are one tap.
	import { byPlanet } from '#lib/mastery.ts';
	import type { Counts } from '#lib/stock.ts';
	import type { Mission } from '#lib/types.ts';
	import Icon from './Icon.svelte';
	let { missions, done, fits, unfold, set }: { missions: Mission[]; /** 1 is normal, 2 the Steel Path too. */ done: Counts; fits: (m: Mission) => boolean; /** Shows every mission, for searching. */ unfold: boolean; /** Without it nothing can be changed. */ set?: (what: string, to: Counts) => void } = $props();
	const WAYS = [[1, 'Normal'], [2, 'Steel Path']] as const;
	const planets = $derived(byPlanet(missions));
	const opened = $state<Record<string, boolean>>({});
	const level = (m: Mission) => done[m.id] ?? 0;
	const count = (list: Mission[], way: number) => list.filter((m) => level(m) >= way).length;
	const gives = (m: Mission) => (m.points ? `, ${Number.isInteger(m.points) ? '' : 'about '}${Math.round(m.points).toLocaleString('en')} ${m.points === 1 ? 'point' : 'points'}` : '');
	/** Marks all of them, or takes the mark away if all have it. */
	function all(where: string, list: Mission[], way: 1 | 2, name: string) {
		const full = count(list, way) === list.length;
		set?.(`${where}, ${name}: ${full ? 'nothing' : 'everything'} done`, Object.fromEntries(list.filter((m) => full || level(m) < way).map((m) => [m.id, full ? way - 1 : way])));
	}
	const one = (m: Mission, way: 1 | 2) => set?.(`${m.name}: ${level(m) >= way ? 'not ' : ''}done${way === 2 ? ' on the Steel Path' : ''}`, { [m.id]: level(m) >= way ? way - 1 : way });
</script>

{#snippet ways(where: string, list: Mission[])}
	<div class="ways">
		{#each WAYS as [way, name] (way)}
			{const n = $derived(count(list, way))}
			{#if !set}<span class={['way', { full: n === list.length }]}><span>{name}</span><small>{n} of {list.length}</small><i style="width: {(n / list.length) * 100}%"></i></span>
			{:else}<button type="button" class={['way', { full: n === list.length }]} aria-pressed={n === list.length} aria-label="{where}, {name}: {n} of {list.length} done. {n === list.length ? 'Clear all' : 'Mark all'}" title={n === list.length ? 'Clear all' : 'Mark all'} onclick={() => all(where, list, way, name)}>
				<span>{name}</span><small>{n} of {list.length}</small><i style="width: {(n / list.length) * 100}%"></i>
			</button>{/if}
		{/each}
	</div>
{/snippet}

<div class="row whole"><h2>Whole star chart</h2>{@render ways('Whole star chart', missions)}</div>
<ul>
	{#each planets as [planet, list] (planet)}
		{const shown = $derived(list.filter(fits))}
		{#if shown.length}
			{const open = $derived(unfold || !!opened[planet])}
			<li class="card">
				<div class="row">
					<h2><button type="button" class="fold" aria-expanded={open} disabled={unfold} onclick={() => (opened[planet] = !open)}><span class={['turn', { open }]}><Icon name="chevron" /></span>{planet}</button></h2>
					{@render ways(planet, list)}
				</div>
				{#if open}
					<div class="nodes">
						{#each shown as m (m.id)}
							<span class={['node', { has: level(m) }]}>
								{#if !set}<span class="tap"><span>{m.name}<small>{m.type}{gives(m)}</small></span>{#if level(m)}<span class="pop" role="img" aria-label="Done"><Icon name="check" /></span>{/if}</span>{#if level(m) > 1}<span class="steel on" title="Done on the Steel Path">SP</span>{/if}
								{:else}<button type="button" data-tap="1" class="tap" aria-pressed={level(m) > 0} aria-label={m.name} onclick={() => one(m, 1)}><span>{m.name}<small>{m.type}{gives(m)}</small></span>{#if level(m)}<span class="pop"><Icon name="check" /></span>{/if}</button>
								<button type="button" class={['steel', { on: level(m) > 1 }]} aria-pressed={level(m) > 1} aria-label="Steel Path: {m.name}" title="Done on the Steel Path" onclick={() => one(m, 2)}>SP</button>{/if}
							</span>
						{/each}
					</div>
				{/if}
			</li>
		{/if}
	{/each}
</ul>

<style>
	ul { display: grid; gap: 8px; }
	.card { padding: 8px 12px; }
	.row { display: flex; align-items: center; gap: 12px; }
	.whole { margin: 12px 0; padding: 0 13px; }
	h2 { flex: 1; min-width: 0; margin: 0; font-size: 15px; }
	.fold { justify-content: flex-start; width: 100%; padding: 6px 0; background: none; font-weight: 600; }
	.fold:disabled { opacity: 1; }
	.fold:hover:not(:disabled) { border-color: transparent; color: var(--accent); }
	.turn { display: grid; rotate: -90deg; }
	.turn.open { rotate: 0deg; }
	.ways { display: flex; flex: 0 1 380px; gap: 8px; }
	.way { position: relative; flex: 1; justify-content: space-between; padding: 6px 12px; overflow: hidden; white-space: nowrap; font-weight: 500; font-size: 14px; }
	.way small { color: var(--muted); }
	.way i { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--accent); }
	.way.full { background: var(--tint); }
	.way.full small { color: var(--accent); }
	.nodes { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px; padding: 8px 0 6px; }
	.node { display: flex; min-width: 0; background: var(--raised); border-radius: 8px; }
	.node.has { background: var(--tint); }
	.tap { flex: 1; min-width: 0; justify-content: space-between; padding: 6px 4px 6px 10px; background: none; font-weight: 500; font-size: 14px; white-space: normal; text-align: left; line-height: 1.2; touch-action: manipulation; }
	.tap:hover:not(:disabled) { border-color: transparent; }
	.tap small { display: block; margin-top: 2px; color: var(--muted); }
	span.way { display: flex; align-items: center; gap: 8px; min-height: 40px; background: var(--raised); border-radius: 8px; }
	span.way.full { background: var(--tint); }
	span.tap { display: flex; align-items: center; min-height: 40px; }
	span.steel { display: grid; place-items: center; border-radius: 8px; }
	.pop { color: var(--accent); }
	.steel { flex: none; width: 40px; padding: 0; background: none; color: var(--muted); font-size: 13px; touch-action: manipulation; }
	.steel.on, .steel.on:hover { background: var(--accent); color: var(--on-accent); }
	@media (prefers-reduced-motion: no-preference) { .turn { transition: rotate 0.15s; } .way i { transition: width 0.25s; } }
	@media (max-width: 800px) {
		.row { flex-direction: column; align-items: stretch; gap: 6px; }
		.whole { padding: 0; }
		.ways { flex: none; padding-bottom: 4px; }
	}
</style>
