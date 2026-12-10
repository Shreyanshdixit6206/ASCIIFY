/**
 * Pure RGBA alpha compositing and Rec. 709 luminance computation.
 * Main exports: RgbColor, DARK_SURFACE_BG, LIGHT_SURFACE_BG, getSurfaceBackground,
 *   compositePixelOntoBackground, computeRec709Luminance, extractLuminanceGrid.
 * Implements PROJECT.md Section 3 (Conversion algorithm) and D-002.
 */

/** RGB color tuple (0-255 per channel). */
export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Dark terminal surface color (#141416). */
export const DARK_SURFACE_BG: RgbColor = { r: 20, g: 20, b: 22 };

/** Light terminal surface color (#FFFFFF). */
export const LIGHT_SURFACE_BG: RgbColor = { r: 255, g: 255, b: 255 };

/** Returns the terminal surface RGB background color for the active theme. */
export function getSurfaceBackground(theme: 'dark' | 'light'): RgbColor {
  return theme === 'light' ? LIGHT_SURFACE_BG : DARK_SURFACE_BG;
}

/** Composites an RGBA pixel onto an opaque RGB background color. */
export function compositePixelOntoBackground(
  r: number,
  g: number,
  b: number,
  a: number,
  background: RgbColor,
): RgbColor {
  if (a >= 255) {
    return { r, g, b };
  }
  if (a <= 0) {
    return { r: background.r, g: background.g, b: background.b };
  }
  const invAlpha = 255 - a;
  return {
    r: (r * a + background.r * invAlpha) / 255,
    g: (g * a + background.g * invAlpha) / 255,
    b: (b * a + background.b * invAlpha) / 255,
  };
}

/** Computes Rec. 709 relative luminance in [0, 255]. */
export function computeRec709Luminance(r: number, g: number, b: number): number {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum < 0) return 0;
  if (lum > 255) return 255;
  return lum;
}

/**
 * Extracts a per-pixel luminance Float32Array from RGBA pixel data after compositing
 * transparent pixels onto the active terminal surface background.
 * Optionally writes rounded composited RGB triples into `outColors`.
 */
export function extractLuminanceGrid(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  background: RgbColor,
  outColors?: Uint8ClampedArray,
): Float32Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`Invalid image dimensions: ${width}x${height}`);
  }

  const pixelCount = width * height;
  if (rgba.length < pixelCount * 4) {
    throw new RangeError(
      `RGBA buffer too small: expected at least ${pixelCount * 4} bytes, got ${rgba.length}`,
    );
  }
  if (outColors !== undefined && outColors.length < pixelCount * 3) {
    throw new RangeError(
      `Output RGB buffer too small: expected at least ${pixelCount * 3} bytes, got ${outColors.length}`,
    );
  }

  const luminance = new Float32Array(pixelCount);

  for (let i = 0; i < pixelCount; i += 1) {
    const rgbaIdx = i * 4;
    const rawR = rgba[rgbaIdx] ?? 0;
    const rawG = rgba[rgbaIdx + 1] ?? 0;
    const rawB = rgba[rgbaIdx + 2] ?? 0;
    const rawA = rgba[rgbaIdx + 3] ?? 255;

    let compR = rawR;
    let compG = rawG;
    let compB = rawB;

    if (rawA <= 0) {
      compR = background.r;
      compG = background.g;
      compB = background.b;
    } else if (rawA < 255) {
      const invAlpha = 255 - rawA;
      compR = (rawR * rawA + background.r * invAlpha) / 255;
      compG = (rawG * rawA + background.g * invAlpha) / 255;
      compB = (rawB * rawA + background.b * invAlpha) / 255;
    }

    if (outColors !== undefined) {
      const rgbIdx = i * 3;
      outColors[rgbIdx] = Math.round(compR);
      outColors[rgbIdx + 1] = Math.round(compG);
      outColors[rgbIdx + 2] = Math.round(compB);
    }

    luminance[i] = computeRec709Luminance(compR, compG, compB);
  }

  return luminance;
}
