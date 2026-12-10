/**
 * Pure RGBA alpha compositing and Rec. 709 luminance computation.
 * Main exports: RgbColor, computeRec709Luminance.
 * Implements PROJECT.md Section 3 (Conversion algorithm).
 */

/** RGB color tuple (0-255 per channel). */
export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

// TODO(P1-01): Composite RGBA pixels onto active terminal surface background and extract luminance grid.
export function computeRec709Luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
