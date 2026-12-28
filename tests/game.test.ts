import { describe, expect, it } from 'vitest';
import { checkOver, newGame, placeFromTray, playable, previewClears, randomPiece, type Game } from '../src/game/game';
import { pieceById, PIECE_TYPES } from '../src/game/pieces';
import { makeRng } from '../src/game/rng';
import { score } from '../src/game/scoring';
import { boardFrom, boardText } from './helpers';

const P = (id: string) => pieceById(id)!;
const E = '.........';

function game(rows: string[], tray: (string | null)[], streak = 0): Game {
  const g = newGame(1);
  g.board = boardFrom(rows);
  g.tray = tray.map((id) => (id ? P(id) : null));
  g.streak = streak;
  g.over = false;
  return g;
}

describe('scoring (spec §5)', () => {
  it('scores the worked example as 83', () => {
    // A Line 3 completes row 0 and box 0, which share 3 cells; 3rd clear in a row.
    const g = game(['...######', '###......', '###......', E, E, E, E, E, '........#'],
      ['line3:0', 'line1:0', null], 2);
    const m = placeFromTray(g, 0, 0, 0)!;
    expect(m.clears.cells).toHaveLength(15);
    expect(m.points).toEqual({ place: 3, clear: 30, combo: 20, streak: 30, boardClear: 0, total: 83 });
    expect(g.score).toBe(83);
  });

  it('scores 1 per block placed when nothing clears', () => {
    const g = game(Array(9).fill(E), ['bigT:0', 'line1:0', null]);
    expect(placeFromTray(g, 0, 4, 4)!.points.total).toBe(5);
  });

  it('adds +20 for each clear after the first', () => {
    expect(score({ blocks: 1, cleared: 9, clears: 1, streak: 1, boardCleared: false }).combo).toBe(0);
    expect(score({ blocks: 1, cleared: 17, clears: 2, streak: 1, boardCleared: false }).combo).toBe(20);
    expect(score({ blocks: 1, cleared: 25, clears: 3, streak: 1, boardCleared: false }).combo).toBe(40);
    expect(score({ blocks: 1, cleared: 33, clears: 4, streak: 1, boardCleared: false }).combo).toBe(60);
  });

  it('adds +100 when the board ends up empty', () => {
    const g = game(['########.', E, E, E, E, E, E, E, E], ['line1:0', 'line1:0', null]);
    const m = placeFromTray(g, 0, 0, 8)!;
    expect(m.points).toEqual({ place: 1, clear: 18, combo: 0, streak: 0, boardClear: 100, total: 119 });
  });
});

describe('streak', () => {
  it('starts paying on the 3rd clearing placement in a row, and runs across deals', () => {
    // Rows 0, 1, 3 and 4 are one short; no three of them make a full box.
    const rows = ['########.', '########.', E, '########.', '########.', E, E, E, '#........'];
    const g = game(rows, ['line1:0', 'line1:0', 'line1:0']);
    const bonus = [0, 1, 3].map((r, slot) => placeFromTray(g, slot, r, 8)!.points.streak);
    expect(bonus).toEqual([0, 0, 30]);
    expect(g.tray.every((p) => p !== null)).toBe(true); // new deal
    g.tray = [P('line1:0'), P('line1:0'), P('line1:0')];
    expect(placeFromTray(g, 0, 4, 8)!.points.streak).toBe(40);
    expect(g.bestStreak).toBe(4);
  });

  it('resets on a placement that clears nothing', () => {
    const g = game(['########.', E, E, E, E, E, E, E, '#........'], ['line1:0', 'line1:0', 'line1:0'], 5);
    placeFromTray(g, 0, 4, 4);
    expect(g.streak).toBe(0);
    expect(placeFromTray(g, 1, 0, 8)!.streak).toBe(1);
  });
});

describe('placing', () => {
  it('rejects a spot that does not fit and changes nothing', () => {
    const g = game(['#........', E, E, E, E, E, E, E, E], ['square:0', null, null]);
    expect(placeFromTray(g, 0, 0, 0)).toBeNull();
    expect(placeFromTray(g, 1, 4, 4)).toBeNull();
    expect(g.score).toBe(0);
    expect(g.tray[0]).not.toBeNull();
  });

  it('clears the full lines from the board', () => {
    const g = game(['########.', E, E, E, E, E, E, E, '#........'], ['line1:0', 'line1:0', null]);
    placeFromTray(g, 0, 0, 8);
    expect(boardText(g.board)).toEqual([E, E, E, E, E, E, E, E, '#........']);
    expect(g.lines).toBe(1);
  });

  it('deals three new pieces after the last one is placed', () => {
    const g = game(Array(9).fill(E), ['line1:0', null, null]);
    const m = placeFromTray(g, 0, 0, 0)!;
    expect(m.dealt).toBe(true);
    expect(g.tray.filter(Boolean)).toHaveLength(3);
  });

  it('previews clears without changing the board', () => {
    const g = game(['########.', E, E, E, E, E, E, E, E], ['line1:0', null, null]);
    expect(previewClears(g, P('line1:0'), 0, 8)!.rows).toEqual([0]);
    expect(previewClears(g, P('line1:0'), 0, 0)).toBeNull();
    expect(g.board[8]).toBe(0);
  });
});

describe('game over (spec §4.3)', () => {
  const full = ['####.####', ...Array(8).fill('#########')];

  it('is over when none of one, two or three pieces left fits', () => {
    expect(checkOver(game(full, ['square:0', null, null]))).toBe(true);
    expect(checkOver(game(full, ['square:0', 'line2:0', null]))).toBe(true);
    expect(checkOver(game(full, ['square:0', 'line2:0', 'bigT:0']))).toBe(true);
  });

  it('is not over while any piece fits', () => {
    expect(checkOver(game(full, ['square:0', 'line1:0', null]))).toBe(false);
    expect(playable(game(full, ['square:0', 'line1:0', null]))).toEqual([false, true, false]);
  });

  it('ends at once when a new deal fits nowhere', () => {
    // Board with one hole that the last piece fills without clearing anything.
    const rows = ['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
      '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#..'];
    const g = game(rows, ['line1:0', null, null]);
    g.rng = makeRng(7);
    const m = placeFromTray(g, 0, 8, 8)!;
    const anyFits = g.tray.some((p) => p!.cells.length === 1);
    expect(m.over).toBe(!anyFits);
  });

  it('refuses moves once over', () => {
    const g = game(full, ['square:0', null, null]);
    checkOver(g);
    expect(placeFromTray(g, 0, 0, 4)).toBeNull();
  });
});

describe('deal', () => {
  it('is the same for the same seed', () => {
    expect(newGame(42).tray.map((p) => p!.id)).toEqual(newGame(42).tray.map((p) => p!.id));
  });

  it('picks the type first, so each type comes up about equally', () => {
    const rng = makeRng(3);
    const n = 18000;
    const counts = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const t = randomPiece(rng).type;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    for (const t of PIECE_TYPES) expect(Math.abs(counts.get(t)! / n - 1 / PIECE_TYPES.length)).toBeLessThan(0.015);
  });
});
