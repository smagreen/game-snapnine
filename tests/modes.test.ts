import { describe, expect, it } from 'vitest';
import { canPlace, emptyBoard, SIZE } from '../src/game/board';
import { dayKey, dayLabel, daySeed, isDayKey } from '../src/game/daily';
import { allPlaceable, easyDeal, easyPiece } from '../src/game/easy';
import { newGame, placeFromTray, randomPiece, type Game, type MoveResult } from '../src/game/game';
import { pieceById } from '../src/game/pieces';
import { makeRng } from '../src/game/rng';
import { BEST_KEYS, DAILY_BEST_KEY, loadBest, storeBest } from '../src/state/bests';
import { deserialiseSave, loadGame, SAVE_KEYS, saveGame, serialise } from '../src/state/save';
import { boardFrom } from './helpers';

function memoryStore(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const P = (id: string) => pieceById(id)!;
/** No two empty cells side by side, and no line or box can fill with one block. */
const CHECKER = boardFrom(['#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
  '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#']);

/** Places the first piece that fits at its first spot. Null when stuck. */
function botMove(g: Game): MoveResult | null {
  for (let s = 0; s < g.tray.length; s++) {
    const p = g.tray[s];
    if (!p) continue;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (canPlace(g.board, p, r, c)) return placeFromTray(g, s, r, c);
      }
    }
  }
  return null;
}

describe('Easy deal (spec §3.4)', () => {
  it('knows when a set can and cannot all be placed', () => {
    expect(allPlaceable(CHECKER, [P('line1:0'), P('line1:0'), P('line1:0')])).toBe(true);
    expect(allPlaceable(CHECKER, [P('line1:0'), P('line1:0'), P('line2:0')])).toBe(false);
    expect(allPlaceable(emptyBoard(), [P('bigT:0'), P('bigL:0'), P('square:0')])).toBe(true);
  });

  it('counts clears between placements', () => {
    // The checkerboard with row 0 one block short: no two empty cells sit side by side,
    // so a line2 fits only once a single block completes row 0 and clears it.
    const b = CHECKER.slice();
    for (let c = 0; c < SIZE; c++) b[c] = c < 8 ? 1 : 0;
    expect(allPlaceable(b, [P('line2:0'), P('line1:0')])).toBe(true);
    expect(allPlaceable(b, [P('line2:0'), P('line2:0')])).toBe(false);
  });

  it('deals only sets that can all be placed, game after game', () => {
    let deals = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = newGame(seed, 'easy');
      expect(allPlaceable(g.board, g.tray.filter((p) => p !== null), { left: 1e6 })).toBe(true);
      for (let move = 0; move < 120 && !g.over; move++) {
        const m = botMove(g);
        if (!m) break;
        if (m.dealt) {
          // A fresh deal must all fit on the board as the last piece left it.
          deals++;
          expect(allPlaceable(g.board, g.tray.filter((p) => p !== null), { left: 1e6 })).toBe(true);
        }
      }
    }
    expect(deals).toBeGreaterThan(50);
  });

  it('deals the three five-block shapes half as often', () => {
    const rng = makeRng(7);
    let big = 0;
    const n = 9000;
    const BIG = ['bigL', 'bigT', 'cShape'];
    for (let i = 0; i < n; i++) if (BIG.includes(easyPiece(rng).type)) big++;
    expect(big / n).toBeGreaterThan(0.12); // 1.5 in 10.5 expected
    expect(big / n).toBeLessThan(0.165);
    const rn = makeRng(7);
    let bigNormal = 0;
    for (let i = 0; i < n; i++) if (BIG.includes(randomPiece(rn).type)) bigNormal++;
    expect(bigNormal / n).toBeGreaterThan(0.22); // 3 in 12
  });

  it('stays quick on a crowded board where little fits', () => {
    const t0 = performance.now();
    const set = easyDeal(CHECKER, makeRng(3), 3);
    expect(performance.now() - t0).toBeLessThan(300);
    expect(set).toHaveLength(3);
  });

  it('is repeatable: the same board and generator give the same deal', () => {
    const a = easyDeal(CHECKER, makeRng(11), 3).map((p) => p.id);
    const b = easyDeal(CHECKER, makeRng(11), 3).map((p) => p.id);
    expect(a).toEqual(b);
  });

  it('leaves the Normal deal as it was', () => {
    const g = newGame(42);
    expect(g.difficulty).toBe('normal');
    const rng = makeRng(42);
    expect(g.tray.map((p) => p!.id)).toEqual([0, 1, 2].map(() => randomPiece(rng).id));
  });
});

describe('daily challenge (spec §3.5)', () => {
  it('names the day from the local date', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 28, 0, 1))).toBe('2026-12-28');
    expect(dayLabel('2026-12-28')).toBe('28 Dec');
    expect(dayLabel('2027-01-05', true)).toBe('5 Jan 2027');
    expect(isDayKey('2026-12-28')).toBe(true);
    expect(isDayKey('2026-13-01')).toBe(false);
    expect(isDayKey('yesterday')).toBe(false);
  });

  it('gives each day its own seed, the same on every device', () => {
    expect(daySeed('2026-12-28')).toBe(daySeed('2026-12-28'));
    const seeds = new Set(Array.from({ length: 365 }, (_, i) => daySeed(dayKey(new Date(2027, 0, 1 + i)))));
    expect(seeds.size).toBe(365);
  });

  it('deals the same pieces in the same order, however they are played', () => {
    const k = '2026-12-28';
    const a = newGame(daySeed(k), 'normal', k);
    const b = newGame(daySeed(k), 'normal', k);
    expect(b.tray.map((p) => p!.id)).toEqual(a.tray.map((p) => p!.id));
    // Play the first set in different places and orders.
    const place = (g: Game, order: number[], row: number) => {
      for (const s of order) {
        const p = g.tray[s]!;
        for (let c = 0; c + p.cols <= SIZE; c++) if (placeFromTray(g, s, row, c)) break;
        row += 3;
      }
    };
    place(a, [0, 1, 2], 0);
    place(b, [2, 0, 1], 0);
    expect(b.tray.map((p) => p?.id)).toEqual(a.tray.map((p) => p?.id));
  });
});

describe('best scores per mode (spec §7)', () => {
  it('keeps Normal, Easy and each day apart', () => {
    const s = memoryStore({ [BEST_KEYS.normal]: '480' });
    expect(loadBest('normal', null, s)).toBe(480); // the key from before modes
    expect(loadBest('easy', null, s)).toBe(0);
    storeBest('easy', null, 900, s);
    storeBest('daily', '2026-12-28', 300, s);
    storeBest('daily', '2026-12-29', 150, s);
    expect(loadBest('normal', null, s)).toBe(480);
    expect(loadBest('easy', null, s)).toBe(900);
    expect(loadBest('daily', '2026-12-28', s)).toBe(300);
    expect(loadBest('daily', '2026-12-29', s)).toBe(150);
    expect(loadBest('daily', '2026-12-30', s)).toBe(0);
  });

  it('keeps the last 60 days of daily bests', () => {
    const s = memoryStore();
    for (let i = 0; i < 70; i++) storeBest('daily', dayKey(new Date(2026, 0, 1 + i)), 10 + i, s);
    const kept = JSON.parse(s.m.get(DAILY_BEST_KEY)!);
    expect(Object.keys(kept)).toHaveLength(60);
    expect(loadBest('daily', '2026-01-01', s)).toBe(0);
    expect(loadBest('daily', dayKey(new Date(2026, 0, 70)), s)).toBe(79);
  });

  it('shrugs off broken data', () => {
    const s = memoryStore({ [BEST_KEYS.easy]: 'lots', [DAILY_BEST_KEY]: '[1,2]' });
    expect(loadBest('easy', null, s)).toBe(0);
    expect(loadBest('daily', '2026-12-28', s)).toBe(0);
    storeBest('daily', '2026-12-28', 40, s);
    expect(loadBest('daily', '2026-12-28', s)).toBe(40);
  });
});

describe('a save slot per mode (spec §7)', () => {
  it('saves each game in its own mode\'s slot, so one never overwrites another', () => {
    const s = memoryStore();
    const normal = newGame(1), easy = newGame(2, 'easy'), daily = newGame(daySeed('2026-12-28'), 'normal', '2026-12-28');
    saveGame(normal, undefined, s);
    saveGame(easy, undefined, s);
    saveGame(daily, undefined, s);
    expect([...s.m.keys()].sort()).toEqual(Object.values(SAVE_KEYS).sort());
    const e = loadGame('easy', s);
    expect(e.kind === 'ok' && e.game.difficulty).toBe('easy');
    const d = loadGame('daily', s);
    expect(d.kind === 'ok' && d.game.day).toBe('2026-12-28');
    const n = loadGame('normal', s);
    expect(n.kind === 'ok' && [n.game.difficulty, n.game.day]).toEqual(['normal', null]);
  });

  it('loads a save from before modes as Normal', () => {
    const old = JSON.parse(serialise(newGame(5)));
    delete old.difficulty;
    delete old.day;
    const r = deserialiseSave(JSON.stringify(old))!;
    expect([r.game.difficulty, r.game.day]).toEqual(['normal', null]);
  });

  it('treats a game in the wrong slot, or with a bad mode, as broken', () => {
    const easy = serialise(newGame(2, 'easy'));
    expect(loadGame('normal', memoryStore({ [SAVE_KEYS.normal]: easy })).kind).toBe('broken');
    const bad = (patch: object) => deserialiseSave(JSON.stringify({ ...JSON.parse(easy), ...patch }));
    expect(bad({ difficulty: 'hard' })).toBeNull();
    expect(bad({ day: 'tuesday', difficulty: 'normal' })).toBeNull();
    expect(bad({ day: '2026-12-28', difficulty: 'easy' })).toBeNull();
  });
});
