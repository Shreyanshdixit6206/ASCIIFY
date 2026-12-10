/**
 * Typed application settings store with viewport defaults, clamping, and localStorage persistence.
 * Main exports: STORAGE_KEY, AppSettings, SettingsStore, getDefaultCols, createDefaultSettings,
 *   sanitizeSettings, createSettingsStore.
 * Implements PROJECT.md Sections 2 & 4 and D-004.
 */
import { clampAdjustment } from './converter/adjust';
import { MAX_COLS, MIN_COLS, type ThemeMode } from './converter/convert';
import { RAMPS, type RampId } from './converter/ramps';

export const STORAGE_KEY = 'asciify:settings:v1';

export interface AppSettings {
  readonly cols: number;
  readonly rampId: RampId;
  readonly customRamp: string;
  readonly contrast: number;
  readonly brightness: number;
  readonly invert: boolean;
  readonly color: boolean;
  readonly edges: boolean;
  readonly dither: boolean;
  readonly theme: ThemeMode;
}

export type SettingsListener = (next: AppSettings, prev: AppSettings) => void;

export interface SettingsStore {
  get: () => AppSettings;
  update: (patch: Partial<AppSettings>) => AppSettings;
  reset: () => AppSettings;
  subscribe: (listener: SettingsListener) => () => void;
}

const VALID_RAMP_IDS = new Set<string>([...Object.keys(RAMPS), 'custom']);

/** Returns default columns based on viewport width (<640px defaults to 100 per D-004). */
export function getDefaultCols(viewportWidth: number): number {
  return viewportWidth < 640 ? 100 : 120;
}

/** Creates initial default application settings. */
export function createDefaultSettings(
  viewportWidth = 1024,
  theme: ThemeMode = 'dark',
): AppSettings {
  return {
    cols: getDefaultCols(viewportWidth),
    rampId: 'standard',
    customRamp: '@#+-:. ',
    contrast: 0,
    brightness: 0,
    invert: false,
    color: false,
    edges: false,
    dither: false,
    theme,
  };
}

function clampCols(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.min(MAX_COLS, Math.max(MIN_COLS, value)));
}

/** Validates and clamps arbitrary parsed settings data into safe AppSettings bounds. */
export function sanitizeSettings(
  raw: unknown,
  viewportWidth = 1024,
  defaultTheme: ThemeMode = 'dark',
): AppSettings {
  const defaults = createDefaultSettings(viewportWidth, defaultTheme);
  if (typeof raw !== 'object' || raw === null) {
    return defaults;
  }

  const record = raw as Record<string, unknown>;
  const rampId =
    typeof record.rampId === 'string' && VALID_RAMP_IDS.has(record.rampId)
      ? (record.rampId as RampId)
      : defaults.rampId;

  const customRamp =
    typeof record.customRamp === 'string' ? record.customRamp : defaults.customRamp;

  const contrast =
    typeof record.contrast === 'number' && Number.isFinite(record.contrast)
      ? Math.round(clampAdjustment(record.contrast))
      : defaults.contrast;

  const brightness =
    typeof record.brightness === 'number' && Number.isFinite(record.brightness)
      ? Math.round(clampAdjustment(record.brightness))
      : defaults.brightness;

  const theme: ThemeMode =
    record.theme === 'light' || record.theme === 'dark' ? record.theme : defaults.theme;

  return {
    cols: clampCols(record.cols, defaults.cols),
    rampId,
    customRamp,
    contrast,
    brightness,
    invert: typeof record.invert === 'boolean' ? record.invert : defaults.invert,
    color: typeof record.color === 'boolean' ? record.color : defaults.color,
    edges: typeof record.edges === 'boolean' ? record.edges : defaults.edges,
    dither: typeof record.dither === 'boolean' ? record.dither : defaults.dither,
    theme,
  };
}

function readStoredSettings(
  storage: Pick<Storage, 'getItem'> | null,
  viewportWidth: number,
  defaultTheme: ThemeMode,
): AppSettings {
  if (!storage) {
    return createDefaultSettings(viewportWidth, defaultTheme);
  }
  try {
    const rawJson = storage.getItem(STORAGE_KEY);
    if (!rawJson) {
      return createDefaultSettings(viewportWidth, defaultTheme);
    }
    const parsed: unknown = JSON.parse(rawJson);
    return sanitizeSettings(parsed, viewportWidth, defaultTheme);
  } catch {
    return createDefaultSettings(viewportWidth, defaultTheme);
  }
}

function writeStoredSettings(
  storage: Pick<Storage, 'setItem'> | null,
  settings: AppSettings,
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or private-mode storage errors silently.
  }
}

/** Returns system color scheme preference ('light' or 'dark', defaulting to 'dark'). */
export function getPreferredTheme(): ThemeMode {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

/** Creates a reactive settings store backed by localStorage. */
export function createSettingsStore(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024,
  defaultTheme: ThemeMode = getPreferredTheme(),
): SettingsStore {
  let current = readStoredSettings(storage, viewportWidth, defaultTheme);
  const listeners = new Set<SettingsListener>();

  function emit(next: AppSettings, prev: AppSettings): void {
    writeStoredSettings(storage, next);
    for (const listener of listeners) {
      listener(next, prev);
    }
  }

  return {
    get: () => current,
    update: (patch) => {
      const prev = current;
      const next = sanitizeSettings({ ...prev, ...patch }, viewportWidth, prev.theme);
      current = next;
      emit(next, prev);
      return next;
    },
    reset: () => {
      const prev = current;
      const next = createDefaultSettings(viewportWidth, prev.theme);
      current = next;
      emit(next, prev);
      return next;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
