// The Easy deal (spec §3.4): the three five-block shapes come up half as often,
// and a set of three is dealt only if all three can be placed, in some order,
// on the board as it stands. Placing them well is still up to the player.

import { canPlace, fitsAnywhere, idx, SIZE, type Board } from './board';
import { PIECES, PIECE_TYPES, type Piece, type PieceType } from './pieces';
import { next, nextInt, type Rng } from './rng';

export const EASY_WEIGHT: Record<PieceType, number> = {
  line1: 1, line2: 1, line3: 1, line4: 1,
  smallL: 1, bigL: 0.5, smallT: 1, bigT: 0.5, square: 1,
  diag2: 1, skew: 1, cShape: 0.5,
};

/** How many sets to try before giving up on proving one placeable. */
const ATTEMPTS = 40;
/** Placements the search may try for one set, so a crowded board can't stall the game. */
const BUDGET = 4000;

const TOTAL = PIECE_TYPES.reduce((a, t) => a + EASY_WEIGHT[t], 0);

export function easyPiece(rng: Rng): Piece {
  let x = next(rng) * TOTAL;
  let type = PIECE_TYPES[PIECE_TYPES.length - 1]!;
  for (const t of PIECE_TYPES) {
    x -= EASY_WEIGHT[t];
    if (x < 0) { type = t; break; }
  }
  const options = PIECES[type];
  return options[nextInt(rng, options.length)]!;
}

// Every row, column and box, as cell indexes, for clearing during the search.
const UNITS: number[][] = [];
for (let n = 0; n < SIZE; n++) {
  UNITS.push(Array.from({ length: SIZE }, (_, c) => idx(n, c)));
  UNITS.push(Array.from({ length: SIZE }, (_, r) => idx(r, n)));
  const br = Math.floor(n / 3) * 3, bc = (n % 3) * 3;
  UNITS.push(Array.from({ length: SIZE }, (_, k) => idx(br + Math.floor(k / 3), bc + (k % 3))));
}

/** The board after placing a piece and clearing what it completes. */
function after(board: Board, piece: Piece, row: number, col: number): Board {
  const b = board.slice();
  for (const [r, c] of piece.cells) b[idx(row + r, col + c)] = 1;
  const full = UNITS.filter((u) => u.every((i) => b[i] !== 0));
  for (const u of full) for (const i of u) b[i] = 0;
  return b;
}

/**
 * Whether every piece can be placed, one after another in some order, with
 * clears applied between them. False if the search runs out of budget.
 */
export function allPlaceable(board: Board, pieces: readonly Piece[], budget = { left: BUDGET }): boolean {
  if (pieces.length === 0) return true;
  if (pieces.length === 1) return fitsAnywhere(board, pieces[0]!);
  const tried = new Set<string>();
  for (let k = 0; k < pieces.length; k++) {
    const p = pieces[k]!;
    if (tried.has(p.id)) continue; // the same piece twice: one order is enough
    tried.add(p.id);
    const rest = pieces.filter((_, j) => j !== k);
    for (let r = 0; r + p.rows <= SIZE; r++) {
      for (let c = 0; c + p.cols <= SIZE; c++) {
        if (!canPlace(board, p, r, c)) continue;
        if (--budget.left < 0) return false;
        if (allPlaceable(after(board, p, r, c), rest, budget)) return true;
      }
    }
  }
  return false;
}

export function easyDeal(board: Board, rng: Rng, size: number): Piece[] {
  let fallback: Piece[] | null = null;
  let set: Piece[] = [];
  for (let n = 0; n < ATTEMPTS; n++) {
    set = Array.from({ length: size }, () => easyPiece(rng));
    if (allPlaceable(board, set)) return set;
    if (!fallback && set.some((p) => fitsAnywhere(board, p))) fallback = set;
  }
  // No set could be shown to fit: deal one where at least something does, if any.
  return fallback ?? set;
}
