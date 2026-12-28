import type { Page } from '@playwright/test';

export type Pt = { x: number; y: number };

export const hook = <T>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([f, a]) => ((window as any).__snapnine[f as string] as (...x: unknown[]) => T)(...(a as unknown[])), [fn, args] as const);

export const state = (page: Page) => hook<{
  board: string[]; tray: (string | null)[]; score: number; streak: number;
  over: boolean; overShown: boolean; best: number; dragging: boolean; sound: boolean; banner: string | null;
  mode: 'normal' | 'easy' | 'daily'; day: string | null; theme: string | null; modeLabel: string; keepColours: boolean;
}>(page, 'state');

/** Mouse drag from one page point to another. */
export async function mouseDrag(page: Page, from: Pt, to: Pt): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.waitForTimeout(150); // let the lift animation finish
  await page.mouse.up();
}

/**
 * A finger drag, sent as touch-type pointer events (Playwright can't move a
 * real touch point). `hold` keeps the finger down so a screenshot can be taken.
 */
export async function touchDrag(page: Page, from: Pt, to: Pt, hold = false): Promise<void> {
  const send = (type: string, p: Pt) => page.evaluate(([t, x, y]) => {
    const c = document.getElementById('board')!;
    c.dispatchEvent(new PointerEvent(t as string, {
      pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x as number, clientY: y as number,
      bubbles: true, cancelable: true, buttons: t === 'pointerup' ? 0 : 1,
    }));
  }, [type, p.x, p.y] as const);
  await send('pointerdown', from);
  for (let i = 1; i <= 8; i++) {
    await send('pointermove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  if (!hold) await send('pointerup', to);
}

export const touchUp = (page: Page, p: Pt) => page.evaluate(([x, y]) => {
  document.getElementById('board')!.dispatchEvent(new PointerEvent('pointerup', {
    pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true,
  }));
}, [p.x, p.y] as const);
