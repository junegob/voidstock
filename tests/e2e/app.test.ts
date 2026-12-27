import { expect, test, type Page } from '@playwright/test';

const problems: string[] = [];
test.beforeEach(async ({ page }, info) => {
	problems.length = 0;
	await page.context().setExtraHTTPHeaders({ 'x-test-address': info.testId });
	page.on('console', (m) => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && problems.push(m.text()));
	page.on('pageerror', (e) => problems.push(String(e)));
});
test.afterEach(() => expect([...new Set(problems)].slice(0, 3)).toEqual([]));

const BASE = '/voidstock';
async function logIn(page: Page, person: string) {
	await page.context().addCookies([{ name: 'person', value: person, url: 'http://localhost:4198' }]);
	await page.goto(`${BASE}/`);
	await page.getByRole('link', { name: 'Continue with Discord' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Checklist|Overview/);
}
const me = (info: { testId: string }) => `p-${info.testId}`.slice(0, 60);
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
const tap = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}: \\d+\\. Add one$`) });

test('new people start with the checklist, which saves by itself', async ({ page }, info) => {
	await logIn(page, me(info));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Checklist');
	await noSideScroll(page);
	await tap(page, 'Fang Prime Blade').click();
	await tap(page, 'Fang Prime Blade').click();
	await page.getByRole('button', { name: 'Add a full set of Fang Prime' }).click();
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/4$/);
	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/2$/);
	await page.getByRole('button', { name: 'Already crafted: Fang Prime' }).click();
	await saved(page);
	await page.reload();
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/2$/);
	await expect(page.getByRole('button', { name: 'Already crafted: Fang Prime' })).toHaveAttribute('aria-pressed', 'true');
});

test('the checklist works with the keyboard alone', async ({ page }, info) => {
	await logIn(page, me(info));
	// Keys pressed before the page's script has started go nowhere.
	await expect(async () => {
		await page.keyboard.press('/');
		await expect(page.getByRole('searchbox')).toBeFocused({ timeout: 200 });
	}).toPass();
	await page.keyboard.type('fang');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Backspace');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('+');
	await expect(page.locator('[data-tap] b')).toHaveText(['1', '1']);
	await page.keyboard.press('Control+z');
	await expect(page.locator('[data-tap] b')).toHaveText(['1']);
});

test('a lost connection loses no taps', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.route('**/api/save', (r) => r.abort());
	await tap(page, 'Fang Prime Blade').click();
	await expect(page.getByText('Trying again')).toBeVisible();
	await page.unroute('**/api/save');
	await saved(page);
	await page.reload();
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/1$/);
	problems.length = 0; // the browser reports the failed request
});

test('mastery and relics have the same quick lists', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Mastered', exact: true }).click();
	await page.getByRole('button', { name: 'Fang Prime', exact: true }).click();
	await page.getByRole('button', { name: 'Relics', exact: true }).click();
	await page.getByRole('button', { name: /relic: 0\. Add one$/ }).first().click();
	await saved(page);
	await page.getByRole('button', { name: 'Parts', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Already crafted: Fang Prime' })).toHaveAttribute('aria-pressed', 'true');
	await noSideScroll(page);
});

test('the Helminth list has warframes only, without primes', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Helminth', exact: true }).click();
	await expect(page.locator('[data-tap]')).toHaveText(['Ash', 'Rhino', 'Volt']);
	await page.getByRole('button', { name: 'Rhino', exact: true }).click();
	await expect(page.getByText('1 of 3 done')).toBeVisible();
	await saved(page);
	await noSideScroll(page);
	await page.reload();
	await page.getByRole('button', { name: 'Helminth', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Rhino', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Mastered', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Rhino', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('selling: suggestion, mark, sold, undo', async ({ page }, info) => {
	await logIn(page, me(info));
	for (let i = 0; i < 4; i++) await tap(page, 'Fang Prime Blade').click();
	for (let i = 0; i < 3; i++) await tap(page, 'Fang Prime Blueprint').click();
	await saved(page);
	await page.goto(`${BASE}/sell`);
	// Not crafted: two blades and one blueprint are kept.
	const sell = page.locator('section', { hasText: 'Sell for platinum' });
	const ducats = page.locator('section', { hasText: 'Trade for ducats' });
	await expect(sell.getByRole('link', { name: /Fang Prime Blade/ })).toContainText('2 free');
	await expect(sell).toContainText('20 p');
	await expect(ducats.getByRole('link', { name: /Fang Prime Blueprint/ })).toContainText('ducats per platinum');
	await noSideScroll(page);
	await sell.getByRole('link', { name: /Fang Prime Blade/ }).click();
	await expect(page.getByLabel('Price in platinum')).toHaveValue('20');
	await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue('2');
	await expect(page.getByRole('link', { name: 'Post it at warframe.market' })).toHaveAttribute('href', 'https://warframe.market/items/fang_prime_blade');
	await page.getByLabel('Price in platinum').fill('30');
	await page.getByRole('button', { name: 'Mark as for sale' }).click();
	// Others ask 20, so a new price is offered but not set.
	await expect(page.getByText('2 × 30 p')).toBeVisible();
	await page.getByRole('button', { name: 'Change to 20 p' }).click();
	await expect(page.getByText('2 × 20 p')).toBeVisible();
	await page.getByLabel('How many of Fang Prime Blade were sold').fill('1');
	await page.getByRole('button', { name: 'Sold: Fang Prime Blade' }).click();
	await expect(page.getByText('1 × 20 p')).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Sold: Fang Prime Blade' })).toHaveCount(2);
	await page.goto(`${BASE}/parts?set=fang_prime_set`);
	await expect(page.getByRole('spinbutton', { name: 'Fang Prime Blade' })).toHaveValue('4');
	await noSideScroll(page);
});

test('a kept copy is only sold after a second yes', async ({ page }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/parts?set=fang_prime_set`);
	await expect(page.getByText('1 kept for crafting')).toBeVisible();
	const id = await page.evaluate(async () => (await (await fetch('/voidstock/account/export')).json()).parts[0].item_id);
	await page.goto(`${BASE}/sell?item=${id}`);
	await expect(page.getByLabel('Price in platinum')).toHaveValue('20');
	await page.getByRole('button', { name: 'Mark as for sale' }).click();
	await expect(page.getByText('Mark it anyway?')).toBeVisible();
	await page.getByRole('button', { name: 'Sell the kept copy' }).click();
	await expect(page.getByText('1 × 20 p')).toBeVisible();
});

test('trades by hand, with profit', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/trades`);
	for (const [kind, platinum] of [['Bought', '10'], ['Sold', '45']]) {
		await page.getByRole('button', { name: 'Log a trade' }).click();
		await page.getByRole('button', { name: kind, exact: true }).click();
		await page.getByLabel('Item').fill('Fang Prime Blade');
		await page.getByLabel('Platinum in total').fill(platinum);
		await page.getByRole('button', { name: 'Save trade' }).click();
		await expect(page.getByLabel('Item')).toHaveCount(0);
	}
	await expect(page.getByText('+35 p').first()).toBeVisible();
	await page.getByRole('button', { name: 'Per item' }).click();
	await expect(page.getByText('1 sold, 1 bought')).toBeVisible();
	await noSideScroll(page);
});

test('a riven gets grades, advice and an honest price', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/rivens`);
	await page.getByRole('button', { name: 'Rate a riven' }).click();
	await page.getByLabel('Weapon').fill('Soma');
	await page.getByLabel('Buff 1', { exact: true }).selectOption('multishot');
	await page.getByLabel('Buff 1: value').fill('147');
	await page.getByLabel('Buff 2', { exact: true }).selectOption('critical_chance');
	await page.getByLabel('Buff 2: value').fill('500');
	await page.getByLabel('Curse', { exact: true }).selectOption('zoom');
	await page.getByLabel('Curse: value').fill('-32.1');
	await page.getByRole('button', { name: 'Rate', exact: true }).click();
	await expect(page.getByText('Keep it')).toBeVisible();
	await expect(page.getByText('Not possible here')).toBeVisible();
	await page.getByRole('button', { name: 'Estimate the price' }).click();
	await expect(page.getByText('Based on asking prices')).toBeVisible();
	// Reloading too early would cancel the request.
	await Promise.all([page.waitForResponse('**/api/riven'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
	await page.reload();
	await expect(page.getByRole('button', { name: /^Soma/ })).toBeVisible();
	await noSideScroll(page);
});

test('goals show missing parts, relics and resources', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/farm`);
	await page.getByLabel('Add a goal').fill('fang pr');
	await page.getByRole('button', { name: /Fang Prime/ }).click();
	await expect(page.getByText('0 of 5 parts').or(page.getByText('0 of 4 parts')).or(page.getByText('0 of 3 parts'))).toBeVisible();
	await page.getByRole('button', { name: 'Relics', exact: true }).click();
	await expect(page.getByText(/Fang Prime Blade \d+%/).first()).toBeVisible();
	await noSideScroll(page);
	// Fang Prime is made of prime parts only. Rhino Prime needs resources too.
	await page.getByRole('button', { name: 'Goals', exact: true }).click();
	await page.getByLabel('Add a goal').fill('rhino pr');
	await page.getByRole('button', { name: /Rhino Prime/ }).click();
	await page.getByRole('button', { name: 'Resources', exact: true }).click();
	await expect(page.getByText('Orokin Cell')).toBeVisible();
	await noSideScroll(page);
});

test('easy mastery points come from the inventory', async ({ page }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await page.getByRole('button', { name: 'Already crafted: Lex Prime' }).click();
	await page.getByRole('button', { name: 'Add a full set of Soma Prime' }).click();
	await saved(page);
	await page.goto(`${BASE}/farm`);
	await page.getByRole('button', { name: 'Mastery', exact: true }).click();
	const group = (title: string) => page.locator('section', { has: page.getByRole('heading', { name: title, exact: true }) });
	await expect(group('Craft now')).toContainText('Soma Prime');
	await expect(group('Within reach')).toContainText('Fang Prime');
	await expect(group('Within reach')).toContainText('or 20 p'); // one more blade
	await expect(group('Simple blueprints')).toContainText('credits');
	await noSideScroll(page);
	await group('Level up').getByRole('button', { name: 'Lex Prime is mastered' }).click();
	await expect(group('Level up')).toHaveCount(0);
	await group('Craft now').getByRole('button', { name: 'Make Soma Prime a goal' }).click();
	await page.getByRole('button', { name: 'Goals', exact: true }).click();
	await expect(page.getByText('Soma Prime', { exact: true })).toBeVisible();
});

test('settings, listings, export and deletion', async ({ page }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/account`);
	await page.getByLabel('Sell from this price').fill('25');
	await page.getByLabel('Your name at warframe.market').fill('https://warframe.market/profile/June');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByLabel('Your name at warframe.market')).toHaveValue('june');
	await page.goto(`${BASE}/sell`);
	await page.getByRole('button', { name: 'On warframe.market' }).click();
	await expect(page.getByText('Visible listings of june')).toBeVisible();
	const data = await page.evaluate(async () => (await fetch('/voidstock/account/export')).json());
	expect(data).toMatchObject({ account: { threshold: 25 }, logins: [{ provider: 'discord', user_id: me(info) }], parts: [{ quantity: 1 }] });
	await page.goto(`${BASE}/account`);
	page.on('dialog', (d) => d.accept());
	await page.getByRole('button', { name: 'Delete account' }).click();
	await expect(page.getByRole('link', { name: 'Continue with Discord' })).toBeVisible();
	await logIn(page, me(info));
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/Blade/);
	await expect(page.locator('[data-tap] b')).toHaveCount(0);
});

test('strangers and other sites get nothing', async ({ page, playwright, browser }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	const cookies = await page.context().cookies();
	const session = cookies.find((c) => c.name === 'voidstock_session')!;
	expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/voidstock' });
	const cookie = `voidstock_session=${session.value}`;
	const api = await playwright.request.newContext({ baseURL: 'http://localhost:4199' });
	const own = { origin: 'http://localhost:4199' };
	// Not logged in
	expect((await api.post(`${BASE}/api/save`, { headers: own, data: {} })).status()).toBe(401);
	expect((await api.get(`${BASE}/account/export`)).status()).toBe(401);
	expect((await api.get(`${BASE}/parts`, { maxRedirects: 0 })).status()).toBe(303);
	// Logged in, but sent by another site
	for (const headers of [{ cookie, origin: 'https://evil.example' }, { cookie, origin: 'null' }, { cookie }] as Record<string, string>[]) {
		expect((await api.post(`${BASE}/api/save`, { headers, data: { parts: {} } })).status()).toBe(403);
	}
	expect((await api.post(`${BASE}/account?/delete`, { headers: { cookie, origin: 'https://evil.example' }, form: {} })).status()).toBe(403);
	expect((await api.post(`${BASE}/api/save`, { headers: { cookie, ...own }, data: { parts: { nonsense: 1 } } })).status()).toBe(400);
	expect((await api.post(`${BASE}/api/constructor`, { headers: { cookie, ...own }, data: {} })).status()).toBe(404);
	// Somebody else, logged in, with a real id of this account
	const mine = await (await api.get(`${BASE}/account/export`, { headers: { cookie } })).json();
	const sale = await api.post(`${BASE}/api/sell`, { headers: { cookie, ...own }, data: { item: mine.parts[0].item_id, quantity: 1, price: 9, sure: true } });
	expect(sale.status()).toBe(200);
	const { sales: [{ id }] } = await (await api.get(`${BASE}/account/export`, { headers: { cookie } })).json();
	const other = await (await browser.newContext()).newPage();
	await logIn(other, me(info) + 'x');
	const theirs = (await other.context().cookies()).find((c) => c.name === 'voidstock_session')!;
	const as = { cookie: `voidstock_session=${theirs.value}`, ...own };
	for (const [action, body] of [['reprice', { id, price: 1 }], ['withdraw', { id }], ['sold', { id, quantity: 1 }]] as const) {
		expect((await api.post(`${BASE}/api/${action}`, { headers: as, data: body })).status(), action).toBe(404);
	}
	expect((await (await api.get(`${BASE}/account/export`, { headers: as })).json()).sales).toEqual([]);
	expect((await (await api.get(`${BASE}/account/export`, { headers: { cookie } })).json()).sales).toMatchObject([{ id, price: 9 }]);
});

test('entering 50 parts takes seconds', async ({ page }, info) => {
	await logIn(page, me(info));
	const targets = page.locator('.chips [data-tap]');
	expect(await targets.count()).toBeGreaterThan(50);
	const start = Date.now();
	for (let i = 0; i < 50; i++) await (info.project.name === 'phone' ? targets.nth(i).tap() : targets.nth(i).click());
	const taps = Date.now() - start;
	await saved(page);
	info.annotations.push({ type: 'speed', description: `${info.project.name}: 50 parts tapped by the machine in ${(taps / 1000).toFixed(1)} s, saved after ${((Date.now() - start) / 1000).toFixed(1)} s` });
	console.log(info.annotations.at(-1)!.description);
	await page.reload();
	await expect(page.locator('.chips [data-tap] b')).toHaveCount(50);
	expect(taps).toBeLessThan(30_000);
});
