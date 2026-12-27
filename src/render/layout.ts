// Where the board and the tray go on the canvas (spec §6). Pure, so it can be unit tested.

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  width: number;
  height: number;
  /** Board cell size in CSS pixels. */
  cell: number;
  /** Top-left of cell (0, 0). */
  boardX: number;
  boardY: number;
  /** The raised frame round the board. */
  frame: Rect;
  /** Cell size of pieces resting in the tray. */
  trayCell: number;
  slots: Rect[];
  /** Tray beside the board (wide screens) rather than under it. */
  side: boolean;
  /** The board and tray together: the header lines up with it. */
  content: Rect;
}

export const MAX_CELL = 80;
export const TRAY_SCALE = 0.55;
const MARGIN = 14;

export function computeLayout(width: number, height: number): Layout {
  const side = width / height > 1.25;
  // In cell units: the frame adds 0.3 cell of padding on each side.
  const frameUnits = 9.6;
  let cell: number;
  if (side) {
    // Board, gap, tray column of 3.6 cells.
    cell = Math.min((width - 2 * MARGIN) / (frameUnits + 0.8 + 3.6), (height - 2 * MARGIN) / frameUnits, MAX_CELL);
  } else {
    // Board, gap, tray row (3 cells of tray pieces plus room round them), bottom room.
    cell = Math.min((width - 2 * MARGIN) / frameUnits, (height - 2 * MARGIN) / (frameUnits + 0.6 + 2.4 + 0.4), MAX_CELL);
  }
  cell = Math.max(8, Math.floor(cell));
  const pad = cell * 0.3;
  const frameSize = 9 * cell + 2 * pad;
  const trayCell = cell * (side ? 0.6 : TRAY_SCALE);

  let frame: Rect;
  let slots: Rect[];
  if (side) {
    const total = frameSize + 0.8 * cell + 3.6 * cell;
    const x0 = (width - total) / 2;
    const y0 = (height - frameSize) / 2;
    frame = { x: x0, y: y0, w: frameSize, h: frameSize };
    const sx = x0 + frameSize + 0.8 * cell;
    const sh = frameSize / 3;
    slots = [0, 1, 2].map((i) => ({ x: sx, y: y0 + i * sh, w: 3.6 * cell, h: sh }));
  } else {
    const trayH = 2.4 * cell;
    const total = frameSize + 0.6 * cell + trayH;
    // Sit a little above the middle (spec §6), but never off the top.
    const y0 = Math.max(MARGIN, (height - total) / 2 - 0.2 * cell);
    const x0 = (width - frameSize) / 2;
    frame = { x: x0, y: y0, w: frameSize, h: frameSize };
    const sy = y0 + frameSize + 0.6 * cell;
    const sw = frameSize / 3;
    slots = [0, 1, 2].map((i) => ({ x: x0 + i * sw, y: sy, w: sw, h: trayH }));
  }
  const last = slots[slots.length - 1]!;
  const right = Math.max(frame.x + frame.w, last.x + last.w);
  const bottom = Math.max(frame.y + frame.h, last.y + last.h);
  return {
    width, height, cell, boardX: frame.x + pad, boardY: frame.y + pad,
    frame, trayCell, slots, side,
    content: { x: frame.x, y: frame.y, w: right - frame.x, h: bottom - frame.y },
  };
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
