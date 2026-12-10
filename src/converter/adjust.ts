/**
 * Tone adjustments (brightness, contrast, internal gamma, and inversion) for luminance values.
 * Main exports: AdjustmentOptions, clampByte.
 * Implements PROJECT.md Section 3 (Adjustments) and D-008.
 */

/** Tone adjustment parameters for P1 converter. */
export interface AdjustmentOptions {
  readonly brightness: number;
  readonly contrast: number;
  readonly gamma?: number;
}

/** Clamps a numeric value to [0, 255]. */
export function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return value;
}

// TODO(P1-02): Implement brightness (-100..100), contrast (-100..100), and internal gamma adjustment.
