import { describe, expect, it } from 'vitest';
import { MarketError, MarketQueue } from '../src/lib/server/queue.ts';

/** A clock that only moves when the queue waits, so the tests are exact and take no time. */
function setup(answer: (url: string, n: number) => Response | Error = () => Response.json({ data: 1 })) {
	let now = 1_000_000;
	const calls: { url: string; at: number; headers: Headers }[] = [];
	const queue = new MarketQueue({
		userAgent: 'Voidstock/test (+https://junegob.eu/voidstock)',
		now: () => now,
		wait: async (ms) => void (now += ms),
		fetch: async (url, init) => {
			calls.push({ url: String(url), at: now, headers: new Headers(init?.headers) });
			const r = answer(String(url), calls.length);
			if (r instanceof Error) throw r;
			return r;
		}
	});
	return { queue, calls, later: (ms: number) => (now += ms) };
}
const json = (r: Response) => r.json();

describe('the shared queue', () => {
	it('sends at most two requests per second, whoever asks', async () => {
		const { queue, calls } = setup();
		await Promise.all(Array.from({ length: 12 }, (_, i) => queue.get(`/${i}`, json)));
		for (const a of calls) expect(calls.filter((b) => b.at >= a.at && b.at < a.at + 1000).length).toBeLessThanOrEqual(2);
		expect(calls).toHaveLength(12);
	});
	it('fetches the same address once for everyone waiting', async () => {
		const { queue, calls } = setup();
		await Promise.all([queue.get('/a', json), queue.get('/a', json), queue.get('/a', json)]);
		expect(calls).toHaveLength(1);
		await queue.get('/a', json);
		expect(calls).toHaveLength(2);
	});
	it('lets urgent ones go first', async () => {
		const { queue, calls } = setup();
		await Promise.all([queue.get('/1', json), queue.get('/2', json), queue.get('/3', json), queue.get('/now', json, { urgent: true })]);
		expect(calls.map((c) => c.url)).toEqual(['/1', '/now', '/2', '/3']);
	});
	it('searches at most six times a minute, without holding up the rest', async () => {
		const { queue, calls } = setup();
		await Promise.all([queue.get('/s1', json, { search: true }), queue.get('/s2', json, { search: true }), queue.get('/x', json), queue.get('/y', json)]);
		const at = (u: string) => calls.find((c) => c.url === u)!.at;
		expect(at('/s2') - at('/s1')).toBeGreaterThanOrEqual(10_000);
		expect(at('/y')).toBeLessThan(at('/s2'));
	});
	it('says who it is', async () => {
		const { queue, calls } = setup();
		await queue.get('/a', json);
		expect(calls[0].headers.get('user-agent')).toMatch(/^Voidstock\/.+https:\/\/junegob\.eu/);
	});
	it.each([429, 509, 503])('stops for a while after %i, longer each time', async (status) => {
		const { queue, calls, later } = setup(() => new Response('', { status }));
		const results = await Promise.allSettled([queue.get('/a', json), queue.get('/b', json)]);
		expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
		expect(calls).toHaveLength(1); // the second one was never sent
		await expect(queue.get('/c', json)).rejects.toBeInstanceOf(MarketError);
		expect(calls).toHaveLength(1);
		later(5001);
		await queue.get('/d', json).catch(() => {});
		expect(calls).toHaveLength(2);
		later(5001);
		expect(queue.pausedUntil).toBeGreaterThan(0); // ten seconds now
	});
	it('waits as long as it is told to', async () => {
		const { queue, later } = setup(() => new Response('', { status: 429, headers: { 'retry-after': '120' } }));
		await queue.get('/a', json).catch(() => {});
		later(119_000);
		expect(queue.pausedUntil).toBeGreaterThan(0);
		later(1001);
		expect(queue.pausedUntil).toBe(0);
	});
	it('goes on when one answer makes no sense', async () => {
		const { queue, calls } = setup();
		const bad = queue.get('/bad', async () => { throw new Error('not a picture'); });
		const good = queue.get('/good', json);
		await expect(bad).rejects.toThrow('not a picture');
		await expect(good).resolves.toEqual({ data: 1 });
		expect([queue.pausedUntil, calls.length]).toEqual([0, 2]);
	});
	it('stops when there is no connection, but not after a 404', async () => {
		const down = setup(() => new Error('offline'));
		await down.queue.get('/a', json).catch(() => {});
		expect(down.queue.pausedUntil).toBeGreaterThan(0);
		const missing = setup(() => new Response('', { status: 404 }));
		await expect(missing.queue.get('/a', json)).rejects.toMatchObject({ status: 404 });
		expect(missing.queue.pausedUntil).toBe(0);
	});
});
