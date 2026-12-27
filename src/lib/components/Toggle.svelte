<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';
	let { on, icon, label, onclick }: { on: boolean; icon: IconName; label: string; onclick: () => void } = $props();
</script>

<button type="button" class={{ on }} aria-pressed={on} {onclick}><Icon name={icon} />{label}</button>

<style>
	.on { background: var(--tint); color: var(--accent); border-color: var(--accent); }
</style>
