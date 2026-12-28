// A whole game: board, the three offered pieces, score and streak.
// Pure logic, no DOM.

import {
  canPlace, clearCount, emptyBoard, findClears, fitsAnywhere, isEmpty, place,
  type Board, type Clears,
} from './board';
import { easyDeal } from './easy';
import { PIECES, PIECE_TYPES, type Piece } from './pieces';
import { makeRng, nextInt, type Rng } from './rng';
import { score, type Points } from './scoring';

export const TRAY_SIZE = 3;

/** Normal deals any piece at random; Easy favours smaller pieces and deals only sets that can all be placed (spec §3.4). */
export type Difficulty = 'normal' | 'easy';

export interface Game {
  board: Board;
  tray: (Piece | null)[];
  score: number;
  /** Clearing placements in a row so far. */
  streak: number;
  bestStreak: number;
  lines: number;
  boxes: number;
  rng: Rng;
  over: boolean;
  difficulty: Difficulty;
  /** The date of a daily challenge (YYYY-MM-DD), or null for an ordinary game. */
  day: string | null;
}

export interface MoveResult {
  piece: Piece;
  row: number;
  col: number;
  clears: Clears;
  /** Colour value of each cleared cell before it was cleared (same order as clears.cells). */
  clearedValues: number[];
  points: Points;
  streak: number;
  dealt: boolean;
  over: boolean;
}

/** Pick the type first, then one of its orientations (spec §3.3). */
export function randomPiece(rng: Rng): Piece {
  const type = PIECE_TYPES[nextInt(rng, PIECE_TYPES.length)]!;
  const options = PIECES[type];
  return options[nextInt(rng, options.length)]!;
}

export function deal(g: Game): void {
  g.tray = g.difficulty === 'easy'
    ? easyDeal(g.board, g.rng, TRAY_SIZE)
    : Array.from({ length: TRAY_SIZE }, () => randomPiece(g.rng));
}

export function newGame(seed: number, difficulty: Difficulty = 'normal', day: string | null = null): Game {
  const g: Game = {
    board: emptyBoard(), tray: [], score: 0, streak: 0, bestStreak: 0,
    lines: 0, boxes: 0, rng: makeRng(seed), over: false, difficulty, day,
  };
  deal(g);
  checkOver(g);
  return g;
}

/** Game over when no piece still in the tray fits anywhere. */
export function checkOver(g: Game): boolean {
  const left = g.tray.filter((p): p is Piece => p !== null);
  g.over = left.length > 0 && !left.some((p) => fitsAnywhere(g.board, p));
  return g.over;
}

/** Whether each tray slot's piece fits somewhere (false for an empty slot). */
export function playable(g: Game): boolean[] {
  return g.tray.map((p) => p !== null && fitsAnywhere(g.board, p));
}

/** The clears that placing this piece here would make, without changing the game. */
export function previewClears(g: Game, piece: Piece, row: number, col: number): Clears | null {
  if (!canPlace(g.board, piece, row, col)) return null;
  const b = g.board.slice();
  place(b, piece, row, col);
  return findClears(b);
}

/** Place the piece in tray slot `slot` with its top-left at (row, col). Null if it doesn't fit. */
export function placeFromTray(g: Game, slot: number, row: number, col: number): MoveResult | null {
  const piece = g.tray[slot];
  if (g.over || !piece || !canPlace(g.board, piece, row, col)) return null;

  place(g.board, piece, row, col);
  const clears = findClears(g.board);
  const clearedValues = clears.cells.map((i) => g.board[i]!);
  for (const i of clears.cells) g.board[i] = 0;

  const n = clearCount(clears);
  g.streak = n > 0 ? g.streak + 1 : 0;
  g.bestStreak = Math.max(g.bestStreak, g.streak);
  g.lines += clears.rows.length + clears.cols.length;
  g.boxes += clears.boxes.length;

  const points = score({
    blocks: piece.cells.length,
    cleared: clears.cells.length,
    clears: n,
    streak: g.streak,
    boardCleared: isEmpty(g.board),
  });
  g.score += points.total;

  g.tray[slot] = null;
  let dealt = false;
  if (g.tray.every((p) => p === null)) { deal(g); dealt = true; }
  checkOver(g);

  return { piece, row, col, clears, clearedValues, points, streak: g.streak, dealt, over: g.over };
}
