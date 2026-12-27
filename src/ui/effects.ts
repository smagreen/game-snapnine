// Text effects over the board: the "+N" pop, the combo / streak banner,
// and the score counting up (spec §5). Plain HTML over the canvas, so the
// text stays crisp.

import type { MoveResult } from '../game/game';
import { STREAK_START } from '../game/scoring';

/** The banner lines for a move, most exciting first. Pure, so it can be tested. */
export function bannerLines(m: MoveResult, newBest: boolean): string[] {
  const lines: string[] = [];
  const n = m.clears.rows.length + m.clears.cols.length + m.clears.boxes.length;
  if (m.points.boardClear) lines.push('Board clear!');
  if (n >= 2) lines.push(`Combo ×${n}`);
  if (m.streak >= STREAK_START && n > 0) lines.push(`Streak ${m.streak}`);
  if (newBest) lines.push('New best!');
  return lines;
}

/** Shows "+N" rising from a point in the stage (CSS px). */
export function popPoints(stage: HTMLElement, x: number, y: number, points: number, big: boolean): void {
  const el = document.createElement('div');
  el.className = big ? 'pop big' : 'pop';
  el.textContent = `+${points}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.setAttribute('aria-hidden', 'true');
  stage.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), 2000); // in case animations are off
}

let bannerTimer = 0;

/** Shows a short banner centred on a point in the stage. */
export function showBanner(stage: HTMLElement, x: number, y: number, lines: string[]): void {
  stage.querySelector('.banner')?.remove();
  clearTimeout(bannerTimer);
  if (!lines.length) return;
  const el = document.createElement('div');
  el.className = 'banner';
  el.setAttribute('role', 'status');
  lines.forEach((text, i) => {
    const line = document.createElement('span');
    line.textContent = text;
    if (i === 0) line.className = 'lead';
    el.appendChild(line);
  });
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  stage.appendChild(el);
  bannerTimer = window.setTimeout(() => el.remove(), 1400);
}

/** Counts a number up to its target. */
export class CountUp {
  private shown = 0;
  private from = 0;
  private to = 0;
  private start = 0;
  private raf = 0;

  constructor(private el: HTMLElement, private onChange: (shown: number) => void = () => {}) {}

  set(value: number, animate: boolean): void {
    if (!animate || value <= this.shown) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.shown = this.to = value;
      this.render();
      return;
    }
    this.from = this.shown;
    this.to = value;
    this.start = performance.now();
    this.el.classList.remove('bump');
    void this.el.offsetWidth; // restart the bump animation
    this.el.classList.add('bump');
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const t = Math.min(1, (now - this.start) / 450);
    this.shown = Math.round(this.from + (this.to - this.from) * (1 - (1 - t) ** 3));
    this.render();
    this.raf = t < 1 ? requestAnimationFrame(this.tick) : 0;
  };

  private render(): void {
    this.el.textContent = String(this.shown);
    this.onChange(this.shown);
  }
}
