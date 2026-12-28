import { describe, expect, it } from 'vitest';
import { ALL_PIECES, PIECES, PIECE_TYPES, pieceById } from '../src/game/pieces';

const shape = (id: string) => {
  const p = pieceById(id)!;
  const g = Array.from({ length: p.rows }, () => Array(p.cols).fill('.'));
  for (const [r, c] of p.cells) g[r]![c] = '#';
  return g.map((row) => row.join(''));
};

describe('pieces (spec §3.2)', () => {
  it('has the agreed orientation counts, 38 in all', () => {
    const counts = Object.fromEntries(PIECE_TYPES.map((t) => [t, PIECES[t].length]));
    expect(counts).toEqual({
      line1: 1, line2: 2, line3: 2, line4: 2,
      smallL: 8, bigL: 4, smallT: 4, bigT: 4, square: 1,
      diag2: 2, skew: 4, cShape: 4,
    });
    expect(ALL_PIECES).toHaveLength(38);
  });

  it('has the agreed block counts and bounding boxes', () => {
    const blocks = { line1: 1, line2: 2, line3: 3, line4: 4, smallL: 4, bigL: 5, smallT: 4, bigT: 5, square: 4,
      diag2: 2, skew: 4, cShape: 5 };
    for (const p of ALL_PIECES) {
      expect(p.cells).toHaveLength(blocks[p.type]);
      expect([p.rows, p.cols].sort()).toEqual(
        ({ line1: [1, 1], line2: [1, 2], line3: [1, 3], line4: [1, 4], smallL: [2, 3], bigL: [3, 3],
           smallT: [2, 3], bigT: [3, 3], square: [2, 2], diag2: [2, 2], skew: [2, 3], cShape: [2, 3] } as Record<string, number[]>)[p.type]);
    }
  });

  it('has every orientation exactly once', () => {
    const keys = ALL_PIECES.map((p) => p.cells.map((c) => c.join(',')).join(' '));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('draws the base shapes as expected', () => {
    expect(shape('bigL:0')).toEqual(['#..', '#..', '###']);
    expect(shape('bigT:0')).toEqual(['###', '.#.', '.#.']);
    expect(shape('smallT:0')).toEqual(['###', '.#.']);
    expect(shape('line4:1')).toEqual(['#', '#', '#', '#']);
    expect(shape('diag2:0')).toEqual(['#.', '.#']);
    expect(shape('skew:0')).toEqual(['.##', '##.']);
    expect(shape('cShape:0')).toEqual(['##', '#.', '##']);
  });

  it('turns and mirrors the new shapes as Steve described', () => {
    const all = (t: string) => PIECES[t as keyof typeof PIECES].map((p) => shape(p.id).join('/')).sort();
    expect(all('diag2')).toEqual(['#./.#', '.#/#.']);
    expect(all('skew')).toEqual(['##./.##', '#./##/.#', '.##/##.', '.#/##/#.'].sort());
    expect(all('cShape')).toEqual(['##/#./##', '##/.#/##', '###/#.#', '#.#/###'].sort());
  });

  it('gives each type one colour', () => {
    for (const t of PIECE_TYPES) expect(new Set(PIECES[t].map((p) => p.color)).size).toBe(1);
    expect(new Set(PIECE_TYPES.map((t) => PIECES[t][0]!.color)).size).toBe(PIECE_TYPES.length);
  });
});
