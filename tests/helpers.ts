import { SIZE, type Board } from '../src/game/board';

/** Board from 9 strings of 9 chars: '#' is a block, anything else empty. */
export function boardFrom(rows: string[]): Board {
  if (rows.length !== SIZE) throw new Error('need 9 rows');
  return rows.flatMap((line) => {
    if (line.length !== SIZE) throw new Error(`bad row "${line}"`);
    return [...line].map((ch) => (ch === '#' ? 1 : 0));
  });
}

export function boardText(b: Board): string[] {
  return Array.from({ length: SIZE }, (_, r) =>
    b.slice(r * SIZE, r * SIZE + SIZE).map((v) => (v ? '#' : '.')).join(''));
}
