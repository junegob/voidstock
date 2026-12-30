import { createHash } from 'node:crypto';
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
/** What somebody is called in Voidstock. */
const nameOf = (person: string) => 'n' + createHash('sha1').update(person).digest('hex').slice(0, 16);
async function logIn(page: Page, person: string) {
	await page.context().addCookies([{ name: 'person', value: person, url: 'http://localhost:4198' }]);
	await page.goto(`${BASE}/`);
	await page.getByRole('link', { name: 'Continue with Discord' }).click();
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText(/Inventory|Overview|Choose a name/);
	if ((await title.textContent()) === 'Choose a name') await expect(async () => {
		await page.getByRole('textbox', { name: 'Your name' }).fill(nameOf(person));
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(title).toHaveText(/Inventory|Overview/, { timeout: 2000 });
	}).toPass();
	if (/inventory$/.test(page.url())) await tab(page, 'All');
}
const me = (info: { testId: string }) => `p-${info.testId}`.slice(0, 60);
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
/** A page inside a section of the menu, which is closed on phones. */
async function goTo(page: Page, section: string, name: string) {
	await expect(async () => {
		const open = page.getByRole('button', { name: 'Open menu' });
		if (await open.isVisible()) await open.click({ timeout: 500 });
		const link = page.getByRole('navigation').getByRole('link', { name, exact: true });
		if (!(await link.isVisible())) await page.getByRole('navigation').getByRole('button', { name: section, exact: true }).click({ timeout: 500 });
		await link.click({ timeout: 500 });
		await expect(page).toHaveTitle(`${name} – Voidstock`, { timeout: 1000 });
	}).toPass();
}
const show = (page: Page, list: string) => goTo(page, /^(Primes|Blueprints|Relics|Mods|Arcanes)$/.test(list) ? 'Inventory' : 'Progress', list);
/** One of the pages under Farming, from one of the others. */
const farm = (page: Page, name: string) => goTo(page, 'Farming', name);
/** One of the lists under Farming, Mastery. */
async function easy(page: Page, title: string) {
	await page.getByRole('group', { name: 'Easiest points' }).getByRole('button', { name: new RegExp(`^${title} \\d`) }).click();
	return page.getByRole('list', { name: title, exact: true });
}
/** Clicks before the page's script has started go nowhere. */
const tab = (page: Page, name: string) => expect(async () => {
	const button = page.getByRole('group', { name: /^(Type|Era)$/ }).getByRole('button', { name, exact: true });
	await button.click();
	await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 200 });
}).toPass();
const only = (page: Page, name: string) => page.getByLabel('Show', { exact: true }).selectOption({ label: name });
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
const tap = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}: \\d+\\. Add one$`) });
const count = (page: Page, name: string) => page.getByRole('spinbutton', { name, exact: true });

test('new people start with the inventory, which saves by itself', async ({ page }, info) => {
	await logIn(page, me(info));
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Inventory');
	await noSideScroll(page);
	await tab(page, 'Melee');
	await tap(page, 'Fang Prime Blade').click();
	await tap(page, 'Fang Prime Blade').click();
	await page.getByRole('button', { name: 'Add a full set of Fang Prime' }).click();
	await expect(count(page, 'Fang Prime Blade')).toHaveValue('4');
	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(count(page, 'Fang Prime Blade')).toHaveValue('2');
	await page.getByRole('button', { name: 'Already crafted: Fang Prime' }).click();
	await saved(page);
	await page.reload();
	await tab(page, 'Melee');
	await expect(count(page, 'Fang Prime Blade')).toHaveValue('2');
	await expect(page.getByRole('button', { name: 'Already crafted: Fang Prime' })).toHaveAttribute('aria-pressed', 'true');
});

test('the inventory works with the keyboard alone', async ({ page }, info) => {
	await logIn(page, me(info));
	// Keys pressed before the page's script has started go nowhere.
	await expect(async () => {
		await page.keyboard.press('/');
		await expect(page.getByRole('searchbox')).toBeFocused({ timeout: 200 });
	}).toPass();
	await page.keyboard.type('rhino');
	await page.getByRole('button', { name: 'Clear', exact: true }).click();
	await expect(page.getByRole('searchbox')).toHaveValue('');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await expect(page.getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0);
	await page.keyboard.type('fang');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Backspace');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('+');
	await expect(page.locator('.count')).toHaveCount(2);
	await page.keyboard.press('Control+z');
	await expect(page.locator('.count')).toHaveCount(1);
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.type('30');
	await page.keyboard.press('Enter');
	await expect(page.locator('.count')).toHaveValue('30');
	await expect(page.locator('[data-tap]').first()).toBeFocused();
});

test('a lost connection loses no taps', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.route('**/api/save', (r) => r.abort());
	await tap(page, 'Fang Prime Blade').click();
	await expect(page.getByText('Trying again')).toBeVisible();
	await page.unroute('**/api/save');
	await saved(page);
	await page.reload();
	await tab(page, 'Melee');
	await expect(count(page, 'Fang Prime Blade')).toHaveValue('1');
	problems.length = 0; // the browser reports the failed request
});

test('mastery and relics have the same quick lists', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Mastered');
	await tab(page, 'Melee');
	await page.getByRole('button', { name: 'Fang Prime', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Melee', exact: false }).last()).toContainText('1 of');
	const picture = page.getByRole('button', { name: 'Fang Prime', exact: true }).locator('img');
	await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
	await show(page, 'Relics');
	await page.getByRole('button', { name: /relic: 0\. Add one$/ }).first().click();
	await saved(page);
	await show(page, 'Primes');
	await expect(page.getByRole('button', { name: 'Already crafted: Fang Prime' })).toHaveAttribute('aria-pressed', 'true');
	await noSideScroll(page);
});

test('blueprints and parts of what is not a prime are counted and used', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Blueprints');
	await expect(page.getByRole('button', { name: 'Fang Blueprint: 0. Add one' })).toHaveCount(0); // under Melee
	await tab(page, 'All');
	await page.getByRole('button', { name: 'Rhino Blueprint: 0. Add one' }).click();
	await page.getByRole('button', { name: 'Rhino Chassis: 0. Add one' }).click();
	await page.getByRole('button', { name: 'Fang Blueprint: 0. Add one' }).click();
	await saved(page);
	await noSideScroll(page);
	await only(page, 'Missing parts');
	await expect(page.getByRole('button', { name: /^Rhino Systems/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /^Fang Blueprint/ })).toHaveCount(0);
	await page.goto(`${BASE}/farm`);
	await farm(page, 'Mastery');
	const group = (title: string) => page.locator('section', { has: page.getByRole('heading', { name: title, exact: true }) });
	await expect(await easy(page, 'Craft now')).toContainText('Fang');
	const reach = await easy(page, 'Within reach');
	await expect(reach.getByRole('listitem').filter({ hasText: 'Rhino' })).toContainText('2 parts missing');
	await reach.getByRole('button', { name: 'Rhino', exact: true }).click();
	const details = page.getByRole('dialog', { name: 'How to get Rhino' });
	await expect(details.getByRole('listitem').filter({ hasText: /^Systems/ })).toContainText('Fossa, Venus (Assassination), 23%');
	await noSideScroll(page);
	await details.getByRole('button', { name: 'Make it a goal' }).click();
	await expect(details.getByRole('button', { name: 'Remove the goal' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(details).toHaveCount(0);
	await expect(reach.getByRole('button', { name: 'Rhino', exact: true })).toBeFocused();
	await farm(page, 'Goals');
	await expect(page.getByText('2 of 4 parts')).toBeVisible();
	await expect(group('Missing parts')).toContainText('Rhino Systems');
	await page.getByRole('button', { name: 'Rhino is crafted' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Take out' }).click();
	await expect(page.getByRole('button', { name: 'Undo: Rhino is crafted' })).toBeVisible(); // it is saved now
	await page.goto(`${BASE}/inventory/blueprints`);
	await tab(page, 'All');
	await only(page, 'Everything');
	await expect(page.getByRole('button', { name: 'Rhino Chassis: 0. Add one' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Fang Blueprint: 1. Add one' })).toBeVisible();
});

test('intrinsics are typed, and count after a reload', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Intrinsics');
	await expect(count(page, 'Mastery Rank')).toHaveCount(0); // calculated
	await count(page, 'Piloting intrinsic').fill('99');
	await count(page, 'Piloting intrinsic').press('Enter');
	await expect(count(page, 'Piloting intrinsic')).toHaveValue('10');
	await expect(page.getByText('You have 15,000')).toBeVisible();
	await noSideScroll(page);
	await saved(page);
	await page.reload(); // each list has its own address
	await expect(count(page, 'Piloting intrinsic')).toHaveValue('10');
	await show(page, 'Mastered');
	await tab(page, 'Other');
	await expect(page.locator('[data-tap]')).toHaveText(['Plexus']);
	await page.getByLabel('Search').fill('bramma'); // under Primary, but searching goes through everything
	await page.getByRole('button', { name: 'Kuva Bramma', exact: true }).click();
	await page.getByRole('button', { name: 'Rank 40: Kuva Bramma' }).click();
	await saved(page);
	await page.reload();
	await tab(page, 'Primary');
	await expect(page.getByRole('button', { name: 'Rank 40: Kuva Bramma' })).toHaveAttribute('aria-pressed', 'true');
	await page.goBack();
	await expect(count(page, 'Piloting intrinsic')).toHaveValue('10');
	// The old addresses lead to the new ones, and a list is in one section only.
	for (const [old, now] of [['import', 'inventory'], ['import/relics', 'inventory/relics'], ['import/mastered', 'progress'], ['import/ranks', 'progress/ranks']]) {
		await page.goto(`${BASE}/${old}`);
		await expect(page).toHaveURL(new RegExp(`${BASE}/${now}$`));
	}
	for (const wrong of ['import/nonsense', 'inventory/nonsense', 'inventory/helminth', 'nonsense']) expect((await page.goto(`${BASE}/${wrong}`))!.status(), wrong).toBe(404);
});

test('the star chart is marked by planet or by mission, and counts', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Star chart');
	const way = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}: `) });
	await way('Earth, Normal').click();
	await expect(way('Earth, Normal')).toContainText('4 of 4');
	await expect(way('Whole star chart, Normal')).toContainText('4 of 18'); // with Mars, Isleweaver and the 12 of Tau
	await page.getByRole('button', { name: 'Earth', exact: true }).click();
	await expect(page.getByRole('button', { name: "Saya's Visions", exact: true })).toHaveText(/^Saya's Visions\s*[A-Z][a-z ]+$/); // gives no points
	await page.getByRole('button', { name: 'Steel Path: Mars Junction' }).click();
	await page.getByRole('button', { name: 'Pacific', exact: true }).click(); // off again
	await expect(way('Earth, Normal')).toContainText('3 of 4');
	await expect(way('Earth, Steel Path')).toContainText('1 of 4');
	await noSideScroll(page);
	await saved(page);
	await page.reload();
	await expect(way('Earth, Normal')).toContainText('3 of 4');
	await page.getByLabel('Search').fill('tau');
	await expect(page.locator('[data-tap]')).toHaveCount(12);
	await noSideScroll(page);
	await page.getByLabel('Search').fill('ara');
	await expect(page.locator('[data-tap]')).toHaveCount(1);
	await show(page, 'Intrinsics');
	await expect(page.getByText('2,024 of them from missions and junctions')).toBeVisible();
});

test('the small menu has no scrollbar', async ({ page }, info) => {
	test.skip(info.project.name === 'phone', 'There the menu is open or closed.');
	await logIn(page, me(info));
	await page.setViewportSize({ width: 1280, height: 420 });
	await page.getByRole('button', { name: 'Collapse menu' }).click();
	const menu = page.getByRole('navigation', { name: 'Pages' });
	expect(await menu.evaluate((n) => [n.scrollWidth - n.clientWidth, (n as HTMLElement).offsetWidth - n.clientWidth, n.scrollHeight > n.clientHeight])).toEqual([0, 0, true]);
});
test('the menu unfolds the lists without leaving the page', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/farm`);
	const menu = page.getByRole('navigation', { name: 'Pages' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Farming Mastery');
	if (info.project.name === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
	const fold = menu.getByRole('button', { name: 'Inventory', exact: true });
	await expect(menu.getByRole('link', { name: 'Relics', exact: true })).toHaveCount(0);
	await fold.click();
	await expect(page).toHaveURL(/farm$/);
	await expect(fold).toHaveAttribute('aria-expanded', 'true');
	await noSideScroll(page);
	await menu.getByRole('link', { name: 'Relics', exact: true }).click();
	await expect(page).toHaveURL(/inventory\/relics$/);
	if (info.project.name === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
	await expect(menu.getByRole('link', { name: 'Relics', exact: true })).toHaveAttribute('aria-current', 'page');
	await fold.click();
	await expect(menu.getByRole('link', { name: 'Relics', exact: true })).toHaveCount(0);
	await menu.getByRole('button', { name: 'Progress', exact: true }).click();
	await expect(menu.getByRole('link', { name: 'Star chart', exact: true })).toBeVisible();
	await menu.getByRole('button', { name: 'Trades', exact: true }).click();
	await expect(menu.getByRole('link', { name: 'Sell', exact: true })).toBeVisible();
	await expect(menu.getByRole('link', { name: 'Ducats', exact: true })).toBeVisible();
	await menu.getByRole('link', { name: 'History', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trades History');
});

test('the Helminth list has warframes only, without primes', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Helminth');
	await expect(page.locator('[data-tap]')).toHaveText(['Roar Rhino', 'Shock Volt', 'Shuriken Ash']);
	await page.getByLabel('Search', { exact: true }).fill('roar');
	await expect(page.locator('[data-tap]')).toHaveCount(1);
	await page.getByRole('button', { name: 'Roar Rhino', exact: true }).click();
	await expect(page.getByText('1 of 3 done')).toBeVisible();
	await saved(page);
	await noSideScroll(page);
	await page.reload();
	await show(page, 'Helminth');
	await expect(page.getByRole('button', { name: 'Roar Rhino', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await show(page, 'Mastered');
	await expect(page.getByRole('button', { name: 'Rhino', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('filters show what is left, and nothing vanishes under the finger', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Already crafted: Lex Prime' }).click();
	await tab(page, 'Secondary');
	await expect(page.locator('h2')).toHaveText(['Akbronco Prime', 'Lex Prime']);
	await only(page, 'Not crafted');
	await expect(page.locator('h2')).toHaveText(['Akbronco Prime']);
	await noSideScroll(page);
	await show(page, 'Mastered');
	await only(page, 'To do');
	const rhino = page.getByRole('button', { name: 'Rhino', exact: true });
	await rhino.click();
	await expect(rhino).toHaveAttribute('aria-pressed', 'true');
	await tab(page, 'Warframes'); // looking again
	await expect(rhino).toHaveCount(0);
	await page.getByRole('button', { name: 'Already crafted: Volt', exact: true }).click();
	await only(page, 'Crafted');
	await expect(page.locator('[data-tap]')).toHaveText(['Volt']);
	await show(page, 'Relics');
	await tab(page, 'Axi');
	await expect(page.locator('[data-tap]').first()).toHaveAccessibleName(/^Axi/);
	await noSideScroll(page);
	await saved(page);
	await page.goto(`${BASE}/farm`);
	await farm(page, 'Mastery');
	await expect(await easy(page, 'Level up')).toContainText('Volt');
});

test('warframes are suggested with their places, and resources can be entered without goals', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/farm`);
	await farm(page, 'Mastery');
	const frames = await easy(page, 'Warframes');
	await expect(frames.getByRole('listitem').filter({ hasText: 'Rhino' })).toContainText('Fossa, Venus (Assassination)');
	await frames.getByRole('button', { name: 'Rhino', exact: true }).click();
	const details = page.getByRole('dialog', { name: 'How to get Rhino' });
	await expect(details.getByRole('listitem').filter({ hasText: /^Chassis, Neuroptics, Systems/ })).toContainText('23%');
	await noSideScroll(page);
	await details.getByRole('button', { name: 'Close' }).click();
	await farm(page, 'Resources');
	const credits = page.getByRole('textbox', { name: 'Credits' });
	await Promise.all([page.waitForResponse('**/api/save'), credits.fill('250k').then(() => credits.blur())]);
	await page.getByLabel('Search').fill('orokin');
	await expect(page.getByRole('textbox', { name: 'Orokin Cell' })).toBeVisible();
	await noSideScroll(page);
	await page.reload();
	await farm(page, 'Resources');
	await expect(credits).toHaveValue('250,000');
	await credits.fill('+1500');
	await credits.press('Enter');
	await expect(credits).toHaveValue('251,500');
	await credits.fill('nonsense');
	await credits.press('Enter');
	await expect(credits).toHaveValue('251,500');
});

test('thirty relics are typed, not tapped', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Relics');
	const field = page.locator('.count').first();
	await field.fill('30');
	await field.press('Enter');
	await page.locator('[data-tap]').first().click();
	await expect(field).toHaveValue('31');
	await saved(page);
	await noSideScroll(page);
	await page.reload();
	await expect(field).toHaveValue('31');
	// Only the owned ones are shown. The button and searching bring the rest.
	await expect(page.locator('[data-tap]')).toHaveCount(1);
	await expect(async () => {
		await page.getByRole('button', { name: 'Add relics' }).click({ timeout: 500 });
		await expect(page.getByRole('button', { name: /relic: 0\. Add one$/ }).first()).toBeVisible({ timeout: 300 });
	}).toPass();
	await noSideScroll(page);
	await page.getByRole('button', { name: 'Show only mine' }).click();
	await expect(page.locator('[data-tap]')).toHaveCount(1);
	await expect(async () => { // typing before the page's script has started does nothing
		await page.getByLabel('Search', { exact: true }).fill('');
		await page.getByLabel('Search', { exact: true }).fill('axi b1');
		await expect(count(page, 'Axi B1 relic')).toBeVisible({ timeout: 300 });
	}).toPass();
	await count(page, 'Axi B1 relic').fill('4');
	await count(page, 'Axi B1 relic').press('Enter');
	await page.getByLabel('Search', { exact: true }).fill('');
	await tab(page, 'Axi');
	await expect(count(page, 'Axi B1 relic')).toHaveValue('4');
	await noSideScroll(page);
	await count(page, 'Axi B1 relic').fill('');
	await count(page, 'Axi B1 relic').press('Enter');
	await page.getByRole('group', { name: 'Era' }).getByRole('button').first().click();
	await field.fill('');
	await field.press('Enter');
	await expect(page.getByRole('button', { name: /relic: 0\. Add one$/ }).first()).toBeVisible();
	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(field).toHaveValue('31');
});

test('a relic is opened in three taps, with the best reward marked', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/open`);
	await expect(page.getByText('No relics entered yet')).toBeVisible();
	await page.goto(`${BASE}/inventory`);
	await show(page, 'Relics');
	await tab(page, 'Axi');
	await count(page, 'Axi B1 relic').fill('30');
	await count(page, 'Axi B1 relic').press('Enter');
	await saved(page);
	await page.goto(`${BASE}/open`);
	await page.getByRole('button', { name: /^Axi B1/ }).click();
	await page.getByRole('button', { name: 'Ash Prime Chassis Blueprint', exact: true }).click();
	await page.getByRole('button', { name: 'Fang Prime Blade', exact: true }).click();
	const list = page.getByRole('region', { name: 'Which one to take' });
	await expect(list.getByRole('listitem').first()).toContainText('Fang Prime Blade');
	await expect(list.getByRole('listitem').first()).toContainText('Worth 20 p');
	await expect(list.getByRole('listitem').first()).toContainText('Best pick');
	// A squadmate's reward, found by typing
	await page.getByLabel('Reward from another relic').fill('nikana bl');
	await page.getByLabel('Reward from another relic').press('Enter');
	await expect(list.getByRole('listitem')).toHaveCount(3);
	await noSideScroll(page);
	await list.getByRole('button', { name: 'Take Fang Prime Blade' }).click();
	await expect(page.getByText('Took Fang Prime Blade from Axi B1')).toBeVisible();
	await expect(page.getByText('29 left')).toBeVisible();
	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(page.getByText('30 left')).toBeVisible();
	await page.getByRole('button', { name: /something else/ }).click();
	await expect(page.getByText('29 left')).toBeVisible();
	const data = await page.evaluate(async () => (await fetch('/voidstock/account/export')).json());
	expect([data.parts, data.relics[0].quantity]).toEqual([[], 29]);
});

test('suggests which of the owned relics to open, goals first', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/inventory`);
	await show(page, 'Relics');
	await tab(page, 'Axi');
	for (const name of ['Axi B1', 'Axi B2', 'Axi G14']) await count(page, `${name} relic`).fill('2');
	await count(page, 'Axi G14 relic').blur();
	await tab(page, 'Lith');
	await count(page, 'Lith B1 relic').fill('3');
	await count(page, 'Lith B1 relic').blur();
	await saved(page);
	await page.goto(`${BASE}/open`);
	const next = page.getByRole('region', { name: 'Best to open next' });
	await expect(next.getByRole('listitem')).toHaveCount(3);
	await expect(next).toContainText('on average');
	// A mission takes one era: suggestions and relics follow it
	await tab(page, 'Lith');
	await expect(page.getByRole('button', { name: 'Lith B1, 3 owned' })).toBeVisible();
	await expect(page.getByRole('button', { name: /^Axi [A-Z]/ })).toHaveCount(0);
	await tab(page, 'Axi');
	await expect(page.getByRole('region', { name: 'Best Axi to open next' }).getByRole('listitem')).toHaveCount(3);
	await page.getByLabel('Search all relics').fill('b5'); // searching goes through every era
	await expect(page.getByRole('button', { name: 'Lith B5', exact: true })).toBeVisible();
	await tab(page, 'All');
	await expect(next).not.toContainText('Some prices are still missing', { timeout: 20_000 });
	await page.goto(`${BASE}/farm/sets?set=fang_prime_set`);
	await Promise.all([page.waitForResponse('**/api/save'), page.getByRole('button', { name: 'Goal', exact: true }).click()]);
	await page.goto(`${BASE}/open`);
	await expect(next.getByRole('listitem').first()).toContainText('your goal Fang Prime');
	await noSideScroll(page);
	const name = await next.getByRole('listitem').first().locator('strong').innerText();
	await next.getByRole('button').first().click();
	await expect(page.getByRole('heading', { name })).toContainText('2 left');
});

test('the overview has goals and easy mastery', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Already crafted: Rhino Prime' }).click();
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/farm/sets?set=fang_prime_set`);
	await Promise.all([page.waitForResponse('**/api/save'), page.getByRole('button', { name: 'Goal', exact: true }).click()]);
	await page.goto(`${BASE}/`);
	const part = (name: string) => page.locator('section', { has: page.getByRole('heading', { name, exact: true }) });
	await expect(part('Farming goals').getByRole('listitem')).toHaveText([/Fang Prime.*1 of 5 parts/s]);
	const easy = part('Easy mastery').getByRole('listitem');
	await expect(easy.first()).toContainText('Crafted, only needs levelling');
	expect(await easy.count()).toBeLessThanOrEqual(4);
	await noSideScroll(page);
	await easy.first().getByRole('link').click();
	await expect(page).toHaveTitle('Mastery – Voidstock');
});

test('prime sets show what can be crafted and which relics have the rest', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Add a full set of Ash Prime' }).click();
	await page.getByRole('button', { name: 'Add a full set of Fang Prime' }).click();
	await page.getByRole('button', { name: 'One less: Fang Prime Blade' }).click();
	await saved(page);
	await show(page, 'Relics');
	await tab(page, 'Axi');
	await count(page, 'Axi B1 relic').fill('2');
	await count(page, 'Axi B1 relic').blur();
	await saved(page);
	await page.goto(`${BASE}/farm/sets`);
	const part = (name: string) => page.locator('section', { has: page.getByRole('heading', { name }) });
	await expect(part('One part missing')).toContainText('Fang Prime');
	await noSideScroll(page);
	await page.getByRole('button', { name: 'I crafted Ash Prime' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Take out' }).click();
	await expect(part('Ready to craft')).toHaveCount(0);
	await page.getByRole('group', { name: 'Sets' }).getByRole('button', { name: 'Finished' }).click();
	await expect(page.getByRole('listitem')).toContainText(['Ash Prime']);
	await page.getByLabel('Search all sets').fill('fang');
	await page.getByRole('link', { name: 'Axi B1' }).first().click();
	await expect(page.getByRole('heading', { name: 'Axi B1' })).toContainText('2 left');
});

test('crafting takes out what it used, after a yes', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.getByRole('button', { name: 'Add a full set of Fang Prime' }).click();
	await page.getByRole('button', { name: 'Add a full set of Fang Prime' }).click();
	await saved(page);
	const blades = Number(await count(page, 'Fang Prime Blade').inputValue());
	await page.goto(`${BASE}/farm/sets?set=fang_prime_set`);
	const field = page.getByRole('spinbutton', { name: 'Fang Prime Blade' });
	const dialog = page.getByRole('dialog');
	const reopen = () => page.getByRole('link', { name: /^Fang Prime/ }).first().click();
	await page.getByRole('button', { name: 'Crafted', exact: true }).click();
	await expect(dialog).toContainText('Fang Prime Blade');
	await noSideScroll(page);
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await reopen();
	await expect(field).toHaveValue(String(blades));
	await page.getByRole('button', { name: 'Crafted', exact: true }).click();
	await dialog.getByRole('button', { name: 'Take out' }).click();
	const undo = page.getByRole('button', { name: /^Undo/ });
	await expect(undo).toBeVisible();
	await page.getByRole('button', { name: 'All', exact: true }).click(); // it is under Finished now
	await reopen();
	await expect(field).toHaveValue(String(blades / 2));
	await expect(page.getByRole('button', { name: 'Crafted', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await noSideScroll(page);
	await dialog.getByRole('button', { name: 'Close' }).click();
	await undo.click();
	await reopen();
	await expect(field).toHaveValue(String(blades));
	await expect(page.getByRole('button', { name: 'Crafted', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('resources for goals show how old the numbers are', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/farm?view=goals`);
	await page.getByLabel('Add a goal').fill('rhino pr');
	await page.getByRole('button', { name: /Rhino Prime/ }).click();
	await expect(page.getByRole('button', { name: 'Remove the goal Rhino Prime' })).toBeVisible();
	await farm(page, 'Resources');
	await page.getByRole('button', { name: 'For my goals' }).click();
	const cells = page.locator('li', { hasText: 'Orokin Cell' });
	await expect(cells).toContainText('not entered');
	await cells.getByRole('textbox').fill('5');
	await cells.getByRole('textbox').blur();
	await expect(cells).toContainText('just now');
	await Promise.all([page.waitForResponse('**/api/save'), page.getByRole('button', { name: 'These numbers are still right' }).click()]);
	await noSideScroll(page);
});

test('selling: suggestion, mark, sold, undo', async ({ page }, info) => {
	await logIn(page, me(info));
	for (let i = 0; i < 4; i++) await tap(page, 'Fang Prime Blade').click();
	for (let i = 0; i < 3; i++) await tap(page, 'Fang Prime Blueprint').click();
	await saved(page);
	await page.goto(`${BASE}/sell`);
	// Not crafted: two blades and one blueprint are kept.
	const sell = page.getByRole('list', { name: 'Sell for platinum' });
	await expect(sell).toContainText('2 spare');
	await expect(sell).toContainText('20 p');
	await expect(page.locator('section', { hasText: 'Below your limit of 5 p' }).getByRole('link', { name: 'Fang Prime Blueprint', exact: true })).toBeVisible();
	await noSideScroll(page);
	await page.getByRole('link', { name: 'Fang Prime Blade', exact: true }).click();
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
	await page.goto(`${BASE}/farm/sets?set=fang_prime_set`);
	await expect(page.getByRole('spinbutton', { name: 'Fang Prime Blade' })).toHaveValue('4');
	await noSideScroll(page);
});

test('selling: a set and its parts are not counted twice, and the card opens the sale', async ({ page }, info) => {
	await logIn(page, me(info));
	for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Add a full set of Soma Prime' }).click();
	await saved(page);
	await page.goto(`${BASE}/sell`);
	// One set is kept. The other is worth 60 together, and so are its three parts above the limit.
	await expect(page.locator('.hero')).toContainText('60 platinum');
	await expect(page.getByRole('button', { name: 'Pick for me' })).toHaveCount(0); // only for ducats
	await noSideScroll(page);
	await page.getByRole('listitem').filter({ hasText: 'Soma Prime Set' }).click({ position: { x: 20, y: 90 } });
	await expect(page.getByRole('dialog', { name: 'Prepare the sale' })).toContainText('Soma Prime Set');
	await page.getByRole('button', { name: 'Mark as for sale' }).click();
	await expect(page.getByText('Waiting for buyers')).toBeVisible();
	await expect(page.getByText('1 × 60 p')).toBeVisible();
	await noSideScroll(page);
	await page.getByRole('button', { name: 'Not for sale any more: Soma Prime Set' }).click();
	await expect(page.getByText('Nothing is marked for sale.')).toBeVisible();
});

test('anything can be sold: below the limit, not entered, or unknown', async ({ page }, info) => {
	await logIn(page, me(info));
	for (let i = 0; i < 2; i++) await tap(page, 'Fang Prime Blueprint').click();
	await saved(page);
	await page.goto(`${BASE}/sell`);
	const drawer = page.getByRole('dialog', { name: 'Prepare the sale' });
	const mark = page.getByRole('button', { name: 'Mark as for sale' });
	const what = page.getByRole('combobox', { name: 'What do you sell?' });
	await page.getByRole('link', { name: 'Fang Prime Blueprint', exact: true }).click();
	await expect(page.getByLabel('Price in platinum')).not.toHaveValue('');
	await mark.click();
	await expect(page.getByRole('button', { name: 'Sold: Fang Prime Blueprint' })).toBeVisible();
	// Never entered: it says so, and works after a second click.
	await page.getByRole('button', { name: 'Sell something' }).click();
	await what.fill('fang prime blade');
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Price in platinum')).toHaveValue('20');
	await mark.click();
	await expect(drawer.getByText("You didn't enter that many")).toBeVisible();
	await page.getByRole('button', { name: 'Mark it anyway' }).click();
	await expect(drawer).toHaveCount(0);
	await page.getByRole('button', { name: 'Sold: Fang Prime Blade' }).click();
	await expect(page.getByText('Sold and logged')).toBeVisible();
	// Something Voidstock has no data on.
	await page.getByRole('button', { name: 'Sell something' }).click();
	await what.fill('Primed Flow');
	await page.getByRole('option', { name: /Something else/ }).click();
	await page.getByLabel('Price in platinum').fill('40');
	await noSideScroll(page);
	await mark.click();
	await expect(page.getByText('1 × 40 p')).toBeVisible();
	await page.getByRole('button', { name: 'Sold: Primed Flow' }).click();
	await expect(page.getByRole('button', { name: 'Sold: Primed Flow' })).toHaveCount(0);
	await noSideScroll(page);
	await page.goto(`${BASE}/trades`);
	await expect(page.getByText('+60 p').first()).toBeVisible();
	await expect(page.getByText('Primed Flow')).toBeVisible();
	await page.goto(`${BASE}/`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
});

test('mods and arcanes are counted and sold by rank', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Mods');
	await expect(tap(page, 'Arcane Energize, rank 0')).toHaveCount(0);
	await expect(tap(page, 'Primed Continuity, rank 10')).toHaveText('Max');
	for (let i = 0; i < 3; i++) await tap(page, 'Primed Continuity, rank 10').click(); // one is kept
	await tap(page, 'Swift Mercy').click();
	const names = () => page.getByRole('heading', { level: 2 }).allTextContents();
	await tap(page, 'Umbral Fiber, rank 10').click();
	expect((await names()).slice(0, 4)).toEqual(['Peculiar Bloom', 'Primed Continuity', 'Umbral Fiber', 'Melee Riven Mod (Veiled)']); // legendary, then rivens
	await page.getByRole('button', { name: 'A to Z' }).click();
	expect(await names()).toEqual((await names()).toSorted((a, b) => a.localeCompare(b)));
	expect((await names())[0]).toBe('Ammo Case');
	await expect(tap(page, 'Peculiar Bloom, rank 5')).toBeVisible();
	await tab(page, 'Beast');
	expect((await names()).toSorted()).toEqual(['Assassin Posture', 'Enhanced Vitality']);
	await tab(page, 'Robotic');
	expect((await names()).toSorted()).toEqual(['Ammo Case', 'Enhanced Vitality', 'Retarget', 'Striker', 'Swift Deth', 'Warrior']);
	await tab(page, 'Antique');
	expect(await names()).toEqual(['Ubri-Kaneph']);
	await tap(page, 'Ubri-Kaneph, rank 5').click();
	await tab(page, 'Parazon');
	await expect(tap(page, 'Khra, rank 3')).toHaveCount(0); // that is a used up one
	await expect(tap(page, 'Khra, rank 0')).toHaveText('3');
	for (let i = 0; i < 2; i++) await tap(page, 'Khra, rank 0').click();
	await expect(page.getByText('3 charges')).toBeVisible();
	await expect(tap(page, 'Swift Mercy')).toBeVisible();
	await expect(tap(page, 'Primed Continuity, rank 10')).toHaveCount(0);
	await show(page, 'Arcanes');
	await expect(tap(page, 'Swift Mercy')).toHaveCount(0);
	await expect(tap(page, 'Arcane Energize, rank 5')).toHaveText('5');
	await tap(page, 'Arcane Energize, rank 0').click();
	await tap(page, 'Arcane Energize, rank 3').click();
	await tap(page, 'Arcane Energize, rank 3').click();
	await tab(page, 'Tektolyst artifacts');
	await expect(tap(page, 'Arcane Energize, rank 0')).toHaveCount(0);
	await expect(tap(page, 'Zid-an Sek-eel, rank 3')).toBeVisible();
	await saved(page);
	await noSideScroll(page);
	await page.goto(`${BASE}/sell`);
	const drawer = page.getByRole('dialog', { name: 'Prepare the sale' });
	const drawn = await page.request.get(`${BASE}/img/framed-ArcaneProjectionSteelPathWarcrimesA.png.svg`);
	expect([drawn.status(), drawn.headers()['content-type'], (await drawn.text()).split('<image ').length]).toEqual([200, 'image/svg+xml', 5]);
	await tab(page, 'Arcanes');
	await expect(page.getByRole('link', { name: 'Arcane Energize, rank 3', exact: true })).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Arcane Energize, rank 0' })).toContainText(/Rank 0\s*20 p\s*Rank 5\s*90 p/);
	await expect(page.getByRole('listitem').filter({ hasText: 'Arcane Energize, rank 3' })).toContainText(/Rank 0\s*20 p\s*Rank 3\s*90 p\s*Rank 5\s*90 p/);
	await expect(page.getByRole('link', { name: 'Primed Continuity, rank 10', exact: true })).toHaveCount(0);
	await page.getByRole('link', { name: 'Arcane Energize, rank 3', exact: true }).click();
	await expect(drawer.getByRole('group', { name: 'Rank' }).getByRole('button')).toHaveCount(6);
	await expect(drawer.getByRole('button', { name: 'Rank 3' })).toHaveAttribute('aria-pressed', 'true');
	await noSideScroll(page);
	await page.keyboard.press('Escape');
	await expect(drawer).toHaveCount(0);
	await tab(page, 'Mods');
	await expect(page.getByRole('link', { name: 'Ubri-Kaneph, rank 5', exact: true })).toHaveCount(0); // the only one
	await expect(page.getByText('Umbral Fiber')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Khra, rank 0', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Primed Continuity, rank 10', exact: true }).click();
	await expect(page.getByLabel('Price in platinum')).toHaveValue('90');
	await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('2');
	await drawer.getByRole('button', { name: 'Rank 0' }).click();
	await expect(page.getByLabel('Price in platinum')).toHaveValue('20');
	await drawer.getByRole('button', { name: 'Rank 10' }).click();
	await expect(page.getByLabel('Price in platinum')).toHaveValue('90');
	await noSideScroll(page);
	await page.getByRole('button', { name: 'Mark as for sale' }).click();
	await page.getByRole('button', { name: 'Sold: Primed Continuity, rank 10' }).click();
	await expect(page.getByText('Sold and logged')).toBeVisible();
	// Never entered: no questions asked.
	await page.getByRole('button', { name: 'Sell something' }).click();
	await page.getByRole('combobox', { name: 'What do you sell?' }).fill('serration');
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Price in platinum')).toHaveValue('20');
	await page.getByRole('button', { name: 'Mark as for sale' }).click();
	await expect(page.getByRole('button', { name: 'Sold: Serration, rank 0' })).toBeVisible();
	// They have nothing to do with ducats.
	await page.goto(`${BASE}/ducats`);
	await expect(page.getByText('Arcane Energize')).toHaveCount(0);
	await page.goto(`${BASE}/trades`);
	await expect(page.getByText('Primed Continuity, rank 10 ×2')).toBeVisible();
	await page.goto(`${BASE}/inventory/mods`);
	await expect(tap(page, 'Swift Mercy')).toBeVisible();
	await expect(count(page, 'Primed Continuity, rank 10')).toHaveValue('1');
});

test('Baro: a countdown until he comes, then what is missing', async ({ page }, info) => {
	await logIn(page, me(info));
	await show(page, 'Mods');
	await tap(page, 'Primed Continuity, rank 0').click();
	await saved(page);
	const card = (name: string) => page.getByRole('listitem').filter({ hasText: name });
	await expect(async () => {
		await page.goto(`${BASE}/baro`);
		await expect(card('Primed Continuity')).toBeVisible({ timeout: 1000 });
	}).toPass();
	await expect(page.getByText('Leaves in')).toBeVisible();
	await expect(card('Primed Continuity')).toContainText('1 owned');
	await expect(card('Peculiar Bloom')).toContainText(/Missing.*250.*200,000/s);
	await expect(card('Kulstar')).toContainText('Missing');
	await expect(card('Axi A1')).toContainText('Missing');
	await expect(page.getByText('4 missing')).toBeVisible();
	await expect(card('Affinity Booster')).toHaveCount(0);
	await noSideScroll(page);
	await tab(page, 'Other (3)');
	await expect(card('Affinity Booster 3 Day')).toBeVisible();
	await expect(card('Kulstar')).toHaveCount(0);
	await expect(page.getByText('Missing', { exact: true })).toHaveCount(0);
	// Two days and a bit earlier.
	await page.clock.setFixedTime(Date.now() - 50 * 3_600_000);
	await page.reload();
	await expect(page.getByText('Arrives in')).toBeVisible();
	await expect(page.getByText(/2 d [01] h/)).toBeVisible();
	await expect(page.getByText(/Orcus Relay, Pluto/)).toBeVisible();
	await expect(page.getByRole('list', { name: 'Mods' })).toHaveCount(0);
	await noSideScroll(page);
});

test('ducats: picked for a number, traded in together, and undone', async ({ page }, info) => {
	await logIn(page, me(info));
	for (let i = 0; i < 4; i++) await tap(page, 'Fang Prime Blueprint').click();
	for (let i = 0; i < 3; i++) await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/ducats`);
	const part = page.getByRole('listitem').filter({ hasText: 'Fang Prime Blueprint' });
	const basket = page.getByRole('region', { name: 'Chosen parts' });
	await expect(part).toContainText('3 spare, 1 kept for crafting'); // one is kept
	await expect(page.getByText('Fang Prime Blade')).toHaveCount(0); // sells for more than the limit
	await expect(part).toContainText(/(Great|Good|Fair|Poor) deal/);
	await expect(basket).toHaveCount(0);
	const each = Number(await part.locator('.worth strong').innerText());
	await page.getByLabel('How many ducats do you need?').fill(String(each + 1));
	await page.getByRole('button', { name: 'Pick for me' }).click();
	await expect(part).toContainText('2 of 3');
	await expect(basket).toContainText(`${each * 2} ducats`);
	await noSideScroll(page);
	await basket.getByRole('button', { name: 'Traded in' }).click();
	await expect(part).toContainText('1 spare');
	await expect(basket).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(part).toContainText('3 spare, 1 kept for crafting');
	// Every tap adds one, and after the last one it starts again.
	for (const n of [1, 2, 3]) {
		await part.getByRole('button', { name: 'Fang Prime Blueprint', exact: true }).click();
		await expect(part).toContainText(`${n} of 3`);
	}
	await part.getByRole('button', { name: 'Fang Prime Blueprint', exact: true }).click();
	await expect(basket).toHaveCount(0);
	// More than there is: everything is chosen, and it says what is missing.
	await page.getByLabel('How many ducats do you need?').fill('5000');
	await page.getByRole('button', { name: 'Pick for me' }).click();
	await expect(basket).toContainText('ducats short');
	await page.getByLabel('Also parts worth 5 p or more').check();
	await expect(page.getByRole('button', { name: 'Fang Prime Blade', exact: true })).toBeVisible();
	await noSideScroll(page);
	await part.getByRole('link', { name: 'Sell Fang Prime Blueprint to a player instead' }).click();
	await expect(page.getByLabel('Price in platinum')).toBeVisible();
});

test('a kept copy is only sold after a second yes', async ({ page }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/farm/sets?set=fang_prime_set`);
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
	const field = (name: string) => page.getByRole('combobox', { name, exact: true });
	await page.getByRole('button', { name: 'Add a riven' }).click();
	await expect(field('Weapon')).toBeFocused();
	await expect(field('Buff 1')).toBeDisabled();
	await page.keyboard.type('som');
	await page.keyboard.press('Enter'); // goes on to the first buff
	await expect(field('Weapon')).toHaveValue('Soma');
	await expect(field('Buff 1')).toBeFocused();
	await page.keyboard.type('ms');
	await expect(page.getByRole('option')).toHaveText([/^Multishot/]);
	await page.keyboard.press('Enter');
	await page.keyboard.type('147');
	await page.keyboard.press('Enter');
	await page.keyboard.type('crit ch');
	await page.getByRole('option', { name: 'Critical Chance', exact: true }).click();
	await page.keyboard.type('500');
	await expect(page.getByText('Not possible here')).toBeVisible();
	await field('Curse, if any').fill('zo');
	await noSideScroll(page);
	await field('Curse, if any').press('Tab');
	await expect(field('Curse, if any')).toHaveValue('Zoom');
	await page.getByLabel('Curse, if any: value').fill('-32.1');
	await expect(page.getByText('Keep it')).toBeVisible();
	await field('Third buff, if any').click();
	await expect(page.getByRole('option', { name: 'Multishot' })).toHaveCount(0); // it is there already
	await page.getByRole('button', { name: 'Estimate the price' }).click();
	await expect(page.getByText('Based on asking prices')).toBeVisible();
	// Reloading too early would cancel the request.
	await Promise.all([page.waitForResponse('**/api/riven'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
	await page.reload();
	await expect(page.getByRole('button', { name: 'Soma', exact: true })).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Multishot' }).first()).toContainText('+147.0%');
	// The panel lies over the page. Leaving it by accident asks first when something would be lost.
	const drawer = page.getByRole('dialog', { name: 'Rate a riven' });
	await page.getByRole('button', { name: 'Soma', exact: true }).click();
	await expect(drawer).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(drawer).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Soma', exact: true })).toBeFocused();
	await page.getByRole('button', { name: 'Soma', exact: true }).click();
	await page.getByLabel('Rolls').fill('3');
	page.once('dialog', (d) => void d.dismiss());
	await page.keyboard.press('Escape');
	await expect(drawer).toBeVisible();
	await page.getByRole('combobox', { name: 'Weapon', exact: true }).click();
	await expect(page.getByRole('listbox')).toBeVisible();
	await page.keyboard.press('Escape'); // only the list
	await expect(page.getByRole('listbox')).toHaveCount(0);
	await expect(drawer).toBeVisible();
	await noSideScroll(page);
	await drawer.getByRole('button', { name: 'Close' }).click();
	await expect(drawer).toHaveCount(0);
	await noSideScroll(page);
});

test('goals show missing parts, relics and resources', async ({ page }, info) => {
	await logIn(page, me(info));
	await page.goto(`${BASE}/farm?view=goals`);
	await page.getByLabel('Add a goal').fill('fang pr');
	await page.getByRole('button', { name: /Fang Prime/ }).click();
	await expect(page.getByText('0 of 5 parts').or(page.getByText('0 of 4 parts')).or(page.getByText('0 of 3 parts'))).toBeVisible();
	await farm(page, 'Relics to farm');
	await expect(page.getByText(/Fang Prime Blade \d+%/).first()).toBeVisible();
	await noSideScroll(page);
	// Fang Prime is made of prime parts only. Rhino Prime needs resources too.
	await farm(page, 'Goals');
	await page.getByLabel('Add a goal').fill('rhino pr');
	await page.getByRole('button', { name: /Rhino Prime/ }).click();
	await farm(page, 'Resources');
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
	await farm(page, 'Mastery');
	await expect(await easy(page, 'Craft now')).toContainText('Soma Prime');
	const reach = await easy(page, 'Within reach');
	await reach.getByRole('button', { name: 'Fang Prime', exact: true }).click();
	const details = page.getByRole('dialog', { name: 'How to get Fang Prime' });
	await expect(details).toContainText('or 20\u00a0p'); // one more blade
	await details.getByRole('button', { name: 'Close' }).click();
	await expect(await easy(page, 'Simple blueprints')).toContainText('credits');
	await noSideScroll(page);
	await expect(page.locator('.hero')).toContainText('you already crafted gets you there');
	const level = await easy(page, 'Level up');
	await level.getByRole('button', { name: 'Lex Prime is mastered' }).click();
	await expect(level).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo: Lex Prime is mastered' }).click();
	await expect(level).toContainText('Lex Prime');
	await level.getByRole('button', { name: 'Lex Prime is mastered' }).click();
	await expect(level).toHaveCount(0);
	await (await easy(page, 'Craft now')).getByRole('button', { name: 'Make Soma Prime a goal' }).click();
	await expect(page.getByRole('button', { name: 'Remove the goal Soma Prime' })).toBeVisible();
	await farm(page, 'Goals');
	await expect(page.getByText('Soma Prime', { exact: true })).toBeVisible();
});

test('settings, listings, export and deletion', async ({ page }, info) => {
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	await page.goto(`${BASE}/account`);
	await expect(page.getByRole('link', { name: `Account: ${nameOf(me(info))}` })).toContainText(nameOf(me(info)));
	await page.getByLabel('Sell from this price').fill('25');
	await page.getByLabel('Your name at warframe.market').fill('https://warframe.market/profile/June');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByLabel('Your name at warframe.market')).toHaveValue('june');
	await page.goto(`${BASE}/sell`);
	await page.getByRole('button', { name: 'On warframe.market' }).click();
	await expect(page.getByText('Visible listings of june')).toBeVisible();
	await expect(page.getByText('Primed Continuity, rank 10')).toBeVisible();
	const data = await page.evaluate(async () => (await fetch('/voidstock/account/export')).json());
	expect(data).toMatchObject({ account: { threshold: 25 }, logins: [{ provider: 'discord', user_id: me(info) }], parts: [{ quantity: 1 }] });
	await page.goto(`${BASE}/account`);
	page.on('dialog', (d) => d.accept());
	await page.getByRole('button', { name: 'Delete account' }).click();
	await expect(page.getByRole('link', { name: 'Continue with Discord' })).toBeVisible();
	await logIn(page, me(info));
	await expect(tap(page, 'Fang Prime Blade')).toHaveText(/Blade/);
	await expect(page.locator('.count')).toHaveCount(0);
});

test('people choose a name first, and nobody else can have it', async ({ page, browser }, info) => {
	await logIn(page, me(info));
	const other = await (await browser.newContext({ baseURL: info.project.use.baseURL, extraHTTPHeaders: { 'x-test-address': info.testId } })).newPage();
	await other.context().addCookies([{ name: 'person', value: 'short-' + info.project.name, url: 'http://localhost:4198' }]);
	await other.goto(`${BASE}/`);
	await other.getByRole('link', { name: 'Continue with Discord' }).click();
	const field = other.getByRole('textbox', { name: 'Your name' });
	await expect(field).toHaveValue('short-' + info.project.name); // from Discord
	await other.goto(`${BASE}/sell`); // no way around it
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('Choose a name');
	await expect(async () => {
		await field.fill(nameOf(me(info)).toUpperCase());
		await other.getByRole('button', { name: 'Continue' }).click();
		await expect(other.getByText('Somebody else has that name.')).toBeVisible({ timeout: 2000 });
	}).toPass();
	await noSideScroll(other);
	await field.fill('short-' + info.project.name);
	await other.getByRole('button', { name: 'Continue' }).click();
	await expect(other).toHaveURL(/\/sell$/); // where they wanted to go
	await other.close();
	// Later it changes on the account page.
	await page.goto(`${BASE}/account`);
	await expect(page.getByText('3 of 3 changes left')).toBeVisible();
	await expect(async () => {
		await page.getByRole('textbox', { name: 'Your name', exact: true }).fill('new-' + nameOf(me(info)));
		await page.getByRole('button', { name: 'Change', exact: true }).click({ timeout: 1000 });
	}).toPass();
	await expect(page.getByText('2 of 3 changes left')).toBeVisible();
	await expect(page.getByRole('link', { name: `Account: new-${nameOf(me(info))}` })).toBeVisible();
	await noSideScroll(page);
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
	expect((await api.get(`${BASE}/farm/sets`, { maxRedirects: 0 })).status()).toBe(303);
	expect(new URL((await api.get(`${BASE}/parts?set=x`, { maxRedirects: 0 })).headers().location, `http://x${BASE}/parts`).href).toBe(`http://x${BASE}/farm/sets?set=x`); // the old address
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
	await tab(page, 'All');
	await expect(page.locator('.chips .count')).toHaveCount(50);
	expect(taps).toBeLessThan(30_000);
});

test('a profile is private until its owner shares it, and shows only what they chose', async ({ page, browser }, info) => {
	const name = nameOf(me(info));
	await logIn(page, me(info));
	await tap(page, 'Fang Prime Blade').click();
	await saved(page);
	const post = (action: string, data: object) => page.evaluate(async ([a, d]) => (await fetch(`/voidstock/api/${a}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: d })).status, [action, JSON.stringify(data)] as const);
	const { parts } = await page.evaluate(async () => (await fetch('/voidstock/account/export')).json());
	expect(await post('sell', { item: parts[0].item_id, quantity: 1, price: 76543, sure: true })).toBe(200);
	// Somebody else, and a visitor without a login.
	const context = { baseURL: info.project.use.baseURL, extraHTTPHeaders: { 'x-test-address': info.testId } };
	const other = await (await browser.newContext(context)).newPage();
	const visitor = await (await browser.newContext(context)).newPage();
	await logIn(other, me(info).slice(0, 58) + '-o');
	for (const p of [other, visitor]) expect((await p.goto(`${BASE}/people/${name}`))!.status()).toBe(404);
	const find = async (text: string) => {
		await other.goto(`${BASE}/people`);
		await other.getByRole('textbox', { name: 'Name in Voidstock' }).fill(text);
		await other.keyboard.press('Enter');
	};
	const none = (text: string) => expect(other.getByText(`No public profile with the name ${text}.`)).toBeVisible();
	await find(name);
	await none(name);
	await expect(other.getByText('Your profile is private.')).toBeVisible();
	await noSideScroll(other);

	await page.goto(`${BASE}/account`);
	await expect(async () => {
		await page.getByRole('checkbox', { name: /^Public/ }).check();
		await expect(page.getByRole('checkbox', { name: /^Inventory/ })).toBeChecked({ timeout: 500 });
	}).toPass();
	await expect(page.getByRole('checkbox', { name: /^For sale/ })).not.toBeChecked();
	expect((await visitor.goto(`${BASE}/people/${name}`))!.status()).toBe(404); // nothing before saving
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Saved. Your profile is public.')).toBeVisible();
	await noSideScroll(page);

	const answer = (await visitor.goto(`${BASE}/people/${name}`))!;
	expect([answer.status(), answer.headers()['x-robots-tag']]).toEqual([200, 'noindex, nofollow']);
	await expect(visitor.getByText('Log in to see what you could do together.')).toBeVisible();
	expect(await visitor.content()).not.toMatch(/76,?543/);
	await expect(visitor.getByRole('main').getByRole('link', { name: 'For sale' })).toHaveCount(0);
	await noSideScroll(visitor);
	expect((await visitor.goto(`${BASE}/people/${name}/sales`))!.status()).toBe(404);
	expect((await visitor.goto(`${BASE}/people/${name}/nothing`))!.status()).toBe(404);
	// The pages look like one's own, but nothing can be changed.
	await visitor.goto(`${BASE}/people/${name}`);
	for (const list of ['Primes', 'Blueprints', 'Relics', 'Mods', 'Arcanes', 'Mastered', 'Star chart', 'Intrinsics', 'Helminth', 'Rivens', 'Goals']) {
		await visitor.getByRole('main').getByRole('link', { name: list, exact: true }).click();
		await expect(visitor.getByRole('heading', { level: 1 })).toContainText(list);
		await expect(visitor.locator('[data-tap], [data-less], input[type=number]')).toHaveCount(0);
		await expect(visitor.getByRole('button', { name: /Add|Undo|Mark all|crafted/ })).toHaveCount(0);
		await noSideScroll(visitor);
		if (list === 'Primes') await expect(visitor.getByRole('listitem').filter({ hasText: 'Fang Prime' })).toContainText('Blade');
		await visitor.getByRole('heading', { level: 1 }).getByRole('link', { name }).click();
	}
	// The menu groups them as it does one's own.
	await visitor.goto(`${BASE}/people/${name}`);
	const menu = visitor.getByRole('button', { name: 'Open menu' });
	if (await menu.isVisible()) await menu.click();
	const theirs = visitor.getByRole('group', { name: `Profile of ${name}` });
	await expect(theirs.getByRole('link', { name: 'Primes' })).toBeHidden();
	await theirs.getByRole('button', { name: 'Inventory' }).click();
	await theirs.getByRole('link', { name: 'Primes' }).click();
	await expect(visitor.getByRole('heading', { level: 1 })).toContainText('Primes');
	expect((await visitor.request.get(`${BASE}/people`, { maxRedirects: 0 })).status()).toBe(303);

	await page.getByRole('checkbox', { name: /^For sale/ }).check();
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Saved. Your profile is public.')).toBeVisible();
	await find(name.slice(0, -1)); // a part of it is not enough
	await none(name.slice(0, -1));
	await find(name);
	await expect(other.getByRole('region', { name: 'Together' })).toBeVisible();
	await expect(async () => {
		await other.getByRole('main').getByRole('link', { name: 'For sale' }).click({ timeout: 1000 });
		await expect(other.getByRole('main').getByText('76,543 p', { exact: true })).toBeVisible({ timeout: 500 });
	}).toPass();
	await noSideScroll(other);

	await page.getByRole('checkbox', { name: /^Public/ }).uncheck();
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Saved. Your profile is private.')).toBeVisible();
	for (const p of [other, visitor]) expect((await p.goto(`${BASE}/people/${name}`))!.status()).toBe(404);
	await page.goto(`${BASE}/people/${name}`);
	await expect(page.getByText('Only you can see this preview.')).toBeVisible();
	await other.close();
	await visitor.close();
});
