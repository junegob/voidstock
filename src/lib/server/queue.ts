// All requests to warframe.market go through one queue, whoever they are for.
import { setTimeout as sleep } from 'node:timers/promises';

export class MarketError extends Error {
	status: number;
	constructor(message: string, status = 0) {
		super(message);
		this.status = status;
	}
}
interface Options {
	/** Between the starts of two requests. 500 ms is 2 per second; the site allows 3. */
	gapMs?: number;
	/** Extra wait between two searches for contracts, which have a stricter limit. */
	searchGapMs?: number;
	userAgent: string;
	fetch?: typeof fetch;
	now?: () => number;
	wait?: (ms: number) => Promise<unknown>;
	/** Told whenever the queue stops for a while, and why. */
	onPause?: (reason: string, ms: number) => void;
}
interface Job { url: string; search: boolean; urgent: boolean; read: (r: Response) => Promise<unknown>; resolve: (v: unknown) => void; reject: (e: Error) => void }
const MAX_WAITING = 2000;

export class MarketQueue {
	#jobs: Job[] = [];
	#running = new Map<string, Promise<unknown>>();
	#busy = false;
	#last = -Infinity;
	#lastSearch = -Infinity;
	#pausedUntil = 0;
	#failures = 0;
	#o: Required<Options>;

	constructor(options: Options) {
		this.#o = { gapMs: 500, searchGapMs: 10_000, fetch: (...a) => fetch(...a), now: Date.now, wait: (ms) => sleep(ms, undefined, { ref: false }), onPause: () => {}, ...options };
	}
	get waiting() { return this.#jobs.length; }
	/** Until when the site asked us to stay away, or 0. */
	get pausedUntil() { return this.#pausedUntil > this.#o.now() ? this.#pausedUntil : 0; }

	/** The same address asked for twice is fetched once. */
	get<T>(url: string, read: (r: Response) => Promise<T>, { urgent = false, search = false } = {}): Promise<T> {
		const running = this.#running.get(url);
		if (running) {
			const job = this.#jobs.find((j) => j.url === url);
			if (job && urgent) job.urgent = true;
			return running as Promise<T>;
		}
		// While the site is down, nobody should wait for it: they get stored data instead.
		if (this.pausedUntil) return Promise.reject(new MarketError('warframe.market needs a break', 503));
		if (this.#jobs.length >= MAX_WAITING) return Promise.reject(new MarketError('Too many requests are waiting', 503));
		const promise = new Promise((resolve, reject) => this.#jobs.push({ url, search, urgent, read, resolve, reject }));
		this.#running.set(url, promise);
		const done = () => this.#running.delete(url);
		promise.then(done, done);
		void this.#work();
		return promise as Promise<T>;
	}

	#next(): Job | undefined {
		const canSearch = this.#o.now() - this.#lastSearch >= this.#o.searchGapMs;
		const ready = this.#jobs.filter((j) => !j.search || canSearch);
		return ready.find((j) => j.urgent) ?? ready[0];
	}

	async #work() {
		if (this.#busy) return;
		this.#busy = true;
		while (this.#jobs.length) {
			const now = this.#o.now();
			const job = this.#next();
			const pause = Math.max(this.#last + this.#o.gapMs - now, job ? 0 : this.#lastSearch + this.#o.searchGapMs - now);
			if (pause > 0) {
				await this.#o.wait(pause);
				continue; // something more urgent may have arrived
			}
			this.#jobs.splice(this.#jobs.indexOf(job!), 1);
			await this.#run(job!);
		}
		this.#busy = false;
	}

	async #run(job: Job) {
		this.#last = this.#o.now();
		if (job.search) this.#lastSearch = this.#last;
		try {
			const response = await this.#o.fetch(job.url, {
				headers: { 'user-agent': this.#o.userAgent, accept: 'application/json, image/*', platform: 'pc', crossplay: 'true', language: 'en' },
				signal: AbortSignal.timeout(30_000)
			});
			if (response.status === 429 || response.status === 509 || response.status === 403 || response.status >= 500) {
				void response.body?.cancel();
				this.#backOff(Number(response.headers.get('retry-after')) * 1000 || 0, `${response.status} for ${job.url}`);
				throw new MarketError(`warframe.market answered with ${response.status}`, response.status);
			}
			this.#failures = 0;
			if (!response.ok) {
				void response.body?.cancel();
				throw new MarketError(`warframe.market answered with ${response.status}`, response.status);
			}
			// An answer that makes no sense is a problem of that one request, not of the site.
			await job.read(response).then(job.resolve, job.reject);
		} catch (e) {
			if (!(e instanceof MarketError)) this.#backOff(0, `${e} for ${job.url}`);
			job.reject(e instanceof Error ? e : new Error(String(e)));
		}
	}

	/** 5 s, 10 s, 20 s ... up to 15 minutes. Whatever is waiting is given up, because stored data is there. */
	#backOff(atLeast: number, reason: string) {
		const ms = Math.max(atLeast, Math.min(5000 * 2 ** this.#failures++, 900_000));
		this.#pausedUntil = this.#o.now() + ms;
		this.#o.onPause(reason, ms);
		for (const job of this.#jobs.splice(0)) job.reject(new MarketError('warframe.market needs a break', 503));
	}
}
