<script lang="ts">
	/** A relic in the colour of its era. Decorative: the name is always next to it. */
	import { eraOf } from '#lib/relics.ts';
	let { name, size = 18 }: { /** "Axi B1", or only "Axi" */ name: string; size?: number } = $props();
</script>

<svg viewBox="0 0 24 28" width={size * 24 / 28} height={size} data-era={eraOf(name)} aria-hidden="true">
	<path class="a" d="M12 0l5 8-5 5-5-5z" /><path class="b" d="M12 0L2 7l2 4 3-3z" /><path class="c" d="M12 0l10 7-2 4-3-3z" />
	<path class="c" d="M7 8l-3 3 4 13 4-11z" /><path class="d" d="M17 8l3 3-4 13-4-11z" /><path class="b" d="M12 13l4 11-4 4-4-4z" />
</svg>

<style>
	svg { flex: none; display: block; }
	.a { fill: color-mix(in oklab, var(--gem), white 45%); }
	.b { fill: color-mix(in oklab, var(--gem), white 18%); }
	.c { fill: var(--gem); }
	.d { fill: color-mix(in oklab, var(--gem), black 28%); }
</style>
