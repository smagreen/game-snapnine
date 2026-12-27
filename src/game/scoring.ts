// Points for one placement (spec §5).

export interface Points {
  place: number;
  clear: number;
  combo: number;
  streak: number;
  boardClear: number;
  total: number;
}

export interface MoveFacts {
  /** Blocks in the piece placed. */
  blocks: number;
  /** Blocks cleared, each counted once. */
  cleared: number;
  /** Rows + columns + boxes cleared by this placement. */
  clears: number;
  /** Clearing placements in a row, including this one (0 if it cleared nothing). */
  streak: number;
  /** The board is empty after the clear. */
  boardCleared: boolean;
}

export const STREAK_START = 3;

export function score(m: MoveFacts): Points {
  const place = m.blocks;
  const clear = 2 * m.cleared;
  const combo = m.clears >= 2 ? 20 * (m.clears - 1) : 0;
  const streak = m.clears > 0 && m.streak >= STREAK_START ? 10 * m.streak : 0;
  const boardClear = m.clears > 0 && m.boardCleared ? 100 : 0;
  return { place, clear, combo, streak, boardClear, total: place + clear + combo + streak + boardClear };
}
