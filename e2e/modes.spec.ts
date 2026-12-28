import { expect, test, type Page } from '@playwright/test';
import { hook, mouseDrag, state, type Pt } from './helpers';

const E = '.........';
const CHECKER = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
  '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];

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

async function pickMode(page: Page, label: 'Normal' | 'Easy' | 'Daily') {
  await page.locator('#menu-btn').click();
  await page.locator('.segmented button', { hasText: label }).click();
}

test('each mode keeps its own game: switching never loses one', async ({ page }) => {
  await hook(page, 'set', { board: ['###......', E, E, E, E, E, E, E, E], tray: ['line1:0', 'square:0', 'bigT:0'], score: 40 });
  await pickMode(page, 'Easy');
  let s = await state(page);
  expect(s.mode).toBe('easy');
  expect(s.board).toEqual(Array(9).fill(E));
  expect(s.score).toBe(0);
  await expect(page.locator('#mode-label')).toHaveText('Easy');
  await expect(page.locator('.segmented button[aria-checked="true"]')).toHaveText('Easy');
  await expect(page.locator('#mode-note')).toContainText('every set of three');

  await page.locator('.segmented button', { hasText: 'Normal' }).click();
  s = await state(page);
  expect(s.mode).toBe('normal');
  expect(s.board[0]).toBe('###......');
  expect(s.score).toBe(40);
  await expect(page.locator('#mode-label')).toHaveText('Score');
});

test('the mode chosen is opened again next time', async ({ page }) => {
  await pickMode(page, 'Easy');
  await page.locator('#menu-close').click();
  const tray = (await state(page)).tray;
  await page.reload();
  const s = await state(page);
  expect(s.mode).toBe('easy');
  expect(s.tray).toEqual(tray);
});

test('Easy has its own best score', async ({ page }) => {
  // A best from earlier games, with no game in progress.
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('snapnine.best.v1', '500'); });
  await page.reload();
  await expect(page.locator('#best')).toHaveText('500');
  await pickMode(page, 'Easy');
  await expect(page.locator('#best')).toHaveText('0');
  await page.locator('#menu-close').click();
  await hook(page, 'set', { board: ['########.', E, E, E, E, E, E, E, '#........'], tray: ['line1:0', 'square:0', null] });
  await drop(page, 0, 0, 8);
  await expect(page.locator('#best')).toHaveText('19');
  await pickMode(page, 'Normal');
  await expect(page.locator('#best')).toHaveText('500');
});

test('the daily challenge deals the same pieces every time it is started', async ({ page }) => {
  await hook(page, 'setToday', '2026-12-28');
  await pickMode(page, 'Daily');
  const first = await state(page);
  expect(first.mode).toBe('daily');
  expect(first.day).toBe('2026-12-28');
  await expect(page.locator('#mode-label')).toHaveText('Daily · 28 Dec');
  await expect(page.locator('#mode-note')).toContainText('28 Dec');
  await page.locator('#menu-close').click();

  // Play a piece, then restart: the same three pieces come back.
  const p = first.tray[0]!;
  await hook(page, 'set', { tray: first.tray });
  await drop(page, 0, 0, 0);
  expect((await state(page)).tray[0]).toBeNull();
  await page.locator('#menu-btn').click();
  await expect(page.locator('#newgame-btn')).toHaveText('Restart');
  await page.locator('#newgame-btn').click();
  await expect(page.locator('#confirm-title')).toHaveText("Restart today's challenge?");
  await page.locator('#confirm-go').click();
  const again = await state(page);
  expect(again.tray).toEqual(first.tray);
  expect(again.tray[0]).toBe(p);
  expect(again.score).toBe(0);

  // Another day has other pieces.
  await hook(page, 'setToday', '2026-12-29');
  await pickMode(page, 'Normal');
  await page.locator('.segmented button', { hasText: 'Daily' }).click();
  // The 28th's game in progress gives way to the 29th's challenge.
  const next = await state(page);
  expect(next.day).toBe('2026-12-29');
  await expect(page.locator('#toast')).toContainText("Yesterday's challenge is over");
});

test('a daily game in progress resumes after a reload', async ({ page }) => {
  await pickMode(page, 'Daily');
  await page.locator('#menu-close').click();
  const before = await state(page);
  await drop(page, 0, 0, 0);
  const placed = await state(page);
  await page.reload();
  const after = await state(page);
  expect(after.mode).toBe('daily');
  expect(after.day).toBe(before.day);
  expect(after.board).toEqual(placed.board);
  expect(after.tray).toEqual(placed.tray);
});

test('the daily game-over card shows today\'s best and shares it', async ({ page }) => {
  await page.evaluate(() => {
    (window as any).__shared = null;
    (navigator as any).share = (d: unknown) => { (window as any).__shared = d; return Promise.resolve(); };
  });
  await hook(page, 'setToday', '2026-12-28');
  await pickMode(page, 'Daily');
  await page.locator('#menu-close').click();
  await hook(page, 'set', { board: CHECKER, tray: ['line1:0', 'square:0', null], score: 50 });
  await drop(page, 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#over-mode')).toHaveText('Daily challenge · 28 Dec');
  await expect(page.locator('#over-best-label')).toHaveText("Today's best");
  await expect(page.locator('#over-best')).toHaveText('51');
  await expect(page.locator('#again-btn')).toHaveText('Try again');
  await page.locator('#share-btn').click();
  const shared = await page.evaluate(() => (window as any).__shared);
  expect(shared.text).toContain('28 Dec 2026');
  expect(shared.text).toContain('51');

  await page.locator('#again-btn').click();
  const s = await state(page);
  expect([s.mode, s.day, s.score]).toEqual(['daily', '2026-12-28', 0]);
  await expect(page.locator('#best')).toHaveText('51');
});

test('the Normal game-over card has no daily extras', async ({ page }) => {
  await hook(page, 'set', { board: CHECKER, tray: ['line1:0', 'square:0', null] });
  await drop(page, 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#over-mode')).toBeHidden();
  await expect(page.locator('#share-btn')).toBeHidden();
  await expect(page.locator('#again-btn')).toHaveText('Play again');
});

test('switching mode during the game-over wave does not show the card over the new game', async ({ page }) => {
  await hook(page, 'set', { board: CHECKER, tray: ['line1:0', 'square:0', null] });
  await drop(page, 0, 8, 8);
  await hook(page, 'mode', 'easy');
  await page.waitForTimeout(1500);
  await expect(page.locator('#over')).toBeHidden();
  expect((await state(page)).mode).toBe('easy');
});

test('a colour theme applies at once and is kept', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'lavender');
  await page.locator('#menu-btn').click();
  await expect(page.locator('#themes button')).toHaveCount(4);
  await page.locator('#themes button', { hasText: 'Night' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(page.locator('#themes button[aria-checked="true"]')).toHaveText('Night');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#181a2e');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(24, 26, 46)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  expect((await state(page)).theme).toBe('night');
});

test('Keep colours leaves placed blocks in their piece\'s colour, and is kept', async ({ page }) => {
  // The red single block (colour 1) sits at the top left; sample the middle of it.
  await hook(page, 'set', { board: ['1........', E, E, E, E, E, E, E, '#........'], tray: ['line1:0', 'square:0', 'bigT:0'] });
  const pixel = () => page.evaluate(() => {
    const c = document.getElementById('board') as HTMLCanvasElement;
    const p = (window as any).__snapnine.dropPoint(0, 0, 0); // centre of cell (0, 0)
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    const d = c.getContext('2d')!.getImageData(Math.round((p.x - r.left) * k), Math.round((p.y - r.top) * k), 1, 1).data;
    return [d[0]!, d[1]!, d[2]!] as [number, number, number];
  });
  await page.waitForTimeout(200);
  const calm = await pixel();
  expect(calm[2]).toBeGreaterThan(calm[0]); // periwinkle: more blue than red

  await page.locator('#menu-btn').click();
  const box = page.locator('#colours-box');
  await expect(box).not.toBeChecked();
  await box.check();
  expect((await state(page)).keepColours).toBe(true);
  await page.locator('#menu-close').click();
  await page.waitForTimeout(200);
  const red = await pixel();
  expect(red[0]).toBeGreaterThan(red[2] + 60); // coral red

  await page.reload();
  expect((await state(page)).keepColours).toBe(true);
  await page.locator('#menu-btn').click();
  await expect(page.locator('#colours-box')).toBeChecked();
});
