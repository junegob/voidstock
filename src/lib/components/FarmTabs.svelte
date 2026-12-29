<script module lang="ts">
	const TABS = [['mastery', 'Mastery'], ['sets', 'Prime sets'], ['goals', 'Goals'], ['relics', 'Relics'], ['resources', 'Resources']] as const;
	export type FarmTab = (typeof TABS)[number][0];
	export type FarmView = Exclude<FarmTab, 'sets'>;
	export const viewOf = (id: string | null): FarmView => TABS.map(([t]) => t).find((t) => t === id && t !== 'sets') as FarmView | undefined ?? 'mastery';
</script>

<script lang="ts">
	// Prime sets have a page of their own, the other tabs share one.
	import { resolve } from '$app/paths';
	let { current, choose }: { current: FarmTab; /** Changes the tab in place. Without it every tab is a link. */ choose?: (view: FarmView) => void } = $props();
</script>

<div class="segments" role="group" aria-label="Farming">
	{#each TABS as [id, name] (id)}
		{#if id === 'sets' || !choose}<a class="button" href={id === 'sets' ? resolve('/farm/sets') : `${resolve('/farm')}?view=${id}`} aria-current={current === id ? 'page' : undefined}>{name}</a>
		{:else}<button type="button" aria-pressed={current === id} onclick={() => choose(id)}>{name}</button>{/if}
	{/each}
</div>
