// The game in progress, kept on the device under one versioned key (spec §7).
// Saved after every placement. The best score and settings have keys of
// their own, so a broken save never loses them.

import { SIZE } from '../game/board';
import { checkOver, TRAY_SIZE, type Game } from '../game/game';
import { pieceById } from '../game/pieces';
import { makeRng } from '../game/rng';

export const SAVE_KEY = 'snapnine.game.v1';
const VERSION = 1;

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
  if (!d.board.every((v) => Number.isInteger(v) && v >= 0 && v <= 9)) return null;
  if (!Array.isArray(d.tray) || d.tray.length !== TRAY_SIZE) return null;
  const tray = d.tray.map((id) => (id === null ? null : pieceById(String(id)) ?? undefined));
  if (tray.some((p) => p === undefined) || tray.every((p) => p === null)) return null;
  if (![d.score, d.streak, d.bestStreak, d.lines, d.boxes, d.rng].every(count)) return null;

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

export function loadGame(store: Store = localStorage): LoadResult {
  let text: string | null;
  try {
    text = store.getItem(SAVE_KEY);
  } catch {
    return { kind: 'none' };
  }
  if (text === null) return { kind: 'none' };
  const saved = deserialiseSave(text);
  return saved ? { kind: 'ok', ...saved } : { kind: 'broken' };
}

/** Saves the game, or clears the save once it is over. */
export function saveGame(g: Game, meta: SaveMeta = NO_META, store: Store = localStorage): void {
  try {
    if (g.over) store.removeItem(SAVE_KEY);
    else store.setItem(SAVE_KEY, serialise(g, meta));
  } catch {
    // Private mode or storage full: play on, it just won't resume.
  }
}

export function clearSave(store: Store = localStorage): void {
  try {
    store.removeItem(SAVE_KEY);
  } catch {
    // nothing to do
  }
}
