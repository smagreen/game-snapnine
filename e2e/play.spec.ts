import { expect, test, type Page } from '@playwright/test';
import { hook, mouseDrag, state, touchDrag, type Pt } from './helpers';

const E = '.........';
const EMPTY = Array(9).fill(E);

/** Finger on phone and tablet projects, mouse on desktop ones. */
const isTouch = (name: string) => name === 'iphone' || name === 'ipad';

async function drop(page: Page, touch: boolean, slot: number, row: number, col: number) {
  const from = await hook<Pt>(page, 'slotCenter', slot);
  const to = await hook<Pt>(page, touch ? 'touchPoint' : 'dropPoint', slot, row, col);
  await (touch ? touchDrag(page, from, to) : mouseDrag(page, from, to));
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});
test.afterEach(() => expect(errors).toEqual([]));

test('starts with three pieces and no score', async ({ page }) => {
  const s = await state(page);
  expect(s.tray.filter(Boolean)).toHaveLength(3);
  expect(s.score).toBe(0);
  await expect(page.locator('#score')).toHaveText('0');
});

test('drags a piece onto the board', async ({ page }, info) => {
  await hook(page, 'set', { board: EMPTY, tray: ['bigT:0', 'line1:0', 'line1:0'] });
  await drop(page, isTouch(info.project.name), 0, 4, 3);
  const s = await state(page);
  expect(s.board[4]).toBe('...###...');
  expect(s.board[5]).toBe('....#....');
  expect(s.board[6]).toBe('....#....');
  expect(s.tray[0]).toBeNull();
  await expect(page.locator('#score')).toHaveText('5');
});

test('completing a row and a box clears them and scores', async ({ page }, info) => {
  // The worked example from spec §5, without the streak: 3 + 30 + 20 = 53.
  await hook(page, 'set', {
    board: ['...######', '###......', '###......', E, E, E, E, E, '........#'],
    tray: ['line3:0', 'line1:0', 'line1:0'],
  });
  await drop(page, isTouch(info.project.name), 0, 0, 0);
  const s = await state(page);
  expect(s.board.slice(0, 3)).toEqual([E, E, E]);
  expect(s.score).toBe(53);
  expect(s.streak).toBe(1);
});

test('a drop where the piece does not fit goes back to the tray', async ({ page }, info) => {
  await hook(page, 'set', { board: ['##.......', ...Array(8).fill(E)], tray: ['square:0', 'line1:0', 'line1:0'] });
  await drop(page, isTouch(info.project.name), 0, 0, 0);
  const s = await state(page);
  expect(s.tray[0]).toBe('square:0');
  expect(s.score).toBe(0);
  expect(s.dragging).toBe(false);
});

test('three new pieces come after the last one is placed', async ({ page }, info) => {
  await hook(page, 'set', { board: EMPTY, tray: [null, 'line1:0', null] });
  await drop(page, isTouch(info.project.name), 1, 8, 8);
  expect((await state(page)).tray.filter(Boolean)).toHaveLength(3);
});

test('game over shows the card, and Play again starts afresh', async ({ page }, info) => {
  // One hole left, and the only other piece can't go anywhere once it's filled.
  const board = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
    '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];
  await hook(page, 'set', { board, tray: ['line1:0', 'square:0', null], score: 120 });
  await drop(page, isTouch(info.project.name), 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#over-score')).toHaveText('121');
  await expect(page.locator('#new-best')).toBeVisible();
  await expect(page.locator('#best')).toHaveText('121');
  await page.locator('#again-btn').click();
  await expect(page.locator('#over')).toBeHidden();
  const s = await state(page);
  expect(s.score).toBe(0);
  expect(s.board).toEqual(EMPTY);
  expect(s.best).toBe(121);
});

test('the best score survives a reload', async ({ page }) => {
  const board = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
    '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];
  await hook(page, 'set', { board, tray: ['line1:0', 'square:0', null], score: 40 });
  await drop(page, false, 0, 8, 8);
  await expect(page.locator('#over')).toBeVisible();
  await page.reload();
  await expect(page.locator('#best')).toHaveText('41');
});

test('a dragged piece doesn\'t scroll the page', async ({ page }, info) => {
  await hook(page, 'set', { board: EMPTY, tray: ['line1:0', 'line1:0', 'line1:0'] });
  await drop(page, isTouch(info.project.name), 0, 0, 0);
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
});

test('the diagonal, S/Z and C pieces can be dragged onto the board', async ({ page }, info) => {
  const touch = isTouch(info.project.name);
  await hook(page, 'set', { board: EMPTY, tray: ['diag2:1', 'skew:0', 'cShape:0'] });
  await drop(page, touch, 0, 0, 0);
  await drop(page, touch, 1, 3, 3);
  await drop(page, touch, 2, 6, 6);
  const s = await state(page);
  expect(s.board).toEqual([
    '.#.......', '#........', E,
    '....##...', '...##....', E,
    '......##.', '......#..', '......##.',
  ]);
  expect(s.score).toBe(2 + 4 + 5);
});
