<script lang="ts">
	// A mod or arcane, as its card in the game, with the counts next to it.
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Picture from './Picture.svelte';
	let { name, image, rarity, type, arcane, unlisted, owned, children }: { name: string; image: string | null; rarity: string | null; type: string; arcane: boolean; /** Not on warframe.market. Its picture has no frame. */ unlisted: boolean; owned: boolean; /** The counts. */ children: Snippet } = $props();
</script>

<li class={['card', { arcane, unlisted, owned, antique: type === 'Antique' }]} data-rarity={rarity}>
	<div class="art">{#if image}<Picture file={image} size={84} />{:else}<span class="none"><Icon name="groups" /></span>{/if}</div>
	<div class="what"><h2>{name}</h2><p>{#if rarity}<strong>{rarity}</strong>{/if}{#if type && rarity !== 'Riven'}<span>{type}</span>{/if}{#if unlisted}<span>Not on warframe.market</span>{/if}</p></div>
	<div class="counts">{@render children()}</div>
</li>

<style>
	/* The colours of the frames in the game. */
	li { --rare: var(--muted); display: grid; grid-template: 'art what' auto 'art counts' 1fr / 108px minmax(0, 1fr); gap: 0 14px; padding: 0 12px 0 0; overflow: hidden; content-visibility: auto; contain-intrinsic-size: auto 152px; }
	[data-rarity='Common'] { --rare: light-dark(#8f4f28, #d59a72); }
	[data-rarity='Uncommon'] { --rare: light-dark(#566274, #a7b3c6); }
	[data-rarity='Rare'] { --rare: light-dark(#7d5f05, #e6c254); }
	[data-rarity='Peculiar'] { --rare: light-dark(#5c5963, #a5a1ab); }
	[data-rarity='Riven'] { --rare: light-dark(#6b43b8, #b99bee); }
	[data-rarity='Legendary'] { --rare: light-dark(#1f1c27, #ffffff); }
	.antique[data-rarity='Common'] { --rare: light-dark(#5c5963, #d3ced8); }
	.antique[data-rarity='Uncommon'] { --rare: light-dark(#a32f3f, #ee8590); }
	.antique[data-rarity='Rare'] { --rare: light-dark(#28609c, #7fb2ec); }
	.owned { border-color: var(--accent); background: linear-gradient(var(--tint), var(--panel) 90px); }
	.art { grid-area: art; display: grid; place-items: center; padding: 12px; border-right: 3px solid var(--rare); background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--rare) 30%, transparent), color-mix(in srgb, var(--rare) 7%, transparent) 75%); }
	.art :global(img) { height: 122px; border-radius: 0; }
	.unlisted .art :global(img) { height: 118px; object-fit: cover; border: 2px solid var(--rare); border-radius: 6px; }
	.none { display: grid; place-items: center; width: 84px; height: 118px; border: 2px solid var(--rare); border-radius: 6px; color: var(--rare); }
	.what { grid-area: what; padding: 12px 0 10px; }
	h2 { font-size: 15px; line-height: 1.25; }
	p { display: flex; flex-wrap: wrap; gap: 0 8px; margin-top: 2px; color: var(--muted); font-size: 13px; }
	strong { color: var(--rare); font-weight: 650; }
	.counts { grid-area: counts; display: grid; align-content: end; gap: 6px; padding-bottom: 12px; }
	/* An arcane is wide and has up to six ranks, so those go below. */
	.arcane { grid-template: 'art what' auto 'counts counts' 1fr / 108px minmax(0, 1fr); padding: 0; contain-intrinsic-size: auto 165px; }
	.arcane .art { padding: 10px 12px; border-right: 0; }
	.arcane .art :global(img) { height: 76px; }
	.arcane .what { align-self: center; padding-right: 12px; }
	.arcane .counts { align-content: start; padding: 12px; border-top: 3px solid var(--rare); }
</style>
