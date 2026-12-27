import { describe, expect, it } from 'vitest';
import { canPlace, emptyBoard, findClears, fitsAnywhere, idx } from '../src/game/board';
import { pieceById } from '../src/game/pieces';
import { boardFrom } from './helpers';

const P = (id: string) => pieceById(id)!;

describe('placement', () => {
  it('fits at the edges and corners but not past them', () => {
    const b = emptyBoard();
    const line4 = P('line4:0'); // across
    expect(canPlace(b, line4, 0, 5)).toBe(true);
    expect(canPlace(b, line4, 0, 6)).toBe(false);
    expect(canPlace(b, line4, 8, 0)).toBe(true);
    expect(canPlace(b, line4, -1, 0)).toBe(false);
    expect(canPlace(b, P('square:0'), 7, 7)).toBe(true);
    expect(canPlace(b, P('square:0'), 8, 7)).toBe(false);
  });

  it('only needs its own cells free, not its bounding box', () => {
    // bigL:0 is  #.. / #.. / ###  so the top-right 2×2 can be full.
    const b = boardFrom([
      '.##......', '.##......', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........',
    ]);
    expect(canPlace(b, P('bigL:0'), 0, 0)).toBe(true);
    expect(canPlace(b, P('square:0'), 0, 0)).toBe(false);
  });

  it('knows when a piece fits nowhere', () => {
    const b = boardFrom(Array(9).fill('#.#.#.#.#'));
    expect(fitsAnywhere(b, P('line1:0'))).toBe(true);
    expect(fitsAnywhere(b, P('line2:1'))).toBe(true); // down
    expect(fitsAnywhere(b, P('line2:0'))).toBe(false); // across
    expect(fitsAnywhere(b, P('square:0'))).toBe(false);
  });
});

describe('clears', () => {
  it('finds rows, columns and boxes', () => {
    const b = boardFrom([
      '#########', '#........', '#........', '#..###...', '#..###...',
      '#..###...', '#........', '#........', '#........',
    ]);
    const c = findClears(b);
    expect(c.rows).toEqual([0]);
    expect(c.cols).toEqual([0]);
    expect(c.boxes).toEqual([4]);
    expect(c.cells).toHaveLength(9 + 9 - 1 + 9);
  });

  it('counts a cell shared by a row and a box once', () => {
    const b = boardFrom([
      '#########', '###......', '###......', '.........', '.........',
      '.........', '.........', '.........', '.........',
    ]);
    const c = findClears(b);
    expect(c.rows).toEqual([0]);
    expect(c.boxes).toEqual([0]);
    expect(c.cells).toHaveLength(15);
    expect(c.cells).toContain(idx(2, 2));
  });

  it('finds nothing on an almost-full line', () => {
    const b = boardFrom(['########.', ...Array(8).fill('.........')]);
    expect(findClears(b).cells).toEqual([]);
  });
});
