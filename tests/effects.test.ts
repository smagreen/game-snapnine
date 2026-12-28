import { describe, expect, it } from 'vitest';
import { newGame, placeFromTray } from '../src/game/game';
import { pieceById } from '../src/game/pieces';
import { makeFragments, fragmentAt, FRAGMENT_MS } from '../src/render/fragments';
import { loadSettings, saveSettings, SETTINGS_KEY } from '../src/state/settings';
import { bannerLines } from '../src/ui/effects';
import { boardFrom } from './helpers';

const E = '.........';

function move(rows: string[], id: string, r: number, c: number, streak = 0) {
  const g = newGame(1);
  g.board = boardFrom(rows);
  g.tray = [pieceById(id)!, pieceById('line1:0')!, null];
  g.streak = streak;
  return placeFromTray(g, 0, r, c)!;
}

describe('banner lines', () => {
  it('shows nothing for a single clear outside a streak', () => {
    expect(bannerLines(move(['########.', E, E, E, E, E, E, E, '#........'], 'line1:0', 0, 8), false)).toEqual([]);
  });

  it('names combos, streaks, board clears and a new best', () => {
    const m = move(['...######', '###......', '###......', E, E, E, E, E, E], 'line3:0', 0, 0, 2);
    expect(bannerLines(m, true)).toEqual(['Board clear!', 'Combo ×2', 'Streak 3', 'New best!']);
  });
});

describe('fragments', () => {
  it('makes the asked number per cell, starting inside the cell, then falling and fading', () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const fs = makeFragments([{ r: 2, c: 3, delay: 0 }, { r: 4, c: 4, delay: 20 }], 3, rand);
    expect(fs).toHaveLength(6);
    for (const f of fs.slice(0, 3)) {
      expect(f.x).toBeGreaterThanOrEqual(3);
      expect(f.x).toBeLessThanOrEqual(4);
      const end = fragmentAt(f, FRAGMENT_MS);
      expect(end.alpha).toBe(0);
      expect(end.y).toBeGreaterThan(fragmentAt(f, 200).y); // falling by the end
    }
  });
});

describe('settings', () => {
  const store = (v: string | null) => ({ getItem: () => v, setItem: () => {} });

  it('defaults to sound on, and survives broken data', () => {
    expect(loadSettings(store(null))).toEqual({ sound: true, theme: 'lavender', mode: 'normal', keepColours: false });
    expect(loadSettings(store('{oops'))).toEqual({ sound: true, theme: 'lavender', mode: 'normal', keepColours: false });
    expect(loadSettings(store('{"sound":"yes"}'))).toEqual({ sound: true, theme: 'lavender', mode: 'normal', keepColours: false });
    expect(loadSettings(store('{"theme":"neon","mode":"hard"}'))).toEqual({ sound: true, theme: 'lavender', mode: 'normal', keepColours: false });
  });

  it('round-trips', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveSettings({ sound: false, theme: 'night', mode: 'daily', keepColours: true }, s);
    expect(m.has(SETTINGS_KEY)).toBe(true);
    expect(loadSettings(s)).toEqual({ sound: false, theme: 'night', mode: 'daily', keepColours: true });
  });
});
