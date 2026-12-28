// Piece types and every orientation of each (spec §3.2).
// A shape is a list of [row, col] cell offsets, normalised so the
// smallest row and column are 0.

export type Cell = readonly [number, number];

export type PieceType =
  | 'line1' | 'line2' | 'line3' | 'line4'
  | 'smallL' | 'bigL' | 'smallT' | 'bigT' | 'square'
  | 'diag2' | 'skew' | 'cShape';

export interface Piece {
  /** Stable id, `${type}:${orientation index}`. Saved and used by tests. */
  readonly id: string;
  readonly type: PieceType;
  readonly cells: readonly Cell[];
  readonly rows: number;
  readonly cols: number;
  /** Index into the block palette. */
  readonly color: number;
}

/** Base shapes, drawn as text: `#` is a block. */
const BASE: Record<PieceType, string[]> = {
  line1: ['#'],
  line2: ['##'],
  line3: ['###'],
  line4: ['####'],
  smallL: ['#.', '#.', '##'],
  bigL: ['#..', '#..', '###'],
  smallT: ['###', '.#.'],
  bigT: ['###', '.#.', '.#.'],
  square: ['##', '##'],
  // Added after phase 4 (Steve).
  diag2: ['#.', '.#'],
  skew: ['.##', '##.'],
  cShape: ['##', '#.', '##'],
};

export const PIECE_TYPES = Object.keys(BASE) as PieceType[];

/** One colour per type, so a shape is recognisable at a glance (builder's call). */
const TYPE_COLOR: Record<PieceType, number> = {
  line1: 0, line2: 1, line3: 2, line4: 3,
  smallL: 4, bigL: 5, smallT: 6, bigT: 7, square: 8,
  diag2: 9, skew: 10, cShape: 11,
};

function parse(rows: string[]): Cell[] {
  const cells: Cell[] = [];
  rows.forEach((line, r) => {
    [...line].forEach((ch, c) => { if (ch === '#') cells.push([r, c]); });
  });
  return cells;
}

export function normalise(cells: readonly Cell[]): Cell[] {
  const minR = Math.min(...cells.map(([r]) => r));
  const minC = Math.min(...cells.map(([, c]) => c));
  return cells
    .map(([r, c]) => [r - minR, c - minC] as Cell)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

const rotate = (cells: readonly Cell[]): Cell[] => normalise(cells.map(([r, c]) => [c, -r] as Cell));
const mirror = (cells: readonly Cell[]): Cell[] => normalise(cells.map(([r, c]) => [r, -c] as Cell));
const key = (cells: readonly Cell[]): string => cells.map(([r, c]) => `${r},${c}`).join(' ');

/** Every distinct turn and mirror of a shape, in a fixed order. */
export function orientations(base: readonly Cell[]): Cell[][] {
  const seen = new Map<string, Cell[]>();
  let shape = normalise(base);
  for (const flip of [false, true]) {
    let s = flip ? mirror(shape) : shape;
    for (let i = 0; i < 4; i++) {
      if (!seen.has(key(s))) seen.set(key(s), s);
      s = rotate(s);
    }
  }
  return [...seen.values()];
}

function build(type: PieceType): Piece[] {
  return orientations(parse(BASE[type])).map((cells, i) => ({
    id: `${type}:${i}`,
    type,
    cells,
    rows: Math.max(...cells.map(([r]) => r)) + 1,
    cols: Math.max(...cells.map(([, c]) => c)) + 1,
    color: TYPE_COLOR[type],
  }));
}

export const PIECES: Record<PieceType, Piece[]> = Object.fromEntries(
  PIECE_TYPES.map((t) => [t, build(t)]),
) as Record<PieceType, Piece[]>;

const BY_ID = new Map(PIECE_TYPES.flatMap((t) => PIECES[t].map((p) => [p.id, p] as const)));

export function pieceById(id: string): Piece | undefined {
  return BY_ID.get(id);
}

export const ALL_PIECES: Piece[] = [...BY_ID.values()];
