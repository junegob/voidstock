<script lang="ts">
	// How good a number on a riven is.
	import type { Grade } from '#lib/riven.ts';
	let { g }: { g: Grade | undefined } = $props();
</script>

<b class={{ high: g?.status === 'ok' && g.quality! >= 0.8 }} title={g?.status === 'ok' ? `${Math.round(g.quality! * 100)}% of the best roll` : g?.status === 'outside' ? 'Not possible here' : 'No data'}>{g?.letter ?? (g?.status === 'outside' ? '!' : '–')}</b>

<style>
	b { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 7px; background: var(--raised); color: var(--muted); font-size: 15px; }
	.high { background: var(--tint); color: var(--accent); }
</style>
