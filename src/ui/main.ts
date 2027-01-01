// Wires the game to the canvas: layout, dragging, placing, HUD, effects, sound,
// the menu (modes and themes) and the game-over card.

import { idx, SIZE } from '../game/board';
import { checkOver, newGame, placeFromTray, playable, previewClears, type Game, type MoveResult } from '../game/game';
import { pieceById } from '../game/pieces';
import { dayKey, dayLabel, daySeed } from '../game/daily';
import { clearSpriteCache, PALETTE } from '../render/blocks';
import { THEMES, useTheme } from '../render/themes';
import { animating, burstDone, draw, OVER_FADE_MS, OVER_ROW_MS, restingSpot, type Scene } from '../render/draw';
import { makeFragments } from '../render/fragments';
import { computeLayout, inside } from '../render/layout';
import {
  installUnlock, setSoundEnabled, sfxClear, sfxMiss, sfxOver, sfxPickup, sfxPlace, sfxSparkle, soundEnabled, unlock,
} from '../audio/sound';
import { loadSettings, saveSettings } from '../state/settings';
import { loadBest, storeBest, type Mode } from '../state/bests';
import { clearSave, loadGame, modeOf, saveGame, type SaveMeta } from '../state/save';
import { bannerLines, CountUp, popPoints, showBanner } from './effects';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const stage = $('stage');

/** How far above the finger a lifted piece floats, in board cells (spec §4.1). */
const TOUCH_LIFT = 1.5;
const GROW_MS = 120;

const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** Test builds can pretend it is another day. */
let testToday: string | null = null;
const today = () => testToday ?? dayKey();

/** A new game for a mode. The daily challenge's pieces come from the date (spec §3.5). */
function freshGame(m: Mode): Game {
  if (m === 'daily') {
    const day = today();
    return newGame(daySeed(day), 'normal', day);
  }
  return newGame(randomSeed(), m);
}

/** Resume a mode's game in progress (spec §7), or start a new one. */
function loadFor(m: Mode): { game: Game; meta: SaveMeta | null; notice: string | null } {
  const r = loadGame(m);
  if (r.kind === 'ok' && (m !== 'daily' || r.game.day === today())) return { game: r.game, meta: r.meta, notice: null };
  if (r.kind === 'broken') clearSave(m);
  const notice = r.kind === 'broken'
    ? "Your last game couldn't be loaded, so here's a new one."
    : r.kind === 'ok' ? `Yesterday's challenge is over. Here's today's, ${dayLabel(today())}.` : null;
  return { game: freshGame(m), meta: null, notice };
}

const settings = loadSettings();
setSoundEnabled(settings.sound);
installUnlock();

const start = loadFor(settings.mode);
let game: Game = start.game;
/** The best score for this game's mode (and day), saved the moment it is beaten so it can't be lost. */
let best = 0;
/** The best score when this game began: "New best!" means beating this. */
let bestBefore = 0;
/** "New best!" is announced once per game, when the old best is first beaten. */
let bestAnnounced = false;
/** Timers for the game-over sequence, cancelled if another game takes over. */
let overTimers: number[] = [];

const save = () => saveGame(game, { bestBefore, announced: bestAnnounced });

const sc: Scene = {
  layout: computeLayout(1, 1),
  dpr: 1,
  game,
  playable: playable(game),
  keepColours: settings.keepColours,
  drag: null,
  flying: null,
  bursts: [],
  settle: null,
  overAt: null,
  now: performance.now(),
};

// ---------- drawing ----------

let raf = 0;
function request(): void {
  if (!raf) raf = requestAnimationFrame(frame);
}

function frame(): void {
  raf = 0;
  sc.now = performance.now();
  if (sc.drag) updateDrag();
  if (sc.flying && sc.now - sc.flying.start >= 160) sc.flying = null;
  sc.bursts = sc.bursts.filter((b) => !burstDone(b, sc.now));
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  draw(ctx, sc);
  if (animating(sc)) request();
}

let hudRaf = 0;

function resize(): void {
  const w = stage.clientWidth, h = stage.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  if (dpr !== sc.dpr) clearSpriteCache();
  sc.dpr = dpr;
  sc.layout = computeLayout(w, h);
  // Line the header up with the board and tray, on the next frame: changing it
  // inside the observer's callback can change the layout again, which WebKit
  // reports as a "ResizeObserver loop" error.
  const hudWidth = `${Math.round(sc.layout.content.w)}px`;
  cancelAnimationFrame(hudRaf);
  hudRaf = requestAnimationFrame(() => { $('hud').style.width = hudWidth; });
  request();
}
new ResizeObserver(resize).observe(stage);

/** Remembers the portrait top safe-area inset in case iOS drops it to 0 after rotating back from landscape. */
let portraitSafeTop = 0;
let rotateTimers: number[] = [];

function readSafeTop(): number {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
  document.body.appendChild(el);
  const h = Math.round(el.getBoundingClientRect().height);
  el.remove();
  return h;
}

function resetScroll(): void {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function syncViewport(flush = false): void {
  resetScroll();
  const portrait = window.innerHeight >= window.innerWidth;
  const safeTop = readSafeTop();
  if (portrait && safeTop > 0) {
    portraitSafeTop = safeTop;
    document.documentElement.style.setProperty('--safe-top-min', '0px');
  } else if (portrait && safeTop === 0 && portraitSafeTop > 0) {
    document.documentElement.style.setProperty('--safe-top-min', `${portraitSafeTop}px`);
  } else if (!portrait) {
    document.documentElement.style.setProperty('--safe-top-min', '0px');
  }
  if (flush) {
    // Force WebKit to discard stale pre-rotation layout and hit-test caches without visual flicker.
    document.body.style.visibility = 'hidden';
    void document.body.offsetHeight;
    document.body.style.visibility = '';
    resetScroll();
  }
  resize();
}

function scheduleOrientationSync(): void {
  for (const t of rotateTimers) clearTimeout(t);
  rotateTimers = [];
  // Drop any wide landscape width immediately so #hud cannot overflow portrait mid-rotation.
  cancelAnimationFrame(hudRaf);
  $('hud').style.width = '';
  requestAnimationFrame(() => syncViewport(false));
  rotateTimers.push(
    window.setTimeout(() => syncViewport(true), 150),
    window.setTimeout(() => syncViewport(true), 350),
  );
}

window.addEventListener('orientationchange', scheduleOrientationSync);
screen.orientation?.addEventListener?.('change', scheduleOrientationSync);
window.visualViewport?.addEventListener('resize', () => syncViewport(false));
window.visualViewport?.addEventListener('scroll', () => {
  if (window.visualViewport && (window.visualViewport.offsetTop !== 0 || window.visualViewport.offsetLeft !== 0)) {
    resetScroll();
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) scheduleOrientationSync();
});

// ---------- HUD ----------

const scoreCounter = new CountUp($('score'), (shown) => {
  // The chip shows the best so far, keeping pace with the score as it counts up.
  $('best').textContent = String(Math.max(bestBefore, shown));
});

function modeLabel(): string {
  const m = modeOf(game);
  return m === 'daily' ? `Daily · ${dayLabel(game.day!)}` : m === 'easy' ? 'Easy' : 'Score';
}

function hud(animate = false): void {
  $('mode-label').textContent = modeLabel();
  scoreCounter.set(game.score, animate);
  $('best-chip').classList.toggle('beaten', bestBefore > 0 && game.score > bestBefore);
}

// ---------- menu and cards ----------

const cards = ['menu', 'confirm', 'howto', 'about'] as const;
type CardId = (typeof cards)[number];
let returnFocus: HTMLElement | null = null;

function openCard(id: CardId): void {
  resetScroll();
  for (const c of cards) $(c).hidden = c !== id;
  returnFocus ??= document.activeElement as HTMLElement | null;
  ($(id).querySelector('.primary') as HTMLElement | null)?.focus();
}

function closeCards(): void {
  for (const c of cards) $(c).hidden = true;
  returnFocus?.focus?.();
  returnFocus = null;
}

const inProgress = () => !game.over && (game.score > 0 || game.board.some((v) => v !== 0));

function startNewGame(): void {
  closeCards();
  install(freshGame(modeOf(game)), null);
}

const MODE_NOTES: Record<Mode, (best: number) => string> = {
  normal: (b) => `Any shape can come up, at random.${b ? ` Best ${b}.` : ''}`,
  easy: (b) => `Big shapes come up less, and every set of three can be placed.${b ? ` Best ${b}.` : ''}`,
  daily: (b) => `The same pieces for everyone today, ${dayLabel(today())}.${b ? ` Today's best ${b}.` : ''}`,
};

/** Bring the menu up to date: which mode and theme are chosen, and what New game does. */
function refreshMenu(): void {
  const m = modeOf(game);
  for (const b of document.querySelectorAll<HTMLButtonElement>('.segmented button')) {
    b.setAttribute('aria-checked', String(b.dataset.mode === m));
  }
  $('mode-note').textContent = MODE_NOTES[m](best);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#themes button')) {
    b.setAttribute('aria-checked', String(b.dataset.theme === settings.theme));
  }
  $('newgame-btn').textContent = m === 'daily' ? 'Restart' : 'New game';
  ($('sound-box') as HTMLInputElement).checked = soundEnabled();
  ($('colours-box') as HTMLInputElement).checked = settings.keepColours;
}

/** Switch to another mode, resuming its game if one is waiting. */
function switchMode(m: Mode): void {
  if (m === modeOf(game)) return;
  const r = loadFor(m);
  settings.mode = m;
  saveSettings(settings);
  install(r.game, r.meta);
  refreshMenu();
  if (r.notice) toast(r.notice);
}

for (const b of document.querySelectorAll<HTMLButtonElement>('.segmented button')) {
  b.addEventListener('click', () => switchMode(b.dataset.mode as Mode));
}

function applyTheme(id: string): void {
  const t = useTheme(id);
  document.documentElement.dataset.theme = t.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.page);
  clearSpriteCache();
}

$('themes').replaceChildren(...THEMES.map((t) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.dataset.theme = t.id;
  const sw = document.createElement('span');
  sw.className = 'swatch';
  sw.style.background = t.page;
  for (const c of [t.canvas.board, PALETTE[5]!]) {
    const i = document.createElement('i');
    i.style.background = c;
    sw.append(i);
  }
  b.append(sw, t.name);
  b.addEventListener('click', () => {
    settings.theme = t.id;
    saveSettings(settings);
    applyTheme(t.id);
    refreshMenu();
    request();
  });
  return b;
}));

$('menu-btn').addEventListener('click', () => {
  refreshMenu();
  openCard('menu');
});
$('menu-close').addEventListener('click', closeCards);
$('howto-btn').addEventListener('click', () => openCard('howto'));
$('howto-close').addEventListener('click', () => openCard('menu'));
$('about-btn').addEventListener('click', () => openCard('about'));
$('about-close').addEventListener('click', () => openCard('menu'));
$('version').textContent = `Version ${__BUILD__.commit} · built ${dayLabel(__BUILD__.date, true)}`;
$('newgame-btn').addEventListener('click', () => {
  if (!inProgress()) return startNewGame();
  const daily = modeOf(game) === 'daily';
  $('confirm-title').textContent = daily ? "Restart today's challenge?" : 'Start a new game?';
  $('confirm-text').textContent = daily
    ? "You'll get the same pieces again from the start. Today's best is kept."
    : 'This game will be lost. Your best score is kept.';
  $('confirm-go').textContent = daily ? 'Restart' : 'New game';
  openCard('confirm');
});
$('confirm-keep').addEventListener('click', () => openCard('menu'));
$('confirm-go').addEventListener('click', startNewGame);
$('colours-box').addEventListener('change', (e) => {
  settings.keepColours = (e.target as HTMLInputElement).checked;
  sc.keepColours = settings.keepColours;
  saveSettings(settings);
  request();
});
$('sound-box').addEventListener('change', (e) => {
  unlock();
  settings.sound = (e.target as HTMLInputElement).checked;
  setSoundEnabled(settings.sound);
  saveSettings(settings);
});
// A tap on the dimmed background closes a card, as does Escape.
for (const c of cards) {
  $(c).addEventListener('click', (e) => { if (e.target === $(c)) closeCards(); });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cards.some((c) => !$(c).hidden)) closeCards();
});

let toastTimer = 0;
function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 4000);
}

/** Make `g` the game on screen. `meta` carries on a resumed game's "New best!" state. */
function install(g: Game, meta: SaveMeta | null): void {
  for (const t of overTimers) clearTimeout(t);
  overTimers = [];
  game = g;
  sc.game = g;
  sc.playable = playable(g);
  sc.drag = null;
  sc.flying = null;
  sc.bursts = [];
  sc.settle = null;
  sc.overAt = null;
  best = loadBest(modeOf(g), g.day);
  bestBefore = meta ? Math.min(meta.bestBefore, best) : best;
  bestAnnounced = meta?.announced ?? false;
  $('over').hidden = true;
  showBanner(stage, 0, 0, []);
  hud();
  save();
  request();
}

function showOver(): void {
  resetScroll();
  const newBest = game.score > bestBefore;
  const m = modeOf(game);
  $('over-mode').hidden = m === 'normal';
  $('over-mode').textContent = m === 'daily' ? `Daily challenge · ${dayLabel(game.day!)}` : 'Easy';
  $('over-best-label').textContent = m === 'daily' ? "Today's best" : 'Best';
  $('again-btn').textContent = m === 'daily' ? 'Try again' : 'Play again';
  $('share-btn').hidden = m !== 'daily';
  $('over-score').textContent = String(game.score);
  $('over-best').textContent = String(best);
  $('over-lines').textContent = String(game.lines);
  $('over-boxes').textContent = String(game.boxes);
  $('over-streak').textContent = String(game.bestStreak);
  $('new-best').hidden = !newBest || game.score === 0;
  $('over').hidden = false;
  if (newBest && game.score > 0) sfxSparkle();
}

$('again-btn').addEventListener('click', () => install(freshGame(modeOf(game)), null));

async function shareDaily(): Promise<void> {
  const text = `SnapNine daily challenge, ${dayLabel(game.day!, true)}: my best is ${best}.`;
  const url = `${location.origin}/`;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'SnapNine', text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast('Copied, ready to paste.');
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') toast("This browser couldn't share it.");
  }
}
$('share-btn').addEventListener('click', () => void shareDaily());

// ---------- dragging ----------

interface Grip { pointerId: number; touch: boolean; x: number; y: number; start: number }
let grip: Grip | null = null;

function point(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Moves the lifted piece to follow the pointer and works out where it would land. */
function updateDrag(): void {
  const d = sc.drag;
  if (!d || !grip) return;
  const L = sc.layout;
  const t = easeOut(Math.min(1, (sc.now - grip.start) / GROW_MS));
  d.cell = L.trayCell + (L.cell - L.trayCell) * t;
  const p = d.piece;

  // Where the full-size piece sits: centred on the pointer, or floating above the finger.
  const fullTop = grip.touch ? grip.y - TOUCH_LIFT * L.cell - p.rows * L.cell : grip.y - (p.rows * L.cell) / 2;
  const fullLeft = grip.x - (p.cols * L.cell) / 2;
  const lift = grip.touch ? TOUCH_LIFT * L.cell * t : 0;
  d.left = grip.x - (p.cols * d.cell) / 2;
  d.top = grip.touch ? grip.y - lift - p.rows * d.cell : grip.y - (p.rows * d.cell) / 2;

  const row = Math.round((fullTop - L.boardY) / L.cell);
  const col = Math.round((fullLeft - L.boardX) / L.cell);
  const clears = previewClears(game, p, row, col);
  d.target = clears ? { row, col } : null;
  d.clears = clears;
}

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (grip || game.over) return;
  const p = point(e);
  const slot = sc.layout.slots.findIndex((r) => inside(r, p.x, p.y));
  const piece = slot >= 0 ? game.tray[slot] : null;
  if (!piece) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer (tests) */ }
  grip = { pointerId: e.pointerId, touch: e.pointerType !== 'mouse', x: p.x, y: p.y, start: performance.now() };
  if (sc.flying?.slot === slot) sc.flying = null;
  const rest = restingSpot(sc.layout.slots[slot]!, piece, sc.layout.trayCell);
  sc.drag = { slot, piece, left: rest.left, top: rest.top, cell: sc.layout.trayCell, target: null, clears: null };
  canvas.style.cursor = 'grabbing';
  sfxPickup();
  request();
});

canvas.addEventListener('pointermove', (e) => {
  if (!grip) {
    // Show a grab hand over pieces that can be picked up (mouse only).
    if (e.pointerType === 'mouse') {
      const p = point(e);
      const slot = sc.layout.slots.findIndex((r) => inside(r, p.x, p.y));
      canvas.style.cursor = slot >= 0 && game.tray[slot] && !game.over ? 'grab' : '';
    }
    return;
  }
  if (e.pointerId !== grip.pointerId) return;
  const p = point(e);
  grip.x = p.x;
  grip.y = p.y;
  request();
});

function endDrag(e: PointerEvent, cancelled: boolean): void {
  if (!grip || e.pointerId !== grip.pointerId || !sc.drag) return;
  const p = point(e);
  grip.x = p.x;
  grip.y = p.y;
  sc.now = performance.now();
  updateDrag();
  const d = sc.drag;
  grip = null;
  sc.drag = null;
  canvas.style.cursor = '';
  unlock();
  const before = game.score;
  const result = !cancelled && d.target ? placeFromTray(game, d.slot, d.target.row, d.target.col) : null;
  if (result) {
    placed(result, before);
  } else {
    if (!cancelled) sfxMiss();
    sc.flying = { slot: d.slot, piece: d.piece, fromLeft: d.left, fromTop: d.top, fromCell: d.cell, start: sc.now };
  }
  request();
}
canvas.addEventListener('pointerup', (e) => endDrag(e, false));
canvas.addEventListener('pointercancel', (e) => endDrag(e, true));

function placed(m: MoveResult, before: number): void {
  const now = performance.now();
  const L = sc.layout;
  const cleared = new Set(m.clears.cells);
  const pr = m.row + m.piece.rows / 2 - 0.5, pc = m.col + m.piece.cols / 2 - 0.5;
  const nClears = m.clears.rows.length + m.clears.cols.length + m.clears.boxes.length;
  sfxPlace();
  if (m.clears.cells.length) {
    const cells = m.clears.cells.map((i) => ({
      i,
      r: Math.floor(i / SIZE),
      c: i % SIZE,
      // Ripple outwards from the piece just placed.
      delay: Math.hypot(Math.floor(i / SIZE) - pr, (i % SIZE) - pc) * 22,
    }));
    sc.bursts.push({
      start: now,
      color: PALETTE[m.piece.color]!,
      cells,
      // Fewer fragments per block on big clears, so the screen doesn't fill up.
      fragments: makeFragments(cells, cells.length > 20 ? 2 : 3),
    });
    sfxClear(nClears);

    // "+N" rises from the middle of what was cleared.
    const cx = L.boardX + (cells.reduce((a, k) => a + k.c, 0) / cells.length + 0.5) * L.cell;
    const cy = L.boardY + (cells.reduce((a, k) => a + k.r, 0) / cells.length + 0.5) * L.cell;
    popPoints(stage, cx, cy, m.points.total, m.points.total >= 50);
  }

  const crossedBest = !bestAnnounced && bestBefore > 0 && before <= bestBefore && game.score > bestBefore;
  if (crossedBest) bestAnnounced = true;
  if (game.score > best) {
    best = game.score;
    storeBest(modeOf(game), game.day, best);
  }
  save();
  const lines = bannerLines(m, crossedBest);
  if (lines.length) {
    showBanner(stage, L.frame.x + L.frame.w / 2, L.frame.y + L.frame.h * 0.42, lines);
    if (m.points.streak || m.points.boardClear || crossedBest) sfxSparkle();
  }
  sc.settle = {
    start: now,
    color: PALETTE[m.piece.color]!,
    cells: m.piece.cells.map(([r, c]) => idx(m.row + r, m.col + c)).filter((i) => !cleared.has(i)),
  };
  sc.playable = playable(game);
  hud(true);
  if (m.over) {
    // Let the clear finish, grey the board out in a wave from the top, then show the card.
    const wait = m.clears.cells.length ? 450 : 250;
    sc.overAt = now + wait;
    overTimers.push(window.setTimeout(sfxOver, wait), window.setTimeout(showOver, wait + 9 * OVER_ROW_MS + OVER_FADE_MS + 250));
  }
}

// ---------- start ----------

applyTheme(settings.theme);
// Saves a fresh game straight away, so a reload can't re-roll its first deal (spec §3.3).
install(game, start.meta);
syncViewport(false);
if (start.notice) toast(start.notice);

// Test hook: development and test builds only (spec §9).
if (import.meta.env.MODE !== 'production') {
  const pagePoint = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    return { x: r.left + x, y: r.top + y };
  };
  (window as unknown as Record<string, unknown>).__snapnine = {
    state: () => ({
      board: Array.from({ length: SIZE }, (_, r) =>
        game.board.slice(r * SIZE, r * SIZE + SIZE).map((v) => (v ? '#' : '.')).join('')),
      tray: game.tray.map((p) => p?.id ?? null),
      score: game.score,
      streak: game.streak,
      over: game.over,
      overShown: !$('over').hidden,
      best,
      dragging: sc.drag !== null,
      sound: soundEnabled(),
      banner: stage.querySelector('.banner')?.textContent ?? null,
      mode: modeOf(game),
      day: game.day,
      theme: document.documentElement.dataset.theme ?? null,
      modeLabel: $('mode-label').textContent,
      keepColours: sc.keepColours,
    }),
    seed: (n: number) => install(newGame(n, game.difficulty, game.day), null),
    setToday: (key: string | null) => { testToday = key; },
    mode: (m: Mode) => switchMode(m),
    /** Board rows: '#' or 1–9 and a–c for a block of that colour (a = 10), anything else empty. */
    set: (o: { board?: string[]; tray?: (string | null)[]; score?: number; streak?: number }) => {
      if (o.board) game.board = o.board.flatMap((line) => [...line].map((ch) => (ch === '#' ? 1 : /[1-9]/.test(ch) ? Number(ch) : /[a-c]/.test(ch) ? ch.charCodeAt(0) - 87 : 0)));
      if (o.tray) game.tray = o.tray.map((id) => (id ? pieceById(id) ?? null : null));
      if (o.score !== undefined) game.score = o.score;
      if (o.streak !== undefined) game.streak = o.streak;
      checkOver(game);
      install(game, null);
    },
    slotCenter: (slot: number) => {
      const r = sc.layout.slots[slot]!;
      return pagePoint(r.x + r.w / 2, r.y + r.h / 2);
    },
    /** Where a mouse must let go to drop the piece in `slot` with its top-left at (row, col). */
    dropPoint: (slot: number, row: number, col: number) => {
      const p = game.tray[slot]!;
      const L = sc.layout;
      return pagePoint(L.boardX + (col + p.cols / 2) * L.cell, L.boardY + (row + p.rows / 2) * L.cell);
    },
    /** Same, for a finger: the piece floats above the touch point. */
    touchPoint: (slot: number, row: number, col: number) => {
      const p = game.tray[slot]!;
      const L = sc.layout;
      return pagePoint(L.boardX + (col + p.cols / 2) * L.cell, L.boardY + (row + p.rows + TOUCH_LIFT) * L.cell);
    },
  };
}
