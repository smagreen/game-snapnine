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

test('the sound switch turns sound off and is remembered', async ({ page }) => {
  expect((await state(page)).sound).toBe(true);
  await page.locator('#sound-btn').click();
  await expect(page.locator('#sound-btn')).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  expect((await state(page)).sound).toBe(false);
  await expect(page.locator('#sound-btn')).toHaveText('🔇');
});

test('the header spans the board and tray', async ({ page }) => {
  const hud = (await page.locator('#hud').boundingBox())!;
  const first = await hook<Pt>(page, 'slotCenter', 0);
  const last = await hook<Pt>(page, 'slotCenter', 2);
  expect(hud.x).toBeLessThan(Math.min(first.x, last.x));
  expect(hud.x + hud.width).toBeGreaterThan(Math.max(first.x, last.x));
});
