<script lang="ts">
	// One suggestion for mastery: what it is, what is missing in one line, and what to tick off. A tap shows the rest.
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import Picture from './Picture.svelte';
	import { gist, type Suggestion, type Suggestions } from '#lib/mastery.ts';
	let { s, group, goal, onopen, ongoal, oncrafted, onmastered }: { s: Suggestion; group: keyof Suggestions; goal: boolean; onopen: () => void; ongoal: () => void; oncrafted: () => void; onmastered: () => void } = $props();
</script>

<li class={['card', { opens: group !== 'level' }]}>
	<div class="top">
		<Picture file={s.image} size={56} />
		<span class="grow">
			{#if group === 'level'}<strong>{s.name}</strong><span class="small">Crafted, only needs levelling</span>
			{:else}<button type="button" class="name" aria-haspopup="dialog" onclick={onopen}>{s.name}</button><span class="small">{gist(s, group)}</span>{/if}
		</span>
	</div>
	<div class="bottom">
		<strong class="points" title="Mastery points">+{s.points.toLocaleString('en')}</strong>
		{#if group === 'finish'}<div class="bar"><i style="width: {Math.round((s.have / s.need) * 100)}%"></i></div><span class="small">{s.have} of {s.need}</span>{:else}<span class="grow"></span>{/if}
		{#if group === 'level'}<button type="button" aria-label="{s.name} is mastered" onclick={onmastered}><Icon name="check" />Mastered</button>
		{:else}
			{#if group === 'craft'}<button type="button" aria-label="{s.name} is crafted" onclick={oncrafted}><Icon name="hammer" />Crafted</button>{/if}
			<IconButton type="button" class={goal ? 'goal' : 'quiet'} icon="target" label={goal ? `Remove the goal ${s.name}` : `Make ${s.name} a goal`} onclick={ongoal} />
		{/if}
	</div>
</li>

<style>
	li { position: relative; display: flex; flex-direction: column; padding: 0; }
	.opens:hover { border-color: var(--accent); }
	.top { display: flex; flex: 1; align-items: center; gap: 12px; padding: 12px 12px 10px; }
	.top .small { display: block; }
	.name { justify-content: flex-start; min-height: 0; padding: 0; background: none; border: 0; font-weight: 600; line-height: 1.25; text-align: left; white-space: normal; }
	/* The whole card opens it. */
	.name::after { content: ''; position: absolute; inset: 0; }
	.points { flex: none; color: var(--accent); }
	.bottom { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 4px 6px 4px 12px; border-top: 1px solid var(--line); }
	.bottom > :global(button) { position: relative; z-index: 1; }
	.bottom > :global(.goal) { background: var(--tint); color: var(--accent); }
	.bar { flex: 1; height: 6px; }
</style>
