// Wires the game to the canvas: layout, dragging, placing, HUD and the game-over card.

import { idx, SIZE } from '../game/board';
import { checkOver, newGame, placeFromTray, playable, previewClears, type Game, type MoveResult } from '../game/game';
import { pieceById } from '../game/pieces';
import { clearSpriteCache, PALETTE } from '../render/blocks';
import { animating, draw, restingSpot, type Scene } from '../render/draw';
import { computeLayout, inside } from '../render/layout';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const stage = $('stage');

const BEST_KEY = 'snapnine.best.v1';
/** How far above the finger a lifted piece floats, in board cells (spec §4.1). */
const TOUCH_LIFT = 1.5;
const GROW_MS = 120;

const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

function loadBest(): number {
  const n = Number(localStorage.getItem(BEST_KEY));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

let best = loadBest();
let game: Game = newGame(randomSeed());

const sc: Scene = {
  layout: computeLayout(1, 1),
  dpr: 1,
  game,
  playable: playable(game),
  drag: null,
  flying: null,
  bursts: [],
  settle: null,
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
  sc.bursts = sc.bursts.filter((b) => b.cells.some((k) => sc.now - b.start - k.delay < 340));
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  draw(ctx, sc);
  if (animating(sc)) request();
}

function resize(): void {
  const w = stage.clientWidth, h = stage.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  if (dpr !== sc.dpr) clearSpriteCache();
  sc.dpr = dpr;
  sc.layout = computeLayout(w, h);
  request();
}
new ResizeObserver(resize).observe(stage);

// ---------- HUD ----------

function hud(): void {
  $('score').textContent = String(game.score);
  $('best').textContent = String(Math.max(best, game.score));
}

function setGame(g: Game): void {
  game = g;
  sc.game = g;
  sc.playable = playable(g);
  sc.drag = null;
  sc.flying = null;
  sc.bursts = [];
  sc.settle = null;
  $('over').hidden = true;
  hud();
  request();
}

function showOver(): void {
  const newBest = game.score > best;
  if (newBest) {
    best = game.score;
    localStorage.setItem(BEST_KEY, String(best));
  }
  $('over-score').textContent = String(game.score);
  $('over-best').textContent = String(best);
  $('over-lines').textContent = String(game.lines);
  $('over-boxes').textContent = String(game.boxes);
  $('over-streak').textContent = String(game.bestStreak);
  $('new-best').hidden = !newBest || game.score === 0;
  $('over').hidden = false;
}

$('again-btn').addEventListener('click', () => setGame(newGame(randomSeed())));
$('new-btn').addEventListener('click', () => {
  if (game.score > 0 && !game.over && !confirm('Start a new game? This one will be lost.')) return;
  setGame(newGame(randomSeed()));
});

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
  request();
});

canvas.addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.pointerId) return;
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
  const result = !cancelled && d.target ? placeFromTray(game, d.slot, d.target.row, d.target.col) : null;
  if (result) {
    placed(result);
  } else {
    sc.flying = { slot: d.slot, piece: d.piece, fromLeft: d.left, fromTop: d.top, fromCell: d.cell, start: sc.now };
  }
  request();
}
canvas.addEventListener('pointerup', (e) => endDrag(e, false));
canvas.addEventListener('pointercancel', (e) => endDrag(e, true));

function placed(m: MoveResult): void {
  const now = performance.now();
  const cleared = new Set(m.clears.cells);
  const pr = m.row + m.piece.rows / 2 - 0.5, pc = m.col + m.piece.cols / 2 - 0.5;
  if (m.clears.cells.length) {
    sc.bursts.push({
      start: now,
      color: PALETTE[m.piece.color]!,
      cells: m.clears.cells.map((i) => ({
        i,
        // Ripple outwards from the piece just placed.
        delay: Math.hypot(Math.floor(i / SIZE) - pr, (i % SIZE) - pc) * 22,
      })),
    });
  }
  sc.settle = {
    start: now,
    color: PALETTE[m.piece.color]!,
    cells: m.piece.cells.map(([r, c]) => idx(m.row + r, m.col + c)).filter((i) => !cleared.has(i)),
  };
  sc.playable = playable(game);
  hud();
  if (m.over) setTimeout(showOver, 650);
}

// ---------- start ----------

hud();
resize();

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
    }),
    seed: (n: number) => setGame(newGame(n)),
    set: (o: { board?: string[]; tray?: (string | null)[]; score?: number; streak?: number }) => {
      if (o.board) game.board = o.board.flatMap((line) => [...line].map((ch) => (ch === '#' ? 1 : /[1-9]/.test(ch) ? Number(ch) : 0)));
      if (o.tray) game.tray = o.tray.map((id) => (id ? pieceById(id) ?? null : null));
      if (o.score !== undefined) game.score = o.score;
      if (o.streak !== undefined) game.streak = o.streak;
      checkOver(game);
      setGame(game);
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
