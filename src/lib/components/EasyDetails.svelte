<script lang="ts">
	// Everything about one suggestion for mastery, in the panel on the right.
	import Drawer from './Drawer.svelte';
	import Icon from './Icon.svelte';
	import Picture from './Picture.svelte';
	import { gist, type MissingPart, type Suggestion, type Suggestions } from '#lib/mastery.ts';
	import type { Price } from '#lib/types.ts';
	let { s, group, prices, goal, ongoal, oncrafted, onclose }: { s: Suggestion; group: keyof Suggestions; prices: Record<string, Price>; goal: boolean; ongoal: () => void; oncrafted: () => void; onclose: () => void } = $props();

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

<Drawer title={s.name} label="How to get {s.name}" {onclose}>
	<div class="body">
		<div class="intro"><Picture file={s.image} size={96} /><p><strong>+{amount(s.points)} points</strong><span class="small">{gist(s, group)}</span>{#if s.hours}<span class="small">{s.hours} h to craft{s.credits ? `, ${amount(s.credits)} credits` : ''}</span>{/if}</p></div>
		{#if group === 'finish'}
			<section><h3>Missing parts</h3>
				<ul>{#each s.missing as m (m.id)}<li><span class="grow"><strong>{m.name}{m.n > 1 ? ` ×${m.n}` : ''}</strong><span class="small">{from(m)}</span></span><span class="number">{cost(m)}</span></li>{/each}</ul></section>
		{:else if places.length}
			<section><h3>Where to get it</h3>
				<ul>{#each places as f (f.what + f.where)}<li><span class="grow"><strong>{f.what}</strong><span class="small">{f.where}</span></span><span class="number">{percent(f.chance)}</span></li>{/each}</ul></section>
		{/if}
		{#if special.length}
			<section><h3>Special resources you still need</h3>
				<ul>{#each special as n (n.name)}<li><span class="grow"><strong>{n.name}</strong>{#if n.where}<span class="small">{n.where}</span>{/if}</span><span class="number">{amount(n.n)}</span></li>{/each}</ul></section>
		{/if}
		{#if common.length}
			<section><h3>Common resources you still need</h3>
				<ul>{#each common as n (n.name)}<li><span class="grow">{n.name}</span><span class="number">{amount(n.n)}</span></li>{/each}</ul></section>
		{/if}
		<p><a href={wiki} target="_blank" rel="noreferrer">Warframe Wiki</a></p>
	</div>
	<div class="actions end">
		<button type="button" class={{ primary: !goal && group !== 'craft' }} onclick={ongoal}><Icon name="target" />{goal ? 'Remove the goal' : 'Make it a goal'}</button>
		{#if group === 'craft'}<button type="button" class="primary" onclick={oncrafted}><Icon name="hammer" />Crafted</button>{/if}
	</div>
</Drawer>

<style>
	.body { display: grid; flex: 1; align-content: start; gap: 18px; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; overscroll-behavior: contain; }
	.intro { display: flex; align-items: center; gap: 16px; }
	.intro strong { color: var(--accent); font-size: 18px; }
	.intro .small, li .small { display: block; }
	h3 { margin-bottom: 4px; font-size: 14px; font-weight: 600; }
	li { display: flex; align-items: baseline; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line); font-size: 14px; }
	.end { flex: none; padding: 12px 20px; border-top: 1px solid var(--line); }
</style>
