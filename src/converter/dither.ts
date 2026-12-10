/**
 * Floyd-Steinberg 2D luminance error-diffusion dithering.
 * Main exports: DitherConfig, floydSteinbergDither.
 * Implements PROJECT.md Section 3 (Optional dither mode).
 */
import { clampByte } from './adjust';

export interface DitherConfig {
  readonly enabled: boolean;
}

/**
 * Applies Floyd-Steinberg error diffusion across a luminance grid quantized to `levelCount`
 * ramp levels, returning a new Float32Array of quantized luminance values in [0, 255].
 */
export function floydSteinbergDither(
  luminance: Float32Array,
  cols: number,
  rows: number,
  levelCount: number,
): Float32Array {
  const work = new Float32Array(luminance);
  if (cols <= 0 || rows <= 0 || levelCount < 2) {
    return work;
  }

  const maxIndex = levelCount - 1;

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      const oldVal = clampByte(work[idx] ?? 0);
      const bucket = Math.min(maxIndex, Math.round((oldVal / 255) * maxIndex));
      const quantized = (bucket / maxIndex) * 255;
      work[idx] = quantized;

      const err = oldVal - quantized;
      if (err === 0) continue;

      if (x + 1 < cols) {
        work[idx + 1] = (work[idx + 1] ?? 0) + err * (7 / 16);
      }
      if (y + 1 < rows) {
        const nextRow = (y + 1) * cols;
        if (x - 1 >= 0) {
          work[nextRow + x - 1] = (work[nextRow + x - 1] ?? 0) + err * (3 / 16);
        }
        work[nextRow + x] = (work[nextRow + x] ?? 0) + err * (5 / 16);
        if (x + 1 < cols) {
          work[nextRow + x + 1] = (work[nextRow + x + 1] ?? 0) + err * (1 / 16);
        }
      }
    }
  }

  return work;
}
