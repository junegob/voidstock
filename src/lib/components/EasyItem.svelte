<script lang="ts">
	// One suggestion for mastery: a line with the gist, and the rest as small tables when opened.
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import Picture from './Picture.svelte';
	import { gist, type MissingPart, type Suggestion, type Suggestions } from '#lib/mastery.ts';
	import type { Price } from '#lib/types.ts';
	let { s, group, prices, goal, ongoal, oncrafted, onmastered }: { s: Suggestion; group: keyof Suggestions; prices: Record<string, Price>; goal: boolean; ongoal: () => void; oncrafted: () => void; onmastered: () => void } = $props();

	const id = $props.id();
	let open = $state(false);
	const amount = (n: number) => n.toLocaleString('en');
	const percent = (n?: number) => (n && n < 100 ? (n < 1 ? 'under 1%' : `${Math.round(n)}%`) : '');
	const from = (m: MissingPart) => (m.where !== undefined ? (m.where ?? 'See the wiki') : m.mine.length ? `Your ${m.mine.map((r) => `${r.name} (${r.owned})`).join(', ')}` : m.farm ? `${m.farm.relic}, from ${m.farm.where}` : 'Only in vaulted relics');
	const cost = (m: MissingPart) => { const p = prices[m.id]?.suggested; return p ? `or ${p * m.n}\u00a0p` : ''; };
	const byAmount = (a: { n: number }, b: { n: number }) => a.n - b.n;
	const special = $derived(s.needs.filter((n) => n.rare).sort(byAmount));
	const common = $derived(s.needs.filter((n) => !n.rare).sort(byAmount));
	const places = $derived(group === 'finish' || group === 'craft' ? [] : s.from);
	const wiki = $derived(`https://wiki.warframe.com/w/${encodeURIComponent(s.name.replaceAll(' ', '_'))}`);
</script>

<li class="line easy">
	{#if s.image}<Picture file={s.image} size={40} />{/if}
	{#if group === 'level'}<span class="grow"><strong>{s.name}</strong></span>
	{:else}<button type="button" class="line toggle" aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}>
		<span class={['turn', { open }]}><Icon name="chevron" /></span><span class="grow"><strong>{s.name}</strong><span class="small block">{gist(s, group)}</span></span></button>{/if}
	<span class="number"><strong>+{amount(s.points)}</strong></span>
	{#if group === 'level'}<IconButton type="button" class="quiet" icon="star" label="{s.name} is mastered" onclick={onmastered} />{/if}
	{#if group === 'craft'}<IconButton type="button" class="quiet" icon="hammer" label="{s.name} is crafted" onclick={oncrafted} />{/if}
	{#if group !== 'level' && !goal}<IconButton type="button" class="quiet" icon="target" label="Make {s.name} a goal" onclick={ongoal} />{/if}
	{#if open}
		<div class="more" {id}>
			{#if group === 'finish'}
				<h3>Missing parts</h3>
				<ul>{#each s.missing as m (m.id)}<li class="row"><span>{m.name}{m.n > 1 ? ` ×${m.n}` : ''}</span><span class="small">{from(m)}</span><span class="number">{cost(m)}</span></li>{/each}</ul>
			{:else if places.length}
				<h3>Where to get it</h3>
				<ul>{#each places as f (f.what + f.where)}<li class="row"><span>{f.what}</span><span class="small">{f.where}</span><span class="number">{percent(f.chance)}</span></li>{/each}</ul>
			{/if}
			{#if special.length}
				<h3>Special resources you still need</h3>
				<ul>{#each special as n (n.name)}<li class="row"><span>{n.name}</span><span class="small">{n.where ?? ''}</span><span class="number">{amount(n.n)}</span></li>{/each}</ul>
			{/if}
			{#if common.length}
				<h3>Common resources you still need</h3>
				<ul class="grid">{#each common as n (n.name)}<li><span>{n.name}</span><span class="number">{amount(n.n)}</span></li>{/each}</ul>
			{/if}
			<a class="small" href={wiki} target="_blank" rel="noreferrer">Warframe Wiki</a>
		</div>
	{/if}
</li>

<style>
	.easy { flex-wrap: wrap; padding: 2px 0; }
	.toggle { flex: 1 1 0; width: auto; min-width: 0; padding: 6px; gap: 8px; }
	.block { display: block; }
	.turn { transition: rotate 0.12s; rotate: -90deg; }
	.turn.open { rotate: 0deg; }
	.more { flex-basis: 100%; padding: 2px 6px 14px 34px; font-size: 14px; }
	.more h3 { margin: 10px 0 2px; font-size: 13px; font-weight: 600; }
	.more ul { list-style: none; margin: 0; padding: 0; }
	.more a { display: inline-block; margin-top: 12px; }
	.row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) 72px; gap: 12px; align-items: baseline; padding: 3px 0; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); column-gap: 28px; }
	.row .number { text-align: right; }
	.grid li { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; }
	@media (max-width: 500px) { .easy { gap: 6px; } .more { padding-left: 6px; } .grid { grid-template-columns: 1fr; } }
	@media (prefers-reduced-motion: reduce) { .turn { transition: none; } }
</style>
