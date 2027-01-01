import { expect, test, type Page } from '@playwright/test';
import { hook, mouseDrag, state, type Pt } from './helpers';

const E = '.........';

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});
test.afterEach(() => expect(errors).toEqual([]));

async function drop(page: Page, slot: number, row: number, col: number) {
  await mouseDrag(page, await hook<Pt>(page, 'slotCenter', slot), await hook<Pt>(page, 'dropPoint', slot, row, col));
}

test('a combo in a streak shows "+N" and a banner, and the score counts up to the total', async ({ page }) => {
  await hook(page, 'set', {
    board: ['...######', '###......', '###......', E, E, E, E, E, '........#'],
    tray: ['line3:0', 'line1:0', null], streak: 2,
  });
  await drop(page, 0, 0, 0);
  await expect(page.locator('.pop')).toHaveText('+83');
  await expect(page.locator('.banner')).toContainText('Combo ×2');
  await expect(page.locator('.banner')).toContainText('Streak 3');
  await expect(page.locator('#score')).toHaveText('83');
  await expect(page.locator('.banner')).toHaveCount(0, { timeout: 3000 });
});

test('a single clear outside a streak shows "+N" but no banner', async ({ page }) => {
  await hook(page, 'set', { board: ['########.', E, E, E, E, E, E, E, '#........'], tray: ['line1:0', 'line1:0', null] });
  await drop(page, 0, 0, 8);
  await expect(page.locator('.pop')).toHaveText('+19');
  await expect(page.locator('.banner')).toHaveCount(0);
});

test('placing without a clear shows no "+N"', async ({ page }) => {
  await hook(page, 'set', { board: Array(9).fill(E), tray: ['square:0', 'line1:0', null] });
  await drop(page, 0, 4, 4);
  await expect(page.locator('#score')).toHaveText('4');
  await expect(page.locator('.pop')).toHaveCount(0);
});

test('beating the best score mid-game announces it once', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('snapnine.best.v1', '10'));
  await page.reload();
  await hook(page, 'set', { board: ['########.', '########.', E, E, E, E, E, E, '#........'], tray: ['line1:0', 'line1:0', 'square:0'] });
  await drop(page, 0, 0, 8);
  await expect(page.locator('.banner')).toContainText('New best!');
  await expect(page.locator('#best-chip')).toHaveClass(/beaten/);
  await expect(page.locator('.banner')).toHaveCount(0, { timeout: 3000 });
  await drop(page, 1, 1, 8);
  await page.waitForTimeout(150);
  await expect(page.locator('.banner')).toHaveCount(0);
});

test('the header spans the board and tray', async ({ page }) => {
  const hud = (await page.locator('#hud').boundingBox())!;
  const first = await hook<Pt>(page, 'slotCenter', 0);
  const last = await hook<Pt>(page, 'slotCenter', 2);
  expect(hud.x).toBeLessThan(Math.min(first.x, last.x));
  expect(hud.x + hud.width).toBeGreaterThan(Math.max(first.x, last.x));
});

test('rotating to landscape and back to portrait keeps the header in bounds and game-over buttons aligned', async ({ page }) => {
  const checker = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
    '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];
  await page.evaluate(() => {
    (window as any).__shared = false;
    (navigator as any).share = () => { (window as any).__shared = true; return Promise.resolve(); };
  });
  await page.setViewportSize({ width: 402, height: 874 });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await page.waitForTimeout(100);

  // Rotate to landscape, then back to portrait.
  await page.setViewportSize({ width: 874, height: 402 });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 402, height: 874 });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await page.waitForTimeout(450);

  const hud = (await page.locator('#hud').boundingBox())!;
  expect(hud.x).toBeGreaterThanOrEqual(0);
  expect(hud.x + hud.width).toBeLessThanOrEqual(402);
  expect(hud.y).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);

  // End a Daily game so both Try again and Share are shown, then tap the exact centre of Try again.
  await hook(page, 'mode', 'daily');
  await hook(page, 'set', { board: checker, tray: ['line1:0', 'square:0', null], score: 50 });
  await drop(page, 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#share-btn')).toBeVisible();

  const again = (await page.locator('#again-btn').boundingBox())!;
  await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2);
  await expect(page.locator('#over')).toBeHidden();
  expect(await page.evaluate(() => (window as any).__shared)).toBe(false);
  expect((await state(page)).score).toBe(0);
});
