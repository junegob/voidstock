import { resolve } from '$app/paths';
import type { Price } from './types.ts';

export class Problem extends Error {
	reason: string;
	constructor(message: string, reason: string) {
		super(message);
		this.reason = reason;
	}
}
/** Calls src/routes/api/[action]. Throws a Problem with a message for the user. */
export async function send<T = object>(action: string, body: object = {}, keepalive = false): Promise<T> {
	let response: Response;
	try {
		response = await fetch(resolve('/api/[action]', { action }), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive });
	} catch {
		throw new Problem('No connection.', 'offline');
	}
	const answer = await response.json().catch(() => ({}));
	if (!response.ok) throw new Problem(answer.message ?? 'That did not work. Try again.', answer.reason ?? String(response.status));
	return answer as T;
}

type Kind = 'parts' | 'relics' | 'resources' | 'gear' | 'ranks' | 'missions' | 'progress';
/** Saves by itself, shortly after the last tap. Whatever could not be sent is kept and tried again. */
export class Saver {
	state = $state<'saved' | 'saving' | 'waiting'>('saved');
	problem = $state<string | null>(null);
	#pending: Partial<Record<Kind, Record<string, unknown>>> = {};
	#timer: ReturnType<typeof setTimeout> | undefined;
	#busy: Promise<void> | null = null;

	set(kind: Kind, key: string, value: unknown) {
		(this.#pending[kind] ??= {})[key] = value;
		this.state = 'saving';
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.flush(), 400);
	}
	async flush(leaving = false): Promise<void> {
		clearTimeout(this.#timer);
		if (this.#busy && !leaving) await this.#busy;
		if (!Object.keys(this.#pending).length) return;
		const batch = this.#pending;
		this.#pending = {};
		this.#busy = send('save', batch, leaving).then(
			() => {
				this.problem = null;
				this.state = Object.keys(this.#pending).length ? 'saving' : 'saved';
			},
			(e: Problem) => {
				// Newer taps win over the ones that failed.
				for (const kind of Object.keys(batch) as Kind[]) this.#pending[kind] = { ...batch[kind], ...this.#pending[kind] };
				this.state = 'waiting';
				this.problem = e.message;
				this.#timer = setTimeout(() => void this.flush(), 4000);
			}
		);
		await this.#busy;
		this.#busy = null;
	}
}

/** Loads prices for `ids` and keeps asking while new ones are on their way. Returns a function that stops. */
export function followPrices(ids: string[], use: (prices: Record<string, Price>, waiting: number) => void, sales = false, now = false): () => void {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout>;
	const ask = async () => {
		try {
			const { prices, waiting } = await send<{ prices: Record<string, Price>; waiting: number }>('prices', { ids, sales, now });
			if (stopped) return;
			use(prices, waiting);
			if (waiting) timer = setTimeout(ask, now ? 2000 : 4000);
		} catch {
			if (!stopped) timer = setTimeout(ask, 30_000);
		}
	};
	if (ids.length) void ask();
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}

export function ago(at: number, now = Date.now()): string {
	const minutes = Math.round((now - at) / 60_000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes} min ago`;
	if (minutes < 60 * 36) return `${Math.round(minutes / 60)} h ago`;
	return `${Math.round(minutes / 1440)} days ago`;
}
/** Today where the user is. */
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
export const marketUrl = (slug: string) => `https://warframe.market/items/${slug}`;
