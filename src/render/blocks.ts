// Raised, bevelled block tiles and recessed board cells (spec §6).
// Each look is drawn once per size to an offscreen canvas, then stamped.
// The cache is cleared when the theme changes.

import { colors } from './themes';

export const PALETTE = [
  '#f2545b', // coral red
  '#ff9233', // orange
  '#ffc93c', // sunflower
  '#4cc96a', // green
  '#22b8b0', // teal
  '#3d9bff', // sky blue
  '#6a5cff', // indigo
  '#b055f0', // violet
  '#ff66a8', // pink
  '#9fd63a', // lime
  '#2fd0ee', // cyan
  '#e04fd0', // magenta
];
// Placed blocks all settle into one calm colour (Steve, after phase 1): the theme's `board`.

/** Mix a #rrggbb colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)));
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** How far the sprite reaches outside the cell on each side, in CSS px (room for the shadow). */
  pad: number;
}

const cache = new Map<string, Sprite>();

function makeCanvas(cssSize: number, dpr: number) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(cssSize * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  return { c, g };
}

/** A raised tile filling a cell of `size` CSS px. */
export function blockSprite(color: string, size: number, dpr: number): Sprite {
  const k = `b|${color}|${size}|${dpr}`;
  const hit = cache.get(k);
  if (hit) return hit;

  const pad = Math.ceil(size * 0.2);
  const { c, g } = makeCanvas(size + 2 * pad, dpr);
  g.translate(pad, pad);
  const inset = size * 0.045;
  const x = inset, y = inset, w = size - 2 * inset;
  const r = w * 0.2;

  // Shadow cast on the board, down and to the right.
  g.save();
  g.shadowColor = colors().blockShadow;
  g.shadowBlur = size * 0.12;
  g.shadowOffsetX = size * 0.03;
  g.shadowOffsetY = size * 0.07;
  g.fillStyle = shade(color, -0.4);
  roundRect(g, x, y, w, w, r);
  g.fill();
  g.restore();

  // Bevelled rim: lit from the top left.
  const rim = g.createLinearGradient(x, y, x + w, y + w);
  rim.addColorStop(0, shade(color, 0.55));
  rim.addColorStop(0.45, color);
  rim.addColorStop(1, shade(color, -0.38));
  g.fillStyle = rim;
  roundRect(g, x, y, w, w, r);
  g.fill();

  // Top face, slightly domed.
  const b = w * 0.13;
  const fx = x + b, fy = y + b * 0.85, fw = w - 2 * b, fh = w - 2 * b;
  const face = g.createLinearGradient(fx, fy, fx, fy + fh);
  face.addColorStop(0, shade(color, 0.22));
  face.addColorStop(0.55, color);
  face.addColorStop(1, shade(color, -0.1));
  g.fillStyle = face;
  roundRect(g, fx, fy, fw, fh, r * 0.65);
  g.fill();

  // Gloss highlight near the top-left corner.
  g.save();
  roundRect(g, fx, fy, fw, fh, r * 0.65);
  g.clip();
  const gloss = g.createRadialGradient(fx + fw * 0.28, fy + fh * 0.2, 0, fx + fw * 0.28, fy + fh * 0.2, fw * 0.75);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = gloss;
  g.fillRect(fx, fy, fw, fh);
  g.restore();

  // A crisp light edge along the top of the rim.
  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  g.lineWidth = Math.max(1, size * 0.025);
  g.beginPath();
  g.moveTo(x + r, y + g.lineWidth / 2);
  g.lineTo(x + w - r, y + g.lineWidth / 2);
  g.stroke();

  const s = { canvas: c, pad };
  cache.set(k, s);
  return s;
}

/** An empty board cell: a shallow recess. `alt` picks the other 3 × 3 box shade. */
export function cellSprite(alt: boolean, size: number, dpr: number): Sprite {
  const k = `c|${alt}|${size}|${dpr}`;
  const hit = cache.get(k);
  if (hit) return hit;

  const { c, g } = makeCanvas(size, dpr);
  const inset = size * 0.045;
  const x = inset, w = size - 2 * inset, r = w * 0.2;
  const t = colors();
  g.fillStyle = alt ? t.cellAlt : t.cell;
  roundRect(g, x, x, w, w, r);
  g.fill();
  // Inner shadow along the top and left, light catching the bottom edge.
  g.save();
  roundRect(g, x, x, w, w, r);
  g.clip();
  const top = g.createLinearGradient(0, x, 0, x + w);
  const shade = (a: number) => `rgba(${t.cellShade}, ${Math.min(1, a * t.cellShadeAlpha)})`;
  top.addColorStop(0, shade(0.22));
  top.addColorStop(0.3, shade(0));
  top.addColorStop(0.85, 'rgba(255, 255, 255, 0)');
  top.addColorStop(1, `rgba(255, 255, 255, ${t.cellLight})`);
  g.fillStyle = top;
  g.fillRect(x, x, w, w);
  const left = g.createLinearGradient(x, 0, x + w, 0);
  left.addColorStop(0, shade(0.12));
  left.addColorStop(0.25, shade(0));
  g.fillStyle = left;
  g.fillRect(x, x, w, w);
  g.restore();

  const s = { canvas: c, pad: 0 };
  cache.set(k, s);
  return s;
}

export function clearSpriteCache(): void {
  cache.clear();
}
