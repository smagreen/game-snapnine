// Best scores, one per mode, each under a key of its own (spec §7).
// Normal keeps the key it has always had. The daily challenge keeps a best
// per day, for the last DAYS_KEPT days.

export type Mode = 'normal' | 'easy' | 'daily';
export const MODES: Mode[] = ['normal', 'easy', 'daily'];

export const BEST_KEYS = { normal: 'snapnine.best.v1', easy: 'snapnine.best.easy.v1' } as const;
export const DAILY_BEST_KEY = 'snapnine.daily.v1';
const DAYS_KEPT = 60;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const score = (n: unknown): number => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
};

function dailyBests(store: Store): Record<string, number> {
  try {
    const raw = JSON.parse(store.getItem(DAILY_BEST_KEY) ?? 'null') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, score(v)]).filter(([, v]) => v));
  } catch {
    return {};
  }
}

export function loadBest(mode: Mode, day: string | null, store: Store = localStorage): number {
  try {
    if (mode === 'daily') return day ? dailyBests(store)[day] ?? 0 : 0;
    return score(store.getItem(BEST_KEYS[mode]));
  } catch {
    return 0;
  }
}

export function storeBest(mode: Mode, day: string | null, best: number, store: Store = localStorage): void {
  try {
    if (mode !== 'daily') {
      store.setItem(BEST_KEYS[mode], String(best));
      return;
    }
    if (!day) return;
    const all = dailyBests(store);
    all[day] = best;
    const kept = Object.keys(all).sort().slice(-DAYS_KEPT);
    store.setItem(DAILY_BEST_KEY, JSON.stringify(Object.fromEntries(kept.map((k) => [k, all[k]]))));
  } catch {
    // private mode: the best just isn't kept
  }
}
