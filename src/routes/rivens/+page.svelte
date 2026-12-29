<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { ago, Problem, send } from '#lib/client.svelte.ts';
	import Drawer from '#lib/components/Drawer.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import NoData from '#lib/components/NoData.svelte';
	import Picker from '#lib/components/Picker.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import { advise, ALSO, baseValue, display, fit, FIT_NAMES, fitsWith, grade, isFaction, isReversed, problemWith, range, sizeOf, unitOf, usableOn, type Advice, type EnteredStat, type Grade } from '#lib/riven.ts';
	import type { RivenEstimate } from '#lib/server/catalog.ts';
	import type { StoredRiven } from '#lib/server/store.ts';
	let { data } = $props();

	interface Line { slug: string; value: number | null }
	const empty = (): Line => ({ slug: '', value: null });
	const blank = () => ({ id: null as string | null, weapon: '', rank: 8 as number | null, rolls: 0 as number | null, buffs: [empty(), empty(), empty()], curse: empty() });
	const VERDICT: Record<Advice['verdict'], string> = { keep: 'Keep it', better: 'Good, but can be better', reroll: 'Roll again', unsure: 'Not enough data' };
	const CLASS = { rifle: 'Rifle', shotgun: 'Shotgun', pistol: 'Pistol', archgun: 'Archgun', melee: 'Melee' };
	let form = $state(blank());
	let open = $state(false);
	let problem = $state('');
	let panel = $state<HTMLElement>();
	let saver = $state<HTMLButtonElement>();

	const weapons = $derived(new Map(data.weapons.map((w) => [w.slug, w])));
	const nameOf = (slug: string) => data.stats.find((s) => s.slug === slug)?.name ?? slug;
	const weaponName = (slug: string) => weapons.get(slug)?.name ?? slug;
	const weapon = $derived(weapons.get(form.weapon) ?? null);

	const judge = (r: { weapon: string; rank: number; rolls: number; stats: EnteredStat[] }) => {
		const w = weapons.get(r.weapon);
		if (!w) return null;
		const riven = { cls: w.cls, rank: r.rank, stats: r.stats };
		return { grades: grade(riven), fits: r.stats.map((s) => fit(s.slug, w.cls, w.best)), advice: advise(riven, r.rolls, w.best, nameOf) };
	};
	const rivens = $derived(data.rivens.map((r) => ({ r, w: weapons.get(r.weapon) ?? null, judged: judge(r) })));
	const TABS = [['all', 'All'], ['keep', 'Keep'], ['better', 'Can be better'], ['reroll', 'Roll again']] as const;
	let tab = $state<(typeof TABS)[number][0]>('all');
	const inTab = (t: string) => rivens.filter((x) => t === 'all' || x.judged?.advice.verdict === t);
	const listed = $derived(inTab(tab));

	// Everything below follows the form while typing. Only saving and prices ask the server.
	const lines = $derived([...form.buffs.map((b) => ({ ...b, curse: false })), { ...form.curse, curse: true }].filter((s) => s.slug));
	const stats = $derived(lines.map((s) => ({ ...s, value: Number(s.value ?? 0) })));
	const complete = $derived(!!weapon && lines.length > 1 && lines.every((s) => s.value !== null));
	const wrong = $derived(weapon ? problemWith({ cls: weapon.cls, rank: form.rank ?? -1, stats }, data.stats) : 'Choose a weapon.');
	const now = $derived({ id: form.id, weapon: form.weapon, rank: form.rank ?? 0, rolls: form.rolls ?? 0, stats });
	const result = $derived(complete && !wrong ? judge(now) : null);
	const grades = $derived(weapon ? grade({ cls: weapon.cls, rank: now.rank, stats }) : []);
	const gradeOf = (slug: string) => grades.find((g) => g.slug === slug);
	const buffCount = $derived(form.buffs.filter((b) => b.slug).length);
	const possible = (s: Line, curse: boolean) => {
		const r = weapon && s.slug ? range(s.slug, weapon.cls, buffCount, form.curse.slug ? 1 : 0, curse, now.rank) : null;
		return r ? `${display(s.slug, r.low, curse)} to ${display(s.slug, r.high, curse)}` : '';
	};
	const hint = (slug: string, curse: boolean) => (!slug ? '' : isFaction(slug) ? (curse ? 'x0.6' : 'x1.5') : (curse !== isReversed(slug) ? '−' : '+') + unitOf(slug));
	const weaponOptions = $derived(data.weapons.map((w) => ({ id: w.slug, name: w.name, note: CLASS[w.cls] })));
	/** What can still be on this riven. */
	const options = (own: string, curse: boolean) => !weapon ? [] : data.stats
		.filter((s) => s.slug === own || (usableOn(s, weapon.cls, curse) && !lines.some((l) => l.slug === s.slug)))
		.map((s) => ({ id: s.slug, name: s.name, also: ALSO[s.slug], note: baseValue(s.slug, weapon.cls) === null ? 'no data' : undefined }));

	const key = (r: object) => JSON.stringify(r);
	let kept = $state('');
	const same = $derived(!!form.id && kept === key(now));
	const priceKey = $derived(key([form.weapon, form.rolls, form.buffs.map((b) => b.slug)]));
	let estimate = $state.raw<{ key: string; found: RivenEstimate | null } | null>(null);
	const priced = $derived(estimate?.key === priceKey ? estimate : null);

	async function save() {
		problem = '';
		if (wrong) return void (problem = wrong);
		try {
			form.id = (await send<{ id: string }>('riven', now)).id;
			kept = key(now);
			await invalidateAll();
		} catch (e) {
			problem = (e as Problem).message;
		}
	}
	async function price() {
		const asked = priceKey;
		problem = '';
		estimate = { key: asked, found: null };
		try {
			const found = await send<RivenEstimate>('estimate', now);
			if (estimate?.key === asked) estimate = { key: asked, found };
		} catch (e) {
			estimate = null;
			problem = (e as Problem).message;
		}
	}
	async function remove(r: StoredRiven) {
		if (!confirm(`Delete the ${weaponName(r.weapon)} riven?`)) return;
		await send('riven-delete', { id: r.id }).catch((e) => (problem = e.message));
		if (form.id === r.id) open = false;
		await invalidateAll();
	}
	const fields = () => [...(panel?.querySelectorAll<HTMLElement>('input[data-field]:not(:disabled)') ?? []), ...(saver && !saver.disabled ? [saver] : [])];
	/** Goes on to the next field, so that a riven can be entered without the mouse. */
	async function next() {
		const all = fields();
		const i = all.indexOf(document.activeElement as HTMLElement);
		await tick(); // choosing something can unlock the next one
		const after = fields();
		after[after.indexOf(all[i]) + 1]?.focus();
	}
	async function start() {
		form = blank();
		problem = '';
		open = true;
		await tick();
		fields()[0]?.focus();
	}
	function show(r: StoredRiven) {
		const buffs: Line[] = r.stats.filter((s) => !s.curse).map(({ slug, value }) => ({ slug, value }));
		while (buffs.length < 3) buffs.push(empty());
		const curse = r.stats.find((s) => s.curse);
		form = { id: r.id, weapon: r.weapon, rank: r.rank, rolls: r.rolls, buffs, curse: curse ? { slug: curse.slug, value: curse.value } : empty() };
		kept = key(now);
		problem = '';
		open = true;
	}
	/** Stats the new weapon cannot have go away. */
	function fresh() {
		for (const [s, curse] of [...form.buffs.map((b) => [b, false] as const), [form.curse, true] as const]) {
			const stat = data.stats.find((x) => x.slug === s.slug);
			if (weapon && stat && !usableOn(stat, weapon.cls, curse)) Object.assign(s, empty());
		}
		void next();
	}
</script>

<svelte:head><title>Rivens – Voidstock</title></svelte:head>

{#snippet letter(g: Grade | undefined)}
	<b class={['letter', g?.status === 'ok' && g.quality! >= 0.8 && 'high']} title={g?.status === 'ok' ? `${Math.round(g.quality! * 100)}% of the best roll` : g?.status === 'outside' ? 'Not possible here' : 'No data'}>{g?.letter ?? (g?.status === 'outside' ? '!' : '–')}</b>
{/snippet}

{#snippet line(s: Line, label: string, curse: boolean)}
	{const g = $derived(s.slug && s.value !== null ? gradeOf(s.slug) : undefined)}
	{const f = $derived(weapon && s.slug ? fit(s.slug, weapon.cls, weapon.best) : null)}
	<div class="stat">
		<Picker {label} placeholder={label} options={options(s.slug, curse)} disabled={!weapon} bind:value={() => s.slug, (v) => { if (v !== s.slug) s.value = null; s.slug = v; }} onchoose={next} />
		<input type="number" step="any" inputmode="text" data-field aria-label="{label}: value" placeholder={hint(s.slug, curse)} bind:value={s.value} disabled={!s.slug} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void next(); } }} />
		{@render letter(g)}
		{#if s.slug}
			<div class="about">
				{#if g?.status === 'ok'}<div class="bar"><i style="width: {Math.max(3, Math.round(g.quality! * 100))}%"></i></div>{/if}
				{#if g?.status === 'outside'}
					{const other = $derived(fitsWith(s.slug, weapon!.cls, s.value!, curse, now.rank))}
					{#if other.length}<p class="small">This number fits a riven with {other.join(' or ')}.</p>{:else}<p class="small warn">Not possible here. Check the number and the rank.</p>{/if}
				{/if}
				<p class="small">{#if possible(s, curse)}<span class="nowrap">{possible(s, curse)}</span>{:else if weapon && baseValue(s.slug, weapon.cls) === null}No data for this stat on this weapon{/if}{#if f}{possible(s, curse) || baseValue(s.slug, weapon!.cls) === null ? '. ' : ''}<strong>{curse ? 'As a buff: ' : ''}{FIT_NAMES[f.fit]}.</strong> {f.why}{/if}</p>
			</div>
		{/if}
	</div>
{/snippet}

<div class="head">
	<h1>Rivens</h1>
	{#if data.rivens.length > 1}<div class="segments" role="group" aria-label="Rivens">{#each TABS as [id, name] (id)}<button type="button" aria-pressed={tab === id} onclick={() => (tab = id)}>{name} ({inTab(id).length})</button>{/each}</div>{/if}
	<button type="button" class="primary add" onclick={start}><Icon name="plus" />Add a riven</button>
</div>
{#if !data.weapons.length}<NoData />{:else}
<div>
		{#if !data.rivens.length}
			<section class="card welcome">
				<span class="emblem"><Icon name="riven" /></span>
				<h2>Is your riven worth keeping?</h2>
				<p>Enter it as the game shows it. Every number gets a grade, and you see whether the stats suit the weapon and what others ask for it.</p>
				<button type="button" onclick={start}>Enter the first one</button>
			</section>
		{/if}
		<ul class="cards">
			{#each listed as { r, w, judged } (r.id)}
				<li class={['card', 'riven', 'rise', { current: open && form.id === r.id }]}>
					<div class="top">
						<span class="mark"><Icon name="riven" /></span>
						<Picture file={w?.image ?? null} size={64} />
						<span class="grow"><button type="button" class="name" aria-current={open && form.id === r.id} onclick={() => show(r)}>{weaponName(r.weapon)}</button><span class="small">Rank {r.rank}, {r.rolls} {r.rolls === 1 ? 'roll' : 'rolls'}</span></span>
						<span class="bin"><IconButton type="button" class="quiet" icon="bin" label="Delete the {weaponName(r.weapon)} riven" onclick={() => remove(r)} /></span>
					</div>
					<ul class="lines">
						{#each r.stats as s, i (s.slug)}<li>{@render letter(judged?.grades[i])}<span class={['grow', { curse: s.curse }]}>{nameOf(s.slug)}</span><strong>{display(s.slug, sizeOf(s.slug, s.value), s.curse)}</strong></li>{/each}
					</ul>
					{#if judged}<p class="why"><span class={['badge', { accent: judged.advice.verdict === 'keep' }]}>{VERDICT[judged.advice.verdict]}</span><span class="small">{judged.advice.short}</span></p>{/if}
				</li>
			{:else}{#if data.rivens.length}<li class="empty">None of your rivens.</li>{/if}{/each}
		</ul>
</div>
{#if open}
	<Drawer title={form.id ? weaponName(form.weapon) : 'New riven'} label="Rate a riven" unsaved={!!form.weapon && !same} onclose={() => (open = false)}>
		<div class="body" bind:this={panel}>
			{#if weapon?.image}<div class="stage"><Picture file={weapon.image} size={112} /></div>{/if}
			<form id="riven" class="stack" novalidate onsubmit={(e) => { e.preventDefault(); void save(); }}>
				<div class="field"><span>Weapon</span><Picker label="Weapon" placeholder="Search" options={weaponOptions} bind:value={form.weapon} onchoose={fresh} /></div>
				<div class="pair"><label>Rank<input type="number" min="0" max="8" bind:value={form.rank} /></label><label>Rolls<input type="number" min="0" bind:value={form.rolls} /></label></div>
				<fieldset><legend>Buffs</legend>{#each form.buffs as b, i (i)}{@render line(b, i === 2 ? 'Third buff, if any' : `Buff ${i + 1}`, false)}{/each}</fieldset>
				<fieldset><legend>Curse</legend>{@render line(form.curse, 'Curse, if any', true)}</fieldset>
				{#if result}
					<div class={['verdict', result.advice.verdict]} role="status"><strong>{VERDICT[result.advice.verdict]}</strong>{#each result.advice.reasons as r (r)}<p class="small">{r}</p>{/each}{#if weapon?.best}<p class="small">Judged by {weapon.best.name}, the strongest variant.</p>{/if}</div>
				{/if}
				<div aria-live="polite">{#if problem || (complete && wrong)}<p class="notice error">{problem || wrong}</p>{/if}</div>
			</form>
			{#if result && priced}
				{#if !priced.found}<p class="small" role="status">Searching. This can take some seconds.</p>
				{:else}
					<div class="stack prices">
						{#if priced.found.asking}<p><strong>About {priced.found.asking.middle} p</strong><span class="small">Based on asking prices: {priced.found.asking.count} rivens with these buffs, from {priced.found.asking.low} p, {ago(priced.found.asking.at)}. Rolls and curse are not compared.</span></p>{/if}
						{#if priced.found.problem}<p class="small">{priced.found.problem}</p>{/if}
						{#if priced.found.trades}<p><strong>{Math.round(priced.found.trades.median)} p</strong><span class="small">Median of real trades last week, for any {priced.found.trades.rerolled ? 'rolled' : 'unrolled'} riven of this weapon ({priced.found.trades.min} to {priced.found.trades.max} p). Source: Digital Extremes.</span></p>{/if}
					</div>
				{/if}
			{/if}
		</div>
		<div class="actions end"><button form="riven" class="primary" bind:this={saver} disabled={!result || same}>{same ? 'Saved' : 'Save'}</button>{#if result && !priced}<button type="button" onclick={price}><Icon name="search" />Estimate the price</button>{/if}</div>
	</Drawer>
{/if}
{/if}

<style>
	.head h1 { margin-right: auto; }
	.welcome { display: grid; justify-items: center; gap: 10px; max-width: 520px; margin: 24px auto; padding: 28px 24px; text-align: center; }
	.welcome p { color: var(--muted); }
	.welcome button { margin-top: 6px; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px; align-items: stretch; }
	.cards > .empty { grid-column: 1 / -1; }
	.riven { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 0 14px 14px; overflow: hidden; }
	.why { display: grid; justify-items: start; gap: 4px; margin-top: auto; }
	.riven.current { outline: 2px solid var(--accent); outline-offset: -1px; }
	/* The purple of a riven, cut at June's 20 degrees. */
	.top { position: relative; display: flex; align-items: center; gap: 12px; margin: 0 -14px; padding: 10px 6px 10px 14px; background: linear-gradient(110deg, var(--tint) 62%, transparent 62.3%); }
	/* The riven symbol, large and faint behind the weapon. */
	.mark { position: absolute; left: 1px; top: 50%; translate: 0 -50%; color: var(--accent); opacity: 0.22; }
	.mark :global(svg) { width: 90px; height: 90px; stroke-width: 1; }
	.top :global(:is(img, i)) { position: relative; }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; font-size: 17px; font-weight: 700; text-align: left; white-space: normal; }
	.name:hover { color: var(--accent); }
	/* The whole card opens it. */
	.name::after { content: ''; position: absolute; inset: 0 0 -600px; }
	.top .small { display: block; }
	.bin { position: relative; z-index: 1; align-self: flex-start; }
	.lines { display: grid; gap: 6px; }
	.lines li { display: flex; align-items: center; gap: 10px; font-size: 14px; }
	.curse { color: var(--muted); }
	.letter { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 7px; background: var(--raised); color: var(--muted); font-size: 15px; }
	.letter.high { background: var(--tint); color: var(--accent); }
	.warn { color: var(--warn); }
	.body { display: grid; flex: 1; align-content: start; gap: 16px; min-height: 0; padding: 16px 20px 20px; overflow-y: auto; overscroll-behavior: contain; }
	.end { flex: none; padding: 12px 20px; border-top: 1px solid var(--line); }
	.stage { display: grid; place-items: center; padding: 10px; border-radius: 8px; background: linear-gradient(110deg, #2b1a57, #55349a 60%, #6b43b8); }
	.field { display: grid; gap: 6px; font-weight: 600; font-size: 14px; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	fieldset { display: grid; gap: 10px; min-width: 0; border: 0; }
	legend { padding: 0 0 4px; font-weight: 600; font-size: 14px; }
	.stat { display: grid; grid-template-columns: minmax(0, 1fr) 92px 28px; gap: 6px 8px; align-items: start; }
	.stat > .letter { margin-top: 6px; }
	.about { grid-column: 1 / -1; display: grid; gap: 4px; margin-bottom: 4px; }
	.about .bar { height: 5px; }
	.nowrap { white-space: nowrap; }
	.verdict { padding: 12px 14px; background: var(--raised); border-radius: 8px; }
	.verdict.keep { background: var(--tint); }
	.verdict > strong { font-size: 18px; }
	.prices .small { display: block; }
	.prices strong { font-size: 18px; }
</style>
