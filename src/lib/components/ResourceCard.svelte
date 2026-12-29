<script lang="ts">
	import { ago } from '#lib/client.svelte.ts';
	import { readAmount } from '#lib/amount.ts';
	import Icon from './Icon.svelte';
	import Picture from './Picture.svelte';
	let { name, image, where, have, need = 0, by = [], at, onchange }: { name: string; image: string | null; where: string | null; have: number; /** What the goals take together. */ need?: number; /** The goals that need it. */ by?: string[]; /** When it was last confirmed. */ at?: number; onchange: (n: number) => void } = $props();
	const amount = (n: number) => n.toLocaleString('en');
	const enough = $derived(have >= need);
	function typed(e: Event & { currentTarget: HTMLInputElement }) {
		const n = readAmount(e.currentTarget.value, have);
		// Shows what was understood, also if that is the old number.
		e.currentTarget.value = amount(n ?? have);
		if (n !== null) onchange(n);
	}
</script>

<li class={['card', { enough: need && enough }]}>
	<div class="top">
		{#if image}<Picture file={image} size={56} />{:else}<span class="coin"><Icon name={name === 'Credits' ? 'credits' : 'gem'} /></span>{/if}
		<span class="grow"><strong>{name}</strong>{#if where}<span class="small" title={where}>{where}</span>{/if}</span>
		{#if need && enough}<span class="tick"><Icon name="check" /></span>{/if}
	</div>
	<div class="have">
		<input type="text" inputmode="tel" autocomplete="off" aria-label={name} value={amount(have)} onfocus={(e) => e.currentTarget.select()} onchange={typed} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
		{#if need}<span class="small">of {amount(need)}</span>{/if}
	</div>
	{#if need}
		<div class="bar"><i style="width: {Math.min(100, Math.round((have / need) * 100))}%"></i></div>
		<p class="small">{enough ? 'Enough' : `${amount(need - have)} more`}{by.length ? ` for ${by.slice(0, 2).join(', ')}${by.length > 2 ? ` and ${by.length - 2} more` : ''}` : ''}{at ? ` · ${ago(at)}` : have ? '' : ' · not entered'}</p>
	{/if}
</li>

<style>
	li { display: flex; flex-direction: column; gap: 8px; padding: 12px; content-visibility: auto; contain-intrinsic-size: auto 124px; }
	.enough { background: linear-gradient(var(--tint), var(--panel) 80px); }
	.top { display: flex; align-items: center; gap: 12px; min-height: 56px; }
	.top strong { display: block; line-height: 1.25; }
	.top .small { display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.coin { display: grid; place-items: center; flex: none; width: 56px; height: 56px; border-radius: 8px; background: var(--tint); color: var(--accent); }
	.coin :global(svg) { width: 32px; height: 32px; }
	.tick { align-self: flex-start; color: var(--accent); }
	.have { display: flex; align-items: center; gap: 10px; margin-top: auto; }
	.have .small { flex: none; }
	input { flex: 1; min-width: 0; font-weight: 700; }
	.bar { height: 6px; }
</style>
