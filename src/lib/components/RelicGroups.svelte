<script lang="ts" generics="T extends { name: string }">
	// Relics of one era are grouped by letter, those of several by era. The heading then replaces that part of the name.
	import type { Snippet } from 'svelte';
	import RelicGem from './RelicGem.svelte';
	import { groupRelics } from '#lib/relics.ts';
	let { relics, eras, tile }: { relics: T[]; eras: boolean; tile: Snippet<[T, string]> } = $props();
</script>

<div class={['groups', { eras }]}>
	{#each groupRelics(relics, eras) as [group, list] (group)}
		<section class={{ plain: !group }}>
			{#if group}<h3>{#if eras}<RelicGem name={group} />{/if}{group}</h3>{/if}
			<div class="tiles">{#each list as r (r.relic.name)}{@render tile(r.relic, r.short)}{/each}</div>
		</section>
	{/each}
</div>

<style>
	.groups { display: grid; gap: 14px; }
	section { display: grid; grid-template-columns: 22px minmax(0, 1fr); }
	.plain, .eras section { grid-template-columns: minmax(0, 1fr); gap: 8px; }
	h3 { margin: 0; font-size: 15px; line-height: 40px; color: var(--muted); }
	.eras h3 { display: flex; align-items: center; gap: 8px; line-height: 1.3; color: var(--text); }
	.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 6px; }
</style>
