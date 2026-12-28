// Settings kept on the device under their own key, so a broken game save never loses them (spec §7).

import { MODES, type Mode } from './bests';
import { DEFAULT_THEME, THEME_IDS } from '../render/themes';

export interface Settings {
  sound: boolean;
  /** Colour theme id (spec §6.1). */
  theme: string;
  /** The mode last played, opened again next time. */
  mode: Mode;
  /** Placed blocks keep their piece's colour (players asked for it, after phase 4). */
  keepColours: boolean;
}

export const SETTINGS_KEY = 'snapnine.settings.v1';
const DEFAULTS: Settings = { sound: true, theme: DEFAULT_THEME, mode: 'normal', keepColours: false };

export function loadSettings(store: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const raw = JSON.parse(store.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    return {
      sound: typeof raw?.sound === 'boolean' ? raw.sound : DEFAULTS.sound,
      theme: THEME_IDS.includes(raw?.theme as string) ? raw!.theme! : DEFAULTS.theme,
      mode: MODES.includes(raw?.mode as Mode) ? raw!.mode! : DEFAULTS.mode,
      keepColours: typeof raw?.keepColours === 'boolean' ? raw.keepColours : DEFAULTS.keepColours,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Private mode or storage full: the setting just won't be remembered.
  }
}
