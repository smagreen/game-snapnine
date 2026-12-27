import { describe, expect, it } from 'vitest';
import { computeLayout, MAX_CELL, type Rect } from '../src/render/layout';

const within = (r: Rect, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w + 0.01 && r.y + r.h <= h + 0.01;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Stage sizes (the screen less the header) for a small phone, an iPhone, an iPad both ways, and desktops.
const SIZES: [string, number, number][] = [
  ['small phone', 320, 480], ['iPhone', 393, 740], ['iPad upright', 834, 1100],
  ['iPad landscape', 1194, 760], ['laptop', 1280, 640], ['big desktop', 2560, 1300],
];

describe('layout (spec §6)', () => {
  for (const [name, w, h] of SIZES) {
    it(`fits the board and tray on a ${name}`, () => {
      const L = computeLayout(w, h);
      expect(within(L.frame, w, h)).toBe(true);
      for (const s of L.slots) {
        expect(within(s, w, h)).toBe(true);
        expect(overlap(s, L.frame)).toBe(false);
      }
      expect(L.cell).toBeLessThanOrEqual(MAX_CELL);
      // Room for the largest piece (3 × 3) in each slot.
      for (const s of L.slots) expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(3 * L.trayCell);
      expect(L.content.w).toBeGreaterThanOrEqual(L.frame.w);
    });
  }

  it('puts the tray under the board on a phone and beside it on a wide screen', () => {
    expect(computeLayout(393, 740).side).toBe(false);
    expect(computeLayout(1280, 640).side).toBe(true);
  });

  it('uses the width on a phone', () => {
    expect(computeLayout(393, 740).frame.w).toBeGreaterThan(393 - 40);
  });
});
