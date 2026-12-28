import { expect, test, type Page } from '@playwright/test';
import { hook, mouseDrag, state, type Pt } from './helpers';

const E = '.........';
const SAVE = 'snapnine.game.v1';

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

test('a game in progress resumes after a reload, exactly as it was', async ({ page }) => {
  await hook(page, 'set', { board: ['########.', E, E, E, E, E, E, E, '#........'], tray: ['line1:0', 'square:0', 'bigT:0'] });
  await drop(page, 0, 0, 8);
  const before = await state(page);
  await page.reload();
  const after = await state(page);
  expect(after.board).toEqual(before.board);
  expect(after.tray).toEqual(before.tray);
  expect(after.score).toBe(before.score);
  expect(after.streak).toBe(1);
  await expect(page.locator('#score')).toHaveText(String(before.score));
});

test('a reload cannot re-roll a new game\'s first deal', async ({ page }) => {
  const first = (await state(page)).tray;
  await page.reload();
  expect((await state(page)).tray).toEqual(first);
});

test('a save that won\'t load starts a new game with a notice, and keeps the best', async ({ page }) => {
  await page.evaluate((k) => {
    localStorage.setItem(k, '{"v":1,"board":"broken"}');
    localStorage.setItem('snapnine.best.v1', '480');
  }, SAVE);
  await page.reload();
  await expect(page.locator('#toast')).toContainText("couldn't be loaded");
  const s = await state(page);
  expect(s.score).toBe(0);
  expect(s.tray.filter(Boolean)).toHaveLength(3);
  await expect(page.locator('#best')).toHaveText('480');
  // The broken save has been replaced by the new game.
  await page.reload();
  await expect(page.locator('#toast')).toBeHidden();
});

test('a finished game clears the save, so the next visit starts afresh', async ({ page }) => {
  const board = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
    '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];
  await hook(page, 'set', { board, tray: ['line1:0', 'square:0', null], score: 50 });
  await drop(page, 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await page.reload();
  await expect(page.locator('#over')).toBeHidden();
  const s = await state(page);
  expect(s.score).toBe(0);
  expect(s.board).toEqual(Array(9).fill(E));
  expect(s.best).toBe(51);
});

test('a new best is kept even if the game is abandoned', async ({ page }) => {
  await hook(page, 'set', { board: ['########.', E, E, E, E, E, E, E, '#........'], tray: ['line1:0', 'square:0', null] });
  await drop(page, 0, 0, 8);
  await page.locator('#menu-btn').click();
  await page.locator('#newgame-btn').click();
  await page.locator('#confirm-go').click();
  await expect(page.locator('#best')).toHaveText('19');
  await page.reload();
  await expect(page.locator('#best')).toHaveText('19');
});

test('the menu: sound switch, How to play, and New game asks first', async ({ page }) => {
  await page.locator('#menu-btn').click();
  await expect(page.locator('#menu')).toBeVisible();
  const sound = page.locator('#sound-box');
  await expect(sound).toBeChecked();
  await sound.uncheck();
  expect((await state(page)).sound).toBe(false);

  await page.locator('#howto-btn').click();
  await expect(page.locator('#howto')).toContainText('3 × 3 box');
  await page.locator('#howto-close').click();
  await expect(page.locator('#menu')).toBeVisible();

  // Nothing played yet: a new game starts without asking.
  await page.locator('#newgame-btn').click();
  await expect(page.locator('#confirm')).toBeHidden();
  await expect(page.locator('#menu')).toBeHidden();

  // With a game in progress it asks, and Keep playing keeps it.
  await hook(page, 'set', { board: Array(9).fill(E), tray: ['square:0', 'line1:0', null] });
  await drop(page, 0, 0, 0);
  await page.locator('#menu-btn').click();
  await page.locator('#newgame-btn').click();
  await expect(page.locator('#confirm')).toBeVisible();
  await page.locator('#confirm-keep').click();
  expect((await state(page)).score).toBe(4);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();

  await page.reload();
  expect((await state(page)).sound).toBe(false);
});

test('the home-screen app manifest and icons are served', async ({ page, request }) => {
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest.name).toBe('SnapNine');
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await request.get(touch!)).ok()).toBe(true);
});

test('About, from the menu, links to the source code and shows the version', async ({ page }) => {
  await page.locator('#menu-btn').click();
  await page.locator('#about-btn').click();
  await expect(page.locator('#about')).toBeVisible();
  const link = page.locator('#repo-link');
  await expect(link).toHaveAttribute('href', 'https://github.com/smagreen/game-snapnine');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(page.locator('#version')).toHaveText(/^Version [0-9a-f]{7,}|dev · built \d+ \w{3} \d{4}$/);
  await page.locator('#about-close').click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
});
