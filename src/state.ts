/**
 * Typed application settings store with viewport defaults and localStorage persistence.
 * Main exports: AppSettings, getDefaultCols, createDefaultSettings.
 * Implements PROJECT.md Sections 2 & 4 and D-004.
 */
import type { RampId } from './converter/ramps';
import type { ThemeMode } from './converter/convert';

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

/** Returns default columns based on viewport width (<640px defaults to 100). */
export function getDefaultCols(viewportWidth: number): number {
  return viewportWidth < 640 ? 100 : 120;
}

/** Creates initial P0 application settings. */
export function createDefaultSettings(viewportWidth = 1024): AppSettings {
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
    theme: 'dark',
  };
}

// TODO(P3-01): Add bounds clamping, subscription notifications, and localStorage persistence.
// TODO(P5-03): Initialize theme from prefers-color-scheme when no stored preference exists.
