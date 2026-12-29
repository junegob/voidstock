<script lang="ts">
	import TradesTitle from '#lib/components/TradesTitle.svelte';
	import { invalidateAll } from '$app/navigation';
	import { keyOf, rankedName, ranksOf } from '#lib/items.ts';
	import { Problem, send, today } from '#lib/client.svelte.ts';
	import Drawer from '#lib/components/Drawer.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import HeroFigure from '#lib/components/HeroFigure.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	let { data } = $props();

	const signed = (t: { kind: string; platinum: number }) => (t.kind === 'sell' ? t.platinum : -t.platinum);
	const plus = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en')} p`;
	const total = $derived(data.trades.reduce((n, t) => n + signed(t), 0));
	const earned = $derived(data.trades.filter((t) => t.kind === 'sell').reduce((n, t) => n + t.platinum, 0));

	// The last twelve months, with empty ones in between.
	const months = $derived.by(() => {
		const sums = new Map<string, number>();
		for (const t of data.trades) sums.set(t.date.slice(0, 7), (sums.get(t.date.slice(0, 7)) ?? 0) + signed(t));
		const [y, m] = today().split('-').map(Number);
		const list = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7));
		const first = list.findIndex((k) => sums.has(k));
		return (first < 0 ? [] : list.slice(Math.min(first, 6))).map((k) => ({ key: k, name: new Date(k + '-15').toLocaleDateString('en', { month: 'short' }), long: new Date(k + '-15').toLocaleDateString('en', { month: 'long', year: 'numeric' }), sum: sums.get(k) ?? 0 }));
	});
	const HIGH = 150;
	const top = $derived(Math.max(0, ...months.map((m) => m.sum)));
	const low = $derived(Math.min(0, ...months.map((m) => m.sum)));
	const y = $derived((v: number) => ((top - v) / (top - low || 1)) * HIGH);
	let hover = $state<number | null>(null);

	const byItem = $derived.by(() => {
		const items = new Map<string, { name: string; image: string | null; sum: number; sold: number; bought: number }>();
		for (const t of data.trades) {
			const i = items.get(t.name) ?? { name: t.name, image: t.image, sum: 0, sold: 0, bought: 0 };
			i.sum += signed(t);
			i[t.kind === 'sell' ? 'sold' : 'bought'] += t.quantity;
			items.set(t.name, i);
		}
		return [...items.values()].sort((a, b) => b.sum - a.sum);
	});
	let view = $state<'log' | 'items'>('log');
	let adding = $state(false);
	let problem = $state('');
	const empty = () => ({ kind: 'sell', name: '', quantity: 1, platinum: null as number | null, date: today(), notes: '', move: true });
	let form = $state(empty());
	const items = $derived([...data.items, ...data.extras.flatMap((x) => ranksOf(x).map((rank) => ({ id: keyOf(x.id, rank), name: rankedName(x, rank) })))]);
	const item = $derived(items.find((i) => i.name.toLowerCase() === form.name.trim().toLowerCase())?.id ?? null);
	async function run(action: string, body: object) {
		problem = '';
		try {
			await send(action, body);
			await invalidateAll();
			return true;
		} catch (e) {
			problem = (e as Problem).message;
			return false;
		}
	}
	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (await run('trade', { ...form, item })) { form = empty(); adding = false; }
	}
	let editing = $state<string | null>(null);
	let notes = $state('');
</script>

{#snippet picture(file: string | null)}{#if file}<Picture {file} size={44} />{:else}<span class="emblem"><Icon name="swap" /></span>{/if}{/snippet}

<div class="head"><TradesTitle current="trades" /><button type="button" class="primary" onclick={() => (adding = true)}><Icon name="plus" />Log a trade</button></div>
<div class="stack">
	<div aria-live="polite">{#if problem && !adding}<p class="notice error">{problem}</p>{/if}</div>
	{#if data.trades.length}
		<HeroFigure title="Profit" amount="{total > 0 ? '+' : total < 0 ? '−' : ''}{Math.abs(total).toLocaleString('en')}" unit="platinum" text="{earned.toLocaleString('en')} p earned, {(earned - total).toLocaleString('en')} p spent" art={[...new Set(data.trades.flatMap((t) => t.image ?? []))].slice(0, 4)} />
		{#if months.length}<section class="card">
				<h2>Profit per month</h2>
				<div class="chart" role="group" aria-label="Profit per month">
					<div class="axis small" style="height: {HIGH}px"><span style="top: {y(top)}px">{top ? top.toLocaleString('en') : ''}</span><span style="top: {y(0)}px">0</span>{#if low}<span style="top: {y(low)}px">−{Math.abs(low).toLocaleString('en')}</span>{/if}</div>
					<div class="plot" style="height: {HIGH}px">
						<i class="zero" style="top: {y(0)}px"></i>
						{#each months as m, i (m.key)}
							<button type="button" class="slot" aria-label="{m.long}: {plus(m.sum)}" onpointerenter={() => (hover = i)} onpointerleave={() => (hover = null)} onfocus={() => (hover = i)} onblur={() => (hover = null)}>
								{#if m.sum}<i class={['column', { minus: m.sum < 0 }]} style="top: {Math.min(y(0), y(m.sum))}px; height: {Math.max(2, Math.abs(y(m.sum) - y(0)))}px"></i>{/if}
								{#if hover === i}<span class={['tip', { last: i > months.length / 2 }]}><strong>{plus(m.sum)}</strong>{m.long}</span>{/if}
							</button>
						{/each}
					</div>
					<div class="months small">{#each months as m (m.key)}<span>{m.name}</span>{/each}</div>
				</div>
				<details><summary class="small">As a table</summary><table class="small"><thead><tr><th>Month</th><th>Profit</th></tr></thead><tbody>{#each months as m (m.key)}<tr><td>{m.long}</td><td>{plus(m.sum)}</td></tr>{/each}</tbody></table></details>
		</section>{/if}
		<div class="segments"><button type="button" aria-pressed={view === 'log'} onclick={() => (view = 'log')}>Log</button><button type="button" aria-pressed={view === 'items'} onclick={() => (view = 'items')}>Per item</button></div>
		<ul class="card rows list">
			{#if view === 'items'}
				{#each byItem as i (i.name)}<li class="line">{@render picture(i.image)}<span class="grow"><strong>{i.name}</strong><span class="small">{[i.sold && `${i.sold} sold`, i.bought && `${i.bought} bought`].filter(Boolean).join(', ')}</span></span><span class="number"><strong>{plus(i.sum)}</strong></span></li>{/each}
			{:else}
				{#each data.trades as t (t.id)}
					<li class="line">
						{@render picture(t.image)}
						<span class="grow"><strong>{t.name}{#if t.quantity > 1}{` ×${t.quantity}`}{/if}</strong><span class="small">{t.kind === 'sell' ? 'Sold' : 'Bought'} {new Date(t.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{#if t.notes && editing !== t.id} · {t.notes}{/if}</span>
							{#if editing === t.id}<form class="inline" onsubmit={async (e) => { e.preventDefault(); if (await run('notes', { id: t.id, notes })) editing = null; }}><TextBox label="Notes" maxlength={500} bind:value={notes} /><button class="icon" aria-label="Save notes" title="Save"><Icon name="check" /></button></form>{/if}</span>
						<span class="number"><strong>{plus(signed(t))}</strong></span>
						<IconButton type="button" class="quiet" icon="list" label="Notes for {t.name}" onclick={() => { editing = editing === t.id ? null : t.id; notes = t.notes; }} />
						<IconButton type="button" class="quiet" icon="undo" label="Undo this trade" onclick={() => { if (confirm(t.fromSale ? `Undo this? ${t.name} goes back to your parts and is for sale again.` : t.moved ? 'Undo this trade? Your parts change back too.' : 'Delete this trade?')) void run('undo', { id: t.id }); }} />
					</li>
				{/each}
			{/if}
		</ul>
	{:else}<Empty icon="clock" title="No trades yet" text="Sales you mark as sold show up here, and you can log others yourself." />{/if}
</div>
{#if adding}
	<Drawer title="Log a trade" label="Log a trade" unsaved={!!form.name} onclose={() => (adding = false)}>
		<form class="form fill" onsubmit={add}>
			{#if problem}<p class="notice error" role="alert">{problem}</p>{/if}
			<div class="segments"><button type="button" aria-pressed={form.kind === 'sell'} onclick={() => (form.kind = 'sell')}>Sold</button><button type="button" aria-pressed={form.kind === 'buy'} onclick={() => (form.kind = 'buy')}>Bought</button></div>
			<label>Item<TextBox label="Item" list="items" required maxlength={120} bind:value={form.name} autocomplete="off" /></label>
			<datalist id="items">{#if form.name.trim().length > 1}{#each items.filter((i) => i.name.toLowerCase().includes(form.name.trim().toLowerCase())).slice(0, 12) as i (i.id)}<option value={i.name}></option>{/each}{/if}</datalist>
			<div class="row">
				<label>Quantity<input type="number" min="1" max="9999" required bind:value={form.quantity} /></label>
				<label>Platinum in total<input type="number" min="0" required bind:value={form.platinum} /></label>
				<label>Date<input type="date" required max={today()} bind:value={form.date} /></label>
			</div>
			<label>Notes<TextBox label="Notes" maxlength={500} bind:value={form.notes} /></label>
			{#if item}<label class="check"><input type="checkbox" bind:checked={form.move} />{form.kind === 'sell' ? 'Take it out of my parts' : 'Add it to my parts'}</label>{/if}
			<div class="actions"><button class="primary">Save trade</button></div>
		</form>
	</Drawer>
{/if}

<style>
	h2 { margin-bottom: 14px; }
	.stack > :global(.hero) { margin: 0; }
	.stack > [aria-live]:not(:has(*)) { position: absolute; }
	.fill { flex: 1; align-content: start; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; }
	.list { padding: 6px 12px; }
	.list .line { padding-inline: 4px; }
	.chart { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 10px; }
	.axis { position: relative; min-width: 44px; text-align: right; }
	.axis span { position: absolute; right: 0; translate: 0 -50%; }
	.plot { position: relative; display: flex; }
	.zero { position: absolute; left: 0; right: 0; height: 1px; background: var(--edge); }
	.slot { position: relative; flex: 1; min-width: 0; min-height: 0; height: 100%; padding: 0; background: none; border: 0; border-radius: 4px; }
	.slot:hover, .slot:focus-visible { background: var(--raised); }
	.column { position: absolute; left: 50%; width: min(24px, calc(100% - 4px)); translate: -50% 0; background: var(--accent); border-radius: 4px 4px 0 0; }
	.column.minus { border-radius: 0 0 4px 4px; }
	.tip { position: absolute; z-index: 2; top: 4px; left: 50%; display: grid; padding: 6px 10px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; font-size: 13px; font-weight: 400; color: var(--muted); text-align: left; pointer-events: none; }
	.tip.last { left: auto; right: 50%; }
	.tip strong { color: var(--text); }
	.months { grid-column: 2; display: flex; }
	.months span { flex: 1; text-align: center; min-width: 0; overflow: hidden; }
	details { margin-top: 14px; }
	table { margin-top: 6px; border-spacing: 0; }
	th, td { padding: 3px 24px 3px 0; text-align: left; }
	td:last-child { text-align: right; }
</style>
