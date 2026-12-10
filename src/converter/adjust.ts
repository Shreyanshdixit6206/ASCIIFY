/**
 * Tone adjustments (brightness, contrast, internal gamma, and inversion) for luminance values.
 * Main exports: AdjustmentOptions, clampByte, clampAdjustment, computeContrastFactor,
 *   adjustLuminanceValue, applyAdjustmentsInPlace.
 * Implements PROJECT.md Section 3 (Adjustments) and D-008.
 */

/** Tone adjustment parameters for the converter pipeline. */
export interface AdjustmentOptions {
  readonly brightness: number; // -100..100
  readonly contrast: number;   // -100..100
  readonly gamma?: number;     // Internal-only (> 0), defaults to 1.0 (D-008)
  readonly invert?: boolean;   // Optional direct luminance inversion
}

/** Clamps a numeric value to [0, 255]. */
export function clampByte(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 0;
  if (value >= 255) return 255;
  return value;
}

/** Clamps an adjustment slider value to [-100, 100]. */
export function clampAdjustment(value: number): number {
  if (Number.isNaN(value)) return 0;
  if (value < -100) return -100;
  if (value > 100) return 100;
  return value;
}

/** Computes the Canvas/GIMP contrast multiplier for contrast in [-100, 100]. */
export function computeContrastFactor(contrast: number): number {
  const scaled = clampAdjustment(contrast) * 2.55;
  return (259 * (scaled + 255)) / (255 * (259 - scaled));
}

/** Applies brightness, contrast, optional internal gamma, and optional inversion to a single luminance value. */
export function adjustLuminanceValue(luminance: number, options: AdjustmentOptions): number {
  const brightnessShift = clampAdjustment(options.brightness) * 2.55;
  const contrastFactor = computeContrastFactor(options.contrast);
  const gamma = options.gamma ?? 1.0;

  let adjusted = luminance + brightnessShift;
  adjusted = contrastFactor * (adjusted - 128) + 128;
  adjusted = clampByte(adjusted);

  if (Number.isFinite(gamma) && gamma > 0 && gamma !== 1.0) {
    adjusted = clampByte(255 * Math.pow(adjusted / 255, 1 / gamma));
  }

  if (options.invert === true) {
    adjusted = 255 - adjusted;
  }

  return adjusted;
}

/** Applies tone adjustments in-place across a luminance Float32Array. */
export function applyAdjustmentsInPlace(
  grid: Float32Array,
  options: AdjustmentOptions,
): Float32Array {
  const brightnessShift = clampAdjustment(options.brightness) * 2.55;
  const contrastFactor = computeContrastFactor(options.contrast);
  const gamma = options.gamma ?? 1.0;
  const useGamma = Number.isFinite(gamma) && gamma > 0 && gamma !== 1.0;
  const invGamma = useGamma ? 1 / gamma : 1.0;
  const invert = options.invert === true;

  const isIdentity =
    brightnessShift === 0 && contrastFactor === 1 && !useGamma && !invert;

  for (let i = 0; i < grid.length; i += 1) {
    const raw = grid[i] ?? 0;
    if (isIdentity) {
      grid[i] = clampByte(raw);
      continue;
    }

    let val = contrastFactor * (raw + brightnessShift - 128) + 128;
    val = clampByte(val);

    if (useGamma) {
      val = clampByte(255 * Math.pow(val / 255, invGamma));
    }

    if (invert) {
      val = 255 - val;
    }

    grid[i] = val;
  }

  return grid;
}
