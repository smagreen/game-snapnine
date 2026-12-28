import { describe, expect, it } from 'vitest';
import { newGame, placeFromTray } from '../src/game/game';
import { pieceById } from '../src/game/pieces';
import { deserialise, loadGame, SAVE_KEY, saveGame, serialise } from '../src/state/save';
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

function midGame() {
  const g = newGame(99);
  g.board = boardFrom(['########.', E, E, E, E, E, E, E, '#........']);
  g.tray = [pieceById('line1:0')!, pieceById('square:0')!, null];
  placeFromTray(g, 0, 0, 8); // clears a row
  return g;
}
const E = '.........';

describe('save round trip (spec §7)', () => {
  it('restores every part of the game', () => {
    const g = midGame();
    const back = deserialise(serialise(g))!;
    expect(back.board).toEqual(g.board);
    expect(back.tray.map((p) => p?.id ?? null)).toEqual(g.tray.map((p) => p?.id ?? null));
    expect([back.score, back.streak, back.bestStreak, back.lines, back.boxes])
      .toEqual([g.score, g.streak, g.bestStreak, g.lines, g.boxes]);
    expect(back.over).toBe(false);
  });

  it('keeps the random generator, so a reload deals the same next pieces', () => {
    const g = newGame(5);
    g.tray = [pieceById('line1:0')!, null, null];
    const back = deserialise(serialise(g))!;
    placeFromTray(g, 0, 0, 0);
    placeFromTray(back, 0, 0, 0);
    expect(back.tray.map((p) => p!.id)).toEqual(g.tray.map((p) => p!.id));
  });

  it('keeps the best-before score and whether a new best was announced', () => {
    const store = memoryStore();
    saveGame(midGame(), { bestBefore: 300, announced: true }, store);
    const r = loadGame('normal', store);
    expect(r.kind === 'ok' && r.meta).toEqual({ bestBefore: 300, announced: true });
  });

  it('saves after a move and clears the save when the game is over', () => {
    const store = memoryStore();
    const g = midGame();
    saveGame(g, undefined, store);
    expect(store.m.has(SAVE_KEY)).toBe(true);
    expect(loadGame('normal', store).kind).toBe('ok');
    g.over = true;
    saveGame(g, undefined, store);
    expect(store.m.has(SAVE_KEY)).toBe(false);
    expect(loadGame('normal', store).kind).toBe('none');
  });
});

describe('broken saves', () => {
  const good = () => JSON.parse(serialise(midGame()));
  const broken = (patch: Record<string, unknown>) =>
    loadGame('normal', memoryStore({ [SAVE_KEY]: JSON.stringify({ ...good(), ...patch }) })).kind;

  it('reports a save that is not JSON as broken', () => {
    expect(loadGame('normal', memoryStore({ [SAVE_KEY]: '{not json' })).kind).toBe('broken');
  });

  it('reports a save from another version as broken', () => {
    expect(broken({ v: 2 })).toBe('broken');
  });

  it('reports bad boards, trays and numbers as broken', () => {
    expect(broken({ board: [1, 2, 3] })).toBe('broken');
    expect(broken({ board: Array(81).fill(12) })).toBe('broken');
    expect(broken({ tray: ['nope:0', null, null] })).toBe('broken');
    expect(broken({ tray: [null, null, null] })).toBe('broken');
    expect(broken({ score: -4 })).toBe('broken');
    expect(broken({ score: 'lots' })).toBe('broken');
  });

  it('reports a save that is already game over as broken', () => {
    const full = ['####.####', ...Array(8).fill('#########')].flatMap((r) => [...r].map((c) => (c === '#' ? 1 : 0)));
    expect(broken({ board: full, tray: ['square:0', null, null] })).toBe('broken');
  });

  it('treats unreadable storage as no save', () => {
    const store = { getItem: () => { throw new Error('denied'); }, setItem: () => {}, removeItem: () => {} };
    expect(loadGame('normal', store).kind).toBe('none');
  });
});
