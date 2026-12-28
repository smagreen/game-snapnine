// Draws one frame: the raised board frame, cells, blocks, ghost, tray and the lifted piece.

import { idx, SIZE, type Clears } from '../game/board';
import type { Game } from '../game/game';
import type { Piece } from '../game/pieces';
import { blockSprite, cellSprite, PALETTE, roundRect, type Sprite } from './blocks';
import { colors } from './themes';
import { fragmentAt, FRAGMENT_MS, type Fragment } from './fragments';
import type { Layout, Rect } from './layout';

export interface Drag {
  slot: number;
  piece: Piece;
  /** Top-left of the piece in CSS px, and its current cell size. */
  left: number;
  top: number;
  cell: number;
  target: { row: number; col: number } | null;
  clears: Clears | null;
}

export interface Flying {
  slot: number;
  piece: Piece;
  fromLeft: number;
  fromTop: number;
  fromCell: number;
  start: number;
}

export interface Burst {
  cells: { i: number; delay: number }[];
  /** The colour of the piece that made the clear: the line bursts in it. */
  color: string;
  fragments: Fragment[];
  start: number;
}

export interface Settle {
  cells: number[];
  /** The piece's own colour, fading into the board colour. */
  color: string;
  start: number;
}

export interface Scene {
  layout: Layout;
  dpr: number;
  game: Game;
  playable: boolean[];
  drag: Drag | null;
  flying: Flying | null;
  bursts: Burst[];
  settle: Settle | null;
  /** Placed blocks keep their piece's colour instead of settling into the board colour (an option). */
  keepColours: boolean;
  /** When the game ended: the board greys out in a wave from the top. */
  overAt: number | null;
  now: number;
}

export const BURST_MS = 340;
export const FLY_MS = 160;
export const SETTLE_MS = 180;
/** How long a placed piece takes to fade from its own colour to the board colour. */
export const FADE_MS = 450;
/** Fragments fly out when a block's pop peaks. */
const FRAGMENT_START = 0.3;
export const OVER_ROW_MS = 45;
export const OVER_FADE_MS = 260;

export function burstDone(b: Burst, now: number): boolean {
  const last = Math.max(0, ...b.cells.map((k) => k.delay));
  return now - b.start > last + BURST_MS * FRAGMENT_START + FRAGMENT_MS;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

function stamp(g: CanvasRenderingContext2D, s: Sprite, base: number, x: number, y: number, size: number): void {
  const k = size / base;
  const full = (base + 2 * s.pad) * k;
  g.drawImage(s.canvas, x - s.pad * k, y - s.pad * k, full, full);
}

/** Centred top-left of a piece resting in a tray slot. */
export function restingSpot(slot: Rect, piece: Piece, cell: number): { left: number; top: number } {
  return {
    left: slot.x + (slot.w - piece.cols * cell) / 2,
    top: slot.y + (slot.h - piece.rows * cell) / 2,
  };
}

function drawPiece(g: CanvasRenderingContext2D, sc: Scene, piece: Piece, left: number, top: number,
  cell: number, color: string): void {
  const base = sc.layout.cell;
  const sprite = blockSprite(color, base, sc.dpr);
  for (const [r, c] of piece.cells) stamp(g, sprite, base, left + c * cell, top + r * cell, cell);
}

/** A soft, wide shadow under a lifted piece, so it looks raised above the board. */
function liftShadow(g: CanvasRenderingContext2D, piece: Piece, left: number, top: number, cell: number): void {
  const far = 10000;
  g.save();
  g.shadowColor = colors().liftShadow;
  g.shadowBlur = cell * 0.55;
  g.shadowOffsetX = far + cell * 0.12;
  g.shadowOffsetY = cell * 0.4;
  g.fillStyle = '#000';
  for (const [r, c] of piece.cells) {
    roundRect(g, left + c * cell - far + cell * 0.08, top + r * cell + cell * 0.08, cell * 0.84, cell * 0.84, cell * 0.2);
    g.fill();
  }
  g.restore();
}

function drawFrame(g: CanvasRenderingContext2D, L: Layout): void {
  const f = L.frame;
  const r = L.cell * 0.45;
  const t = colors();
  g.save();
  g.shadowColor = t.frameShadow;
  g.shadowBlur = L.cell * 0.7;
  g.shadowOffsetY = L.cell * 0.18;
  const face = g.createLinearGradient(0, f.y, 0, f.y + f.h);
  face.addColorStop(0, t.frameTop);
  face.addColorStop(1, t.frameBottom);
  g.fillStyle = face;
  roundRect(g, f.x, f.y, f.w, f.h, r);
  g.fill();
  g.restore();

  // Sunken well the cells sit in.
  const inset = L.cell * 0.12;
  const wx = L.boardX - inset, wy = L.boardY - inset, ws = 9 * L.cell + 2 * inset;
  const well = g.createLinearGradient(0, wy, 0, wy + ws);
  well.addColorStop(0, t.wellTop);
  well.addColorStop(1, t.wellBottom);
  g.fillStyle = well;
  roundRect(g, wx, wy, ws, ws, r * 0.6);
  g.fill();
  g.strokeStyle = t.wellEdge;
  g.lineWidth = 1.5;
  g.stroke();
}

export function draw(g: CanvasRenderingContext2D, sc: Scene): void {
  const L = sc.layout;
  const cell = L.cell;
  g.clearRect(0, 0, L.width, L.height);
  drawFrame(g, L);

  const settling = new Set(sc.settle?.cells ?? []);
  const settleT = sc.settle ? Math.min(1, (sc.now - sc.settle.start) / SETTLE_MS) : 1;
  // Drop with a small bounce: starts a touch big and high, overshoots, settles.
  const settleScale = 1 + 0.12 * (1 - settleT) * Math.cos(settleT * Math.PI * 1.5);

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const x = L.boardX + c * cell, y = L.boardY + r * cell;
      const alt = (Math.floor(r / 3) + Math.floor(c / 3)) % 2 === 1;
      g.drawImage(cellSprite(alt, cell, sc.dpr).canvas, x, y, cell, cell);
    }
  }
  const boardSprite = blockSprite(colors().board, cell, sc.dpr);
  const fadeT = sc.settle ? Math.min(1, (sc.now - sc.settle.start) / FADE_MS) : 1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!sc.game.board[idx(r, c)]) continue;
      let x = L.boardX + c * cell, y = L.boardY + r * cell, s = cell;
      const fresh = settling.has(idx(r, c));
      if (fresh && settleT < 1) {
        s = cell * settleScale;
        x -= (s - cell) / 2;
        y -= (s - cell) / 2;
      }
      const v = sc.game.board[idx(r, c)]!;
      stamp(g, sc.keepColours ? blockSprite(PALETTE[v - 1] ?? colors().board, cell, sc.dpr) : boardSprite, cell, x, y, s);
      if (sc.overAt !== null) {
        const t = Math.min(1, Math.max(0, (sc.now - sc.overAt - r * OVER_ROW_MS) / OVER_FADE_MS));
        if (t > 0) {
          g.save();
          g.globalAlpha = t;
          stamp(g, blockSprite(colors().grey, cell, sc.dpr), cell, x, y, s);
          g.restore();
        }
      }
      if (fresh && fadeT < 1 && !sc.keepColours) {
        g.save();
        g.globalAlpha = 1 - fadeT * fadeT;
        stamp(g, blockSprite(sc.settle!.color, cell, sc.dpr), cell, x, y, s);
        g.restore();
      }
    }
  }

  // Ghost and clear highlights for the piece being dragged.
  const d = sc.drag;
  if (d?.target) {
    const color = PALETTE[d.piece.color]!;
    g.save();
    for (const [r, c] of d.piece.cells) {
      const x = L.boardX + (d.target.col + c) * cell, y = L.boardY + (d.target.row + r) * cell;
      const i = cell * 0.08;
      roundRect(g, x + i, y + i, cell - 2 * i, cell - 2 * i, cell * 0.18);
      g.globalAlpha = 0.32;
      g.fillStyle = color;
      g.fill();
      g.globalAlpha = 0.85;
      g.lineWidth = Math.max(1.5, cell * 0.05);
      g.strokeStyle = color;
      g.stroke();
    }
    g.restore();
    if (d.clears && d.clears.cells.length) {
      const pulse = 0.38 + 0.14 * Math.sin(sc.now / 110);
      const sprite = blockSprite(color, cell, sc.dpr);
      for (const i of d.clears.cells) {
        const r = Math.floor(i / SIZE), c = i % SIZE;
        const x = L.boardX + c * cell, y = L.boardY + r * cell;
        // Show the line in the colour of the piece that will complete it.
        stamp(g, sprite, cell, x, y, cell);
        g.save();
        g.globalAlpha = pulse;
        g.fillStyle = '#fff';
        roundRect(g, x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.18);
        g.fill();
        g.restore();
      }
    }
  }

  // Blocks bursting after a clear: light up, pop up, then shrink away.
  for (const b of sc.bursts) {
    for (const k of b.cells) {
      const t = (sc.now - b.start - k.delay) / BURST_MS;
      if (t >= 1) continue;
      const r = Math.floor(k.i / SIZE), c = k.i % SIZE;
      const x = L.boardX + c * cell, y = L.boardY + r * cell;
      const tt = Math.max(0, t);
      const s = cell * (tt < 0.3 ? 1 + 0.18 * (tt / 0.3) : 1.18 * (1 - easeOut((tt - 0.3) / 0.7)));
      const lift = cell * 0.25 * Math.sin(Math.min(1, tt) * Math.PI);
      g.save();
      g.globalAlpha = 1 - tt * tt;
      stamp(g, blockSprite(b.color, cell, sc.dpr), cell, x + (cell - s) / 2, y + (cell - s) / 2 - lift, s);
      g.globalAlpha = (1 - tt) * 0.55;
      g.fillStyle = '#fff';
      roundRect(g, x + (cell - s) / 2, y + (cell - s) / 2 - lift, s, s, s * 0.2);
      g.fill();
      g.restore();
    }
  }

  // Fragments thrown out of the cleared blocks.
  for (const b of sc.bursts) {
    const sprite = blockSprite(b.color, cell, sc.dpr);
    for (const f of b.fragments) {
      const t = sc.now - b.start - f.delay - BURST_MS * FRAGMENT_START;
      if (t < 0 || t > FRAGMENT_MS) continue;
      const p = fragmentAt(f, t);
      const size = f.size * cell;
      g.save();
      g.globalAlpha = p.alpha;
      g.translate(L.boardX + p.x * cell, L.boardY + p.y * cell);
      g.rotate(p.rot);
      stamp(g, sprite, cell, -size / 2, -size / 2, size);
      g.restore();
    }
  }

  // Tray.
  drawShelf(g, L);
  sc.game.tray.forEach((piece, slot) => {
    if (!piece || d?.slot === slot || sc.flying?.slot === slot) return;
    const spot = restingSpot(L.slots[slot]!, piece, L.trayCell);
    const color = sc.playable[slot] ? PALETTE[piece.color]! : colors().grey;
    drawPiece(g, sc, piece, spot.left, spot.top, L.trayCell, color);
  });

  // A piece flying back to the tray after a drop that didn't fit.
  const f = sc.flying;
  if (f) {
    const t = easeOut(Math.min(1, (sc.now - f.start) / FLY_MS));
    const to = restingSpot(L.slots[f.slot]!, f.piece, L.trayCell);
    const cs = f.fromCell + (L.trayCell - f.fromCell) * t;
    const color = sc.playable[f.slot] ? PALETTE[f.piece.color]! : colors().grey;
    drawPiece(g, sc, f.piece, f.fromLeft + (to.left - f.fromLeft) * t, f.fromTop + (to.top - f.fromTop) * t, cs, color);
  }

  // The lifted piece, on top of everything.
  if (d) {
    liftShadow(g, d.piece, d.left, d.top, d.cell);
    g.save();
    if (!d.target && overBoard(L, d)) g.globalAlpha = 0.6;
    drawPiece(g, sc, d.piece, d.left, d.top, d.cell, PALETTE[d.piece.color]!);
    g.restore();
  }
}

/** A soft glass shelf behind the three tray slots. */
function drawShelf(g: CanvasRenderingContext2D, L: Layout): void {
  const a = L.slots[0]!, b = L.slots[L.slots.length - 1]!;
  const inset = L.cell * 0.1;
  const x = a.x + inset, y = a.y + inset, w = b.x + b.w - a.x - 2 * inset, h = b.y + b.h - a.y - 2 * inset;
  const t = colors();
  g.save();
  g.shadowColor = t.shelfShadow;
  g.shadowBlur = L.cell * 0.5;
  g.shadowOffsetY = L.cell * 0.1;
  const fill = g.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, t.shelfTop);
  fill.addColorStop(1, t.shelfBottom);
  g.fillStyle = fill;
  roundRect(g, x, y, w, h, L.cell * 0.4);
  g.fill();
  g.restore();
  g.strokeStyle = t.shelfEdge;
  g.lineWidth = 1.5;
  roundRect(g, x, y, w, h, L.cell * 0.4);
  g.stroke();
}

function overBoard(L: Layout, d: Drag): boolean {
  const cx = d.left + (d.piece.cols * d.cell) / 2, cy = d.top + (d.piece.rows * d.cell) / 2;
  return cx > L.frame.x && cx < L.frame.x + L.frame.w && cy > L.frame.y && cy < L.frame.y + L.frame.h;
}

export function animating(sc: Scene): boolean {
  if (sc.drag) return true;
  if (sc.flying && sc.now - sc.flying.start < FLY_MS) return true;
  if (sc.settle && sc.now - sc.settle.start < Math.max(SETTLE_MS, FADE_MS)) return true;
  if (sc.overAt !== null && sc.now - sc.overAt < 9 * OVER_ROW_MS + OVER_FADE_MS) return true;
  return sc.bursts.some((b) => !burstDone(b, sc.now));
}
