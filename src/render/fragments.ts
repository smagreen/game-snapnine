// Small pieces thrown out of a cleared block (spec §6). Positions are worked
// out from time, so there is no per-frame state, and they are kept in cell
// units so a resize mid-burst doesn't throw them off.

export interface Fragment {
  /** Start, in cells from the board's top-left (a cell's centre is r + 0.5). */
  x: number;
  y: number;
  /** Velocity in cells per ms. */
  vx: number;
  vy: number;
  /** Size as a fraction of a cell. */
  size: number;
  rot: number;
  /** Spin in radians per ms. */
  vr: number;
  /** When it appears, in ms after the burst starts. */
  delay: number;
}

export const FRAGMENT_MS = 560;
/** Gravity, in cells per ms². */
export const GRAVITY = 2.8e-5;

export function makeFragments(cells: { r: number; c: number; delay: number }[], perCell = 3,
  rand: () => number = Math.random): Fragment[] {
  const out: Fragment[] = [];
  for (const { r, c, delay } of cells) {
    for (let k = 0; k < perCell; k++) {
      const angle = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.1; // mostly upwards
      const speed = 0.004 + rand() * 0.004;
      out.push({
        x: c + 0.5 + (rand() - 0.5) * 0.5,
        y: r + 0.5 + (rand() - 0.5) * 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 0.2 + rand() * 0.14,
        rot: rand() * Math.PI,
        vr: (rand() - 0.5) * 0.02,
        delay,
      });
    }
  }
  return out;
}

/** Where a fragment is `t` ms after it appeared. */
export function fragmentAt(f: Fragment, t: number): { x: number; y: number; rot: number; alpha: number } {
  const u = Math.min(1, Math.max(0, t / FRAGMENT_MS));
  return {
    x: f.x + f.vx * t,
    y: f.y + f.vy * t + 0.5 * GRAVITY * t * t,
    rot: f.rot + f.vr * t,
    alpha: 1 - u * u,
  };
}
