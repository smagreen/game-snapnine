// Settings kept on the device under their own key, so a broken game save never loses them (spec §7).

export interface Settings {
  sound: boolean;
}

export const SETTINGS_KEY = 'snapnine.settings.v1';
const DEFAULTS: Settings = { sound: true };

export function loadSettings(store: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const raw = JSON.parse(store.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    return { sound: typeof raw?.sound === 'boolean' ? raw.sound : DEFAULTS.sound };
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
