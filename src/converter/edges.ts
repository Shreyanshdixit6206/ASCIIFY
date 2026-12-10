/**
 * Sobel 3x3 gradient convolution and directional edge glyph mapping.
 * Main exports: EdgeConfig, DEFAULT_EDGE_THRESHOLD, EDGE_GLYPHS, computeSobelEdgeMap.
 * Implements PROJECT.md Section 3 (Optional edges mode).
 */

export interface EdgeConfig {
  readonly enabled: boolean;
  readonly threshold?: number;
}

export const DEFAULT_EDGE_THRESHOLD = 100;
export const EDGE_GLYPHS = ['/', '\\', '|', '_', '-'] as const;

function sampleClamped(
  luminance: Float32Array,
  cols: number,
  rows: number,
  x: number,
  y: number,
): number {
  const cx = x < 0 ? 0 : x >= cols ? cols - 1 : x;
  const cy = y < 0 ? 0 : y >= rows ? rows - 1 : y;
  return luminance[cy * cols + cx] ?? 0;
}

/**
 * Maps a Sobel gradient vector (gx, gy) to a directional ASCII edge glyph (/ \ | _ -).
 */
export function gradientToEdgeGlyph(gx: number, gy: number): string {
  const absDeg = Math.abs((Math.atan2(gy, gx) * 180) / Math.PI);

  // Near-horizontal gradient => vertical edge
  if (absDeg <= 22.5 || absDeg >= 157.5) {
    return '|';
  }
  // Near-vertical gradient => horizontal edge (- top boundary, _ bottom boundary)
  if (absDeg >= 67.5 && absDeg <= 112.5) {
    return gy >= 0 ? '_' : '-';
  }
  // Diagonal edge: same sign (gx * gy > 0) => '/', opposite sign => '\'
  return gx * gy > 0 ? '/' : '\\';
}

/**
 * Computes a per-cell Sobel edge glyph override array (`null` when below threshold).
 */
export function computeSobelEdgeMap(
  luminance: Float32Array,
  cols: number,
  rows: number,
  threshold = DEFAULT_EDGE_THRESHOLD,
): ReadonlyArray<string | null> {
  const total = cols * rows;
  const result = new Array<string | null>(total).fill(null);

  if (cols < 3 || rows < 3) {
    return result;
  }

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const tl = sampleClamped(luminance, cols, rows, x - 1, y - 1);
      const tc = sampleClamped(luminance, cols, rows, x, y - 1);
      const tr = sampleClamped(luminance, cols, rows, x + 1, y - 1);
      const ml = sampleClamped(luminance, cols, rows, x - 1, y);
      const mr = sampleClamped(luminance, cols, rows, x + 1, y);
      const bl = sampleClamped(luminance, cols, rows, x - 1, y + 1);
      const bc = sampleClamped(luminance, cols, rows, x, y + 1);
      const br = sampleClamped(luminance, cols, rows, x + 1, y + 1);

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const magnitude = Math.hypot(gx, gy);

      if (magnitude >= threshold) {
        result[y * cols + x] = gradientToEdgeGlyph(gx, gy);
      }
    }
  }

  return result;
}
