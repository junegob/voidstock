<script lang="ts">
	// A field that searches a list while typing. Arrows, Enter and Tab work, and so do taps.
	import { findOptions, type Option } from '#lib/search.ts';
	import TextBox from './TextBox.svelte';
	let { label, options, value = $bindable(''), placeholder = '', disabled = false, onchoose, onother }: { label: string; options: Option[]; /** The id of the chosen one, or empty. */ value?: string; placeholder?: string; disabled?: boolean; onchoose?: () => void; /** Allows something that is not on the list, as it was typed. */ onother?: (text: string) => void } = $props();
	const id = $props.id();
	const MOST = 40;
	/** What is being typed. Null shows the chosen one. */
	let text = $state<string | null>(null);
	let open = $state(false);
	let active = $state(0);
	let list = $state<HTMLElement>();
	const chosen = $derived(options.find((o) => o.id === value));
	const found = $derived(findOptions(options, text ?? ''));
	const shown = $derived(found.slice(0, MOST));
	const other = $derived(onother && text?.trim() && !options.some((o) => o.name.toLowerCase() === text!.trim().toLowerCase()) ? text.trim() : '');

	function typed(to: string) {
		text = to;
		open = true;
		active = 0;
		if (!to) value = '';
		// Typing the full name is enough.
		const exact = options.find((o) => o.name.toLowerCase() === to.trim().toLowerCase());
		if (exact) value = exact.id;
	}
	function close() {
		open = false;
		text = null;
	}
	function choose(o: Option) {
		value = o.id;
		close();
		onchoose?.();
	}
	function chooseOther() {
		const typed = other;
		close();
		onother?.(typed);
	}
	function move(by: number) {
		if (!open) return void (open = true);
		active = Math.min(shown.length - (other ? 0 : 1), Math.max(0, active + by));
		list?.children[active]?.scrollIntoView({ block: 'nearest' });
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
		else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
		else if (e.key === 'Enter') {
			e.preventDefault();
			if (open && shown[active]) choose(shown[active]);
			else if (open && other) chooseOther();
			else if (value) onchoose?.();
		} else if (e.key === 'Tab' && !e.shiftKey && open && text && shown[active]) { value = shown[active].id; close(); }
	}
</script>

<div class="picker" onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close(); }}>
	<TextBox {label} {placeholder} {disabled} data-field role="combobox" aria-expanded={open} aria-controls="{id}-list" aria-autocomplete="list" aria-activedescendant={open && (shown.length || other) ? `${id}-${active}` : undefined} autocomplete="off" spellcheck="false"
		bind:value={() => text ?? chosen?.name ?? '', typed} onfocus={(e) => { e.currentTarget.select(); open = true; active = 0; }} onclick={() => (open = true)} onkeydown={keys} />
	{#if open && !disabled}
		<ul id="{id}-list" role="listbox" aria-label={label} bind:this={list}>
			{#each shown as o, i (o.id)}
				<!-- The keyboard is handled by the field, which keeps the focus. -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li id="{id}-{i}" role="option" aria-selected={o.id === value} class={{ active: i === active }} onmousedown={(e) => e.preventDefault()} onclick={() => choose(o)}><span>{o.name}</span>{#if o.note}<small>{o.note}</small>{/if}</li>
			{:else}{#if !other}<li class="none" role="option" aria-selected="false" aria-disabled="true">Nothing matches “{text}”.</li>{/if}{/each}
			{#if other}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li id="{id}-{shown.length}" role="option" aria-selected="false" class={{ active: active === shown.length }} onmousedown={(e) => e.preventDefault()} onclick={chooseOther}><span>Something else: “{other}”</span></li>
			{/if}
		</ul>
	{/if}
</div>

<style>
	.picker { min-width: 0; }
	ul { max-height: 232px; margin-top: 4px; padding: 4px; overflow-y: auto; overscroll-behavior: contain; background: var(--raised); border: 1px solid var(--line); border-radius: 8px; }
	li { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 36px; padding: 4px 10px; border-radius: 6px; font-size: 15px; font-weight: 400; cursor: pointer; }
	li small { color: var(--muted); }
	li:hover, .active { background: var(--tint); }
	li[aria-selected='true'] span { color: var(--accent); font-weight: 600; }
	.none, .none:hover { background: none; color: var(--muted); cursor: default; }
	@media (max-width: 800px) { li { min-height: 44px; } }
</style>
