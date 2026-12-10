/**
 * Pure ImageData-to-ASCII conversion orchestrator (dimensions, tone, modes, ramp mapping).
 * Main exports: ThemeMode, ConversionSettings, ConversionResult.
 * Implements PROJECT.md Section 3 (Conversion algorithm).
 */
import type { RampId } from './ramps';
import type { RgbColor } from './luminance';

export type ThemeMode = 'dark' | 'light';

export interface ConversionSettings {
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
  readonly background: RgbColor;
}

export interface ConversionResult {
  readonly text: string;
  readonly cols: number;
  readonly rows: number;
  readonly colors?: Uint8ClampedArray;
}

// TODO(P1-04): Implement computeTargetDimensions (0.5 aspect, max 300 rows) and convertImageData().
// TODO(P6-03): Populate transferable per-cell RGB Uint8ClampedArray when color mode is enabled.
