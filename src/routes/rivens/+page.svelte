<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { ago, Problem, send } from '#lib/client.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import TextBox from '#lib/components/TextBox.svelte';
	import { baseValue, FIT_NAMES, isFaction, isReversed, isSpliced, unitOf, type Advice, type Fit, type Grade } from '#lib/riven.ts';
	import type { WeaponStats } from '#lib/types.ts';
	import type { RivenEstimate } from '#lib/server/catalog.ts';
	import type { StoredRiven } from '#lib/server/store.ts';
	let { data } = $props();

	interface Line { slug: string; value: number | null }
	const blank = () => ({ id: null as string | null, weapon: '', rank: 8, rolls: 0, buffs: [{ slug: '', value: null }, { slug: '', value: null }, { slug: '', value: null }] as Line[], curse: { slug: '', value: null } as Line });
	let form = $state(blank());
	let open = $state(false);
	let problem = $state('');
	let result = $state.raw<{ grades: Grade[]; fits: ({ fit: Fit; why: string } | null)[]; advice: Advice; best: WeaponStats | null } | null>(null);
	let estimate = $state.raw<RivenEstimate | 'loading' | null>(null);
	let rated = $state('');

	const weapon = $derived(data.weapons.find((w) => w.name.toLowerCase() === form.weapon.trim().toLowerCase()) ?? null);
	const nameOf = (slug: string) => data.stats.find((s) => s.slug === slug)?.name ?? slug;
	const weaponName = (slug: string) => data.weapons.find((w) => w.slug === slug)?.name ?? slug;
	const choices = $derived(weapon ? data.stats.filter((s) => !s.only || s.only.some((t) => (weapon.cls === 'pistol' ? ['pistol', 'kitgun'] : weapon.cls === 'melee' ? ['melee', 'zaw'] : [weapon.cls]).includes(t))) : []);
	const body = $derived({ id: form.id, weapon: weapon?.slug, rank: form.rank, rolls: form.rolls, stats: [...form.buffs.filter((b) => b.slug).map((b) => ({ ...b, curse: false })), ...(form.curse.slug ? [{ ...form.curse, curse: true }] : [])] });
	const changed = $derived(rated !== JSON.stringify({ ...body, id: null }));
	const hint = (slug: string, curse: boolean) => (!slug ? '' : isFaction(slug) ? (curse ? 'x0.6' : 'x1.5') : (curse !== isReversed(slug) ? '−' : '+') + unitOf(slug));

	async function rate() {
		problem = '';
		if (!weapon) return void (problem = 'Choose a weapon from the list.');
		try {
			result = await send('rate', body);
			rated = JSON.stringify({ ...body, id: null });
			estimate = null;
		} catch (e) {
			result = null;
			problem = (e as Problem).message;
		}
	}
	async function save() {
		problem = '';
		try {
			form.id = (await send<{ id: string }>('riven', body)).id;
			await invalidateAll();
		} catch (e) {
			problem = (e as Problem).message;
		}
	}
	async function price() {
		estimate = 'loading';
		try {
			estimate = await send<RivenEstimate>('estimate', body);
		} catch (e) {
			estimate = null;
			problem = (e as Problem).message;
		}
	}
	async function remove(r: StoredRiven) {
		if (!confirm(`Delete the ${weaponName(r.weapon)} riven?`)) return;
		await send('riven-delete', { id: r.id }).catch((e) => (problem = e.message));
		if (form.id === r.id) start();
		open = false;
		await invalidateAll();
	}
	function start() {
		form = blank();
		result = null;
		estimate = null;
		problem = '';
		open = true;
	}
	function show(r: StoredRiven) {
		const buffs = r.stats.filter((s) => !s.curse).map(({ slug, value }) => ({ slug, value: value as number | null }));
		while (buffs.length < 3) buffs.push({ slug: '', value: null });
		const curse = r.stats.find((s) => s.curse);
		form = { id: r.id, weapon: weaponName(r.weapon), rank: r.rank, rolls: r.rolls, buffs, curse: curse ? { slug: curse.slug, value: curse.value } : { slug: '', value: null } };
		open = true;
		void rate();
	}
</script>

<svelte:head><title>Rivens – Voidstock</title></svelte:head>

{#snippet line(s: Line, label: string, curse: boolean)}
	<div class="stat">
		<select aria-label={label} bind:value={s.slug} disabled={!weapon}>
			<option value="">{curse ? 'No curse' : label}</option>
			{#each choices.filter((c) => (curse ? !c.positiveOnly && !isSpliced(c.slug) : !c.negativeOnly)) as c (c.slug)}<option value={c.slug}>{c.name}{weapon && baseValue(c.slug, weapon.cls) === null ? ' (no data)' : ''}</option>{/each}
		</select>
		<input type="number" step="any" aria-label="{label}: value" placeholder={hint(s.slug, curse)} bind:value={s.value} disabled={!s.slug} />
	</div>
{/snippet}

<div class="head"><h1>Rivens</h1><IconButton type="button" class="primary" icon="plus" label="Rate a riven" onclick={start} /></div>
<div class={['split', { open, single: !open }]}>
	<ul class="card rows list">
		{#each data.rivens as r (r.id)}
			<li class="item">
				<button type="button" class="line" aria-current={form.id === r.id && open} onclick={() => show(r)}><span class="grow"><strong>{weaponName(r.weapon)}</strong><span class="small">{r.stats.map((s) => (s.curse ? '−' : '') + nameOf(s.slug)).join(', ')}</span></span><span class="small number">rank {r.rank}<br />{r.rolls} {r.rolls === 1 ? 'roll' : 'rolls'}</span></button>
				<IconButton type="button" class="quiet" icon="bin" label="Delete the {weaponName(r.weapon)} riven" onclick={() => remove(r)} />
			</li>
		{:else}<li class="empty">No rivens saved yet.</li>{/each}
	</ul>
	{#if open}
		<section class="card detail" aria-label="Rate a riven">
			<div class="between"><h2>{form.id ? weaponName(weapon?.slug ?? '') : 'Rate a riven'}</h2><IconButton type="button" class="quiet" icon="cross" label="Close" onclick={() => (open = false)} /></div>
			<form class="stack" onsubmit={(e) => { e.preventDefault(); void rate(); }}>
				<label>Weapon<TextBox label="Weapon" list="weapons" required autocomplete="off" bind:value={form.weapon} /></label>
				<datalist id="weapons">{#if form.weapon.length > 1 && !weapon}{#each data.weapons.filter((w) => w.name.toLowerCase().includes(form.weapon.toLowerCase())).slice(0, 12) as w (w.slug)}<option value={w.name}></option>{/each}{/if}</datalist>
				<div class="row"><label>Rank<input type="number" min="0" max="8" required bind:value={form.rank} /></label><label>Rolls<input type="number" min="0" required bind:value={form.rolls} /></label></div>
				<fieldset><legend>Buffs</legend>{#each form.buffs as b, i (i)}{@render line(b, i === 2 ? 'Third buff, if any' : `Buff ${i + 1}`, false)}{/each}</fieldset>
				<fieldset><legend>Curse</legend>{@render line(form.curse, 'Curse', true)}</fieldset>
				<div aria-live="polite">{#if problem}<p class="notice error">{problem}</p>{/if}</div>
				<div class="actions"><button class="primary">Rate</button>{#if result && !changed}<button type="button" onclick={save}>Save</button>{/if}</div>
			</form>
			{#if result && !changed}
				<div class={['verdict', result.advice.verdict]}><strong>{{ keep: 'Keep it', reroll: 'Roll again', unsure: 'Not enough data' }[result.advice.verdict]}</strong>{#each result.advice.reasons as r (r)}<p class="small">{r}</p>{/each}</div>
				<ul class="rows">
					{#each result.grades as g, i (g.slug)}
						<li class="grade">
							<b class="letter" title={g.quality === null ? '' : `${Math.round(g.quality * 100)}% of the best roll`}>{g.letter ?? '–'}</b>
							<span class="grow"><strong>{nameOf(g.slug)}{g.curse ? ' (curse)' : ''}</strong>
								<span class="small">{#if g.status === 'no data'}No data for this stat on this weapon{:else if g.status === 'outside'}Not possible here, the range is {g.range![0]} to {g.range![1]}. Check the numbers and the rank{:else}{Math.round(g.quality! * 100)}%{g.margin > 0.05 ? ` ±${Math.round(g.margin * 100)}` : ''} of {g.range![0]} to {g.range![1]}{/if}</span>
								{#if result.fits[i]}<span class="small">{g.curse ? 'As a buff: ' : ''}{FIT_NAMES[result.fits[i]!.fit].toLowerCase()}. {result.fits[i]!.why}</span>{/if}</span>
						</li>
					{/each}
				</ul>
				{#if result.best}<p class="small">Judged by {result.best.name}, the strongest variant.</p>{/if}
				{#if estimate === 'loading'}<p class="small" role="status">Searching. This can take some seconds.</p>
				{:else if estimate}
					<div class="stack prices">
						{#if estimate.asking}<p><strong>About {estimate.asking.middle} p</strong><span class="small">Based on asking prices: {estimate.asking.count} rivens with these buffs, from {estimate.asking.low} p, {ago(estimate.asking.at)}. Rolls and curse are not compared.</span></p>{/if}
						{#if estimate.problem}<p class="small">{estimate.problem}</p>{/if}
						{#if estimate.trades}<p><strong>{Math.round(estimate.trades.median)} p</strong><span class="small">Median of real trades last week, for any {estimate.trades.rerolled ? 'rolled' : 'unrolled'} riven of this weapon ({estimate.trades.min} to {estimate.trades.max} p). Source: Digital Extremes.</span></p>{/if}
					</div>
				{:else}<button type="button" onclick={price}><Icon name="search" />Estimate the price</button>{/if}
			{/if}
		</section>
	{/if}
</div>

<style>
	.list { padding: 6px; }
	.item { display: flex; align-items: center; }
	.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	fieldset { display: grid; gap: 8px; border: 0; }
	legend { padding: 0 0 4px; font-weight: 600; font-size: 14px; }
	.stat { display: grid; grid-template-columns: minmax(0, 1fr) 104px; gap: 8px; }
	.verdict { padding: 12px 14px; background: var(--raised); border-radius: 8px; }
	.verdict.keep { background: var(--tint); }
	.verdict strong { font-size: 18px; }
	.grade { display: flex; gap: 12px; padding: 10px 0; }
	.letter { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 8px; background: var(--tint); color: var(--accent); font-size: 18px; }
	.grade .small, .prices .small { display: block; }
	.prices strong { font-size: 18px; }
	.row { grid-template-columns: 1fr 1fr; }
</style>
