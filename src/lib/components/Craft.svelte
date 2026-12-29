<script lang="ts">
	import { send } from '#lib/client.svelte.ts';
	import IconButton from './IconButton.svelte';
	type Values = { parts: Record<string, number>; resources: Record<string, number>; gear: Record<string, number>; progress: Record<string, { crafted: boolean; mastered: boolean; goal: boolean; helminth?: boolean }> };
	type Crafting = { takes: { name: string; n: number }[]; before: Values; after: Values };
	/** Told the new numbers, after crafting and after undoing it. */
	let { onchange }: { onchange: (now: Values) => void | Promise<void> } = $props();
	let dialog = $state<HTMLDialogElement>();
	let item = $state.raw({ ref: '', name: '' });
	let takes = $state.raw<Crafting['takes']>([]);
	let last = $state.raw<{ name: string; before: Values } | null>(null);
	let problem = $state('');

	/** Asks what to take out. If none of it was entered, there is nothing to ask. */
	export async function ask(ref: string, name: string) {
		problem = '';
		item = { ref, name };
		try {
			({ takes } = await send<Crafting>('craft', { ref, take: true, preview: true }));
			if (takes.length) dialog?.showModal();
			else await craft(false);
		} catch (e) {
			problem = (e as Error).message;
		}
	}
	async function craft(take: boolean) {
		dialog?.close();
		try {
			const result = await send<Crafting>('craft', { ref: item.ref, take });
			last = { name: item.name, before: result.before };
			await onchange(result.after);
		} catch (e) {
			problem = (e as Error).message;
		}
	}
	async function undo() {
		if (!last) return;
		const { before } = last;
		try {
			await send('save', before);
			last = null;
			await onchange(before);
		} catch (e) {
			problem = (e as Error).message;
		}
	}
</script>

<div aria-live="polite">
	{#if problem}<p class="notice error">{problem}</p>{/if}
	{#if last}<div class="notice done"><span>{last.name} is crafted</span><IconButton type="button" class="quiet" icon="undo" label="Undo: {last.name} is crafted" onclick={undo} /></div>{/if}
</div>
<dialog bind:this={dialog} aria-labelledby="craft-title">
	<h2 id="craft-title">{item.name} is crafted</h2>
	<p>Take out what it used?</p>
	<ul>{#each takes as t (t.name)}<li><span>{t.name}</span><strong>{t.n.toLocaleString('en')}</strong></li>{/each}</ul>
	<div class="actions">
		<button type="button" class="primary" onclick={() => craft(true)}>Take out</button>
		<button type="button" onclick={() => craft(false)}>Keep the numbers</button>
		<button type="button" class="quiet" onclick={() => dialog?.close()}>Cancel</button>
	</div>
</dialog>

<style>
	.notice { margin-bottom: 14px; }
	.done { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-block: 4px; }
	dialog { width: min(420px, calc(100vw - 28px)); max-height: calc(100dvh - 40px); margin: auto; padding: 20px; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 12px; overflow-y: auto; }
	dialog::backdrop { background: rgb(0 0 0 / 0.45); }
	ul { display: grid; gap: 4px; margin: 12px 0 18px; }
	li { display: flex; justify-content: space-between; gap: 12px; }
</style>
