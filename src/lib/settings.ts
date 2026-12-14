import { createStore } from './store';

export interface Settings {
  includeSubfolders: boolean;
  /** ms of no input before the info overlay fades; 0 = never fade */
  overlayDelay: number;
  overlayOn: boolean;
  filmstrip: boolean;
  /** keep the zoom on when moving to the next photo (great for bursts) */
  zoomSticky: boolean;
  rumble: boolean;
  hintSeen: boolean;
  welcomeSeen: boolean;
}

const DEFAULTS: Settings = {
  includeSubfolders: false,
  overlayDelay: 2500,
  overlayOn: true,
  filmstrip: false,
  zoomSticky: true,
  rumble: true,
  hintSeen: false,
  welcomeSeen: false,
};

const KEY = 'cull.settings.v1';

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export const settings = createStore<Settings>(load());
settings.subscribe(() => localStorage.setItem(KEY, JSON.stringify(settings.get())));

export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) =>
  settings.set((s) => ({ ...s, [k]: v }));
