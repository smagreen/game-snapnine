// The game in progress, kept on the device under one versioned key per mode
// (spec §7), so switching modes never loses a game. Saved after every
// placement. Best scores and settings have keys of their own, so a broken
// save never loses them.

import { SIZE } from '../game/board';
import { isDayKey } from '../game/daily';
import { checkOver, TRAY_SIZE, type Game } from '../game/game';
import { PIECE_TYPES, pieceById } from '../game/pieces';
import { makeRng } from '../game/rng';
import type { Mode } from './bests';

/** Normal keeps the key it had before there were modes. */
export const SAVE_KEYS: Record<Mode, string> = {
  normal: 'snapnine.game.v1',
  easy: 'snapnine.game.easy.v1',
  daily: 'snapnine.game.daily.v1',
};
export const SAVE_KEY = SAVE_KEYS.normal;
/** Version 1 still: saves from before modes lack difficulty and day, and load as Normal. */
const VERSION = 1;

export const modeOf = (g: Pick<Game, 'day' | 'difficulty'>): Mode => (g.day ? 'daily' : g.difficulty);

interface SaveData {
  v: number;
  board: number[];
  tray: (string | null)[];
  score: number;
  streak: number;
  bestStreak: number;
  lines: number;
  boxes: number;
  rng: number;
  difficulty?: string;
  day?: string | null;
  meta?: Partial<SaveMeta>;
}

/** Things the screen needs to carry on exactly where it was. */
export interface SaveMeta {
  /** The best score when this game began, so "New best!" still works after a reload. */
  bestBefore: number;
  /** Whether "New best!" has already been shown in this game. */
  announced: boolean;
}

const NO_META: SaveMeta = { bestBefore: 0, announced: false };

export type LoadResult =
  | { kind: 'none' }
  | { kind: 'ok'; game: Game; meta: SaveMeta }
  | { kind: 'broken' };

export function serialise(g: Game, meta: SaveMeta = NO_META): string {
  const data: SaveData = {
    v: VERSION,
    board: g.board.slice(),
    tray: g.tray.map((p) => p?.id ?? null),
    score: g.score,
    streak: g.streak,
    bestStreak: g.bestStreak,
    lines: g.lines,
    boxes: g.boxes,
    rng: g.rng.state,
    difficulty: g.difficulty,
    day: g.day,
    meta,
  };
  return JSON.stringify(data);
}

const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** Rebuilds a game from saved text, or null if anything about it is wrong. */
export function deserialise(text: string): Game | null {
  return deserialiseSave(text)?.game ?? null;
}

export function deserialiseSave(text: string): { game: Game; meta: SaveMeta } | null {
  let d: Partial<SaveData>;
  try {
    d = JSON.parse(text) as Partial<SaveData>;
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || d.v !== VERSION) return null;
  if (!Array.isArray(d.board) || d.board.length !== SIZE * SIZE) return null;
  if (!d.board.every((v) => Number.isInteger(v) && v >= 0 && v <= PIECE_TYPES.length)) return null;
  if (!Array.isArray(d.tray) || d.tray.length !== TRAY_SIZE) return null;
  const tray = d.tray.map((id) => (id === null ? null : pieceById(String(id)) ?? undefined));
  if (tray.some((p) => p === undefined) || tray.every((p) => p === null)) return null;
  if (![d.score, d.streak, d.bestStreak, d.lines, d.boxes, d.rng].every(count)) return null;
  const difficulty = d.difficulty ?? 'normal';
  if (difficulty !== 'normal' && difficulty !== 'easy') return null;
  const day = d.day ?? null;
  if (day !== null && (!isDayKey(day) || difficulty !== 'normal')) return null;

  const g: Game = {
    board: d.board.slice(),
    tray: tray as Game['tray'],
    score: d.score!,
    streak: d.streak!,
    bestStreak: d.bestStreak!,
    lines: d.lines!,
    boxes: d.boxes!,
    rng: makeRng(d.rng!),
    over: false,
    difficulty,
    day,
  };
  // A finished game is never saved, so one that loads as over is broken.
  if (checkOver(g)) return null;
  const m = d.meta ?? {};
  const meta: SaveMeta = {
    bestBefore: count(m.bestBefore) ? m.bestBefore : 0,
    announced: m.announced === true,
  };
  return { game: g, meta };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadGame(mode: Mode = 'normal', store: Store = localStorage): LoadResult {
  let text: string | null;
  try {
    text = store.getItem(SAVE_KEYS[mode]);
  } catch {
    return { kind: 'none' };
  }
  if (text === null) return { kind: 'none' };
  const saved = deserialiseSave(text);
  // A game in the wrong slot is as broken as one that won't parse.
  return saved && modeOf(saved.game) === mode ? { kind: 'ok', ...saved } : { kind: 'broken' };
}

/** Saves the game in its mode's slot, or clears that slot once the game is over. */
export function saveGame(g: Game, meta: SaveMeta = NO_META, store: Store = localStorage): void {
  const key = SAVE_KEYS[modeOf(g)];
  try {
    if (g.over) store.removeItem(key);
    else store.setItem(key, serialise(g, meta));
  } catch {
    // Private mode or storage full: play on, it just won't resume.
  }
}

export function clearSave(mode: Mode = 'normal', store: Store = localStorage): void {
  try {
    store.removeItem(SAVE_KEYS[mode]);
  } catch {
    // nothing to do
  }
}
