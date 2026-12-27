// The 9 × 9 board. A cell holds 0 when empty, otherwise 1 + the palette
// index of the block's colour.

import type { Piece } from './pieces';

export const SIZE = 9;
export type Board = number[];

export const emptyBoard = (): Board => new Array(SIZE * SIZE).fill(0);
export const idx = (r: number, c: number): number => r * SIZE + c;

export function canPlace(board: Board, piece: Piece, row: number, col: number): boolean {
  if (row < 0 || col < 0 || row + piece.rows > SIZE || col + piece.cols > SIZE) return false;
  return piece.cells.every(([r, c]) => board[idx(row + r, col + c)] === 0);
}

export function fitsAnywhere(board: Board, piece: Piece): boolean {
  for (let r = 0; r + piece.rows <= SIZE; r++) {
    for (let c = 0; c + piece.cols <= SIZE; c++) {
      if (canPlace(board, piece, r, c)) return true;
    }
  }
  return false;
}

/** Puts the piece down. The caller must have checked canPlace. */
export function place(board: Board, piece: Piece, row: number, col: number): void {
  for (const [r, c] of piece.cells) board[idx(row + r, col + c)] = piece.color + 1;
}

export interface Clears {
  rows: number[];
  cols: number[];
  /** Box number 0–8, left to right then top to bottom. */
  boxes: number[];
  /** Every cell to clear, each once, in ascending order. */
  cells: number[];
}

export function findClears(board: Board): Clears {
  const full = (cells: number[]) => cells.every((i) => board[i] !== 0);
  const rows: number[] = [];
  const cols: number[] = [];
  const boxes: number[] = [];
  const set = new Set<number>();
  for (let n = 0; n < SIZE; n++) {
    const row = Array.from({ length: SIZE }, (_, c) => idx(n, c));
    const col = Array.from({ length: SIZE }, (_, r) => idx(r, n));
    const br = Math.floor(n / 3) * 3;
    const bc = (n % 3) * 3;
    const box = Array.from({ length: SIZE }, (_, k) => idx(br + Math.floor(k / 3), bc + (k % 3)));
    if (full(row)) { rows.push(n); row.forEach((i) => set.add(i)); }
    if (full(col)) { cols.push(n); col.forEach((i) => set.add(i)); }
    if (full(box)) { boxes.push(n); box.forEach((i) => set.add(i)); }
  }
  return { rows, cols, boxes, cells: [...set].sort((a, b) => a - b) };
}

export const clearCount = (c: Clears): number => c.rows.length + c.cols.length + c.boxes.length;

export const isEmpty = (board: Board): boolean => board.every((v) => v === 0);
