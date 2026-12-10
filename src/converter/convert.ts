/**
 * Pure ImageData-to-ASCII conversion orchestrator (dimensions, downscale, tone, modes, ramp mapping).
 * Main exports: ThemeMode, ImagePixelSource, TargetDimensions, ConversionSettings, ConversionResult,
 *   MIN_COLS, MAX_COLS, MAX_LIVE_COLS, MAX_ROWS, computeTargetDimensions, downsampleRgba,
 *   convertGridToAscii, convertImageData.
 * Implements PROJECT.md Section 3 (Conversion algorithm) and D-001 / D-002 / D-008.
 */
import { applyAdjustmentsInPlace } from './adjust';
import { floydSteinbergDither } from './dither';
import { computeSobelEdgeMap } from './edges';
import {
  extractLuminanceGrid,
  getSurfaceBackground,
  type RgbColor,
} from './luminance';
import {
  getOrderedRampChars,
  mapLuminanceToChar,
  type RampId,
} from './ramps';

export type ThemeMode = 'dark' | 'light';

export const MIN_COLS = 40;
export const MAX_COLS = 300;
export const MAX_LIVE_COLS = 160;
export const MAX_ROWS = 300;
export const CHAR_ASPECT_RATIO = 0.5;

/** Minimal pixel buffer interface matching browser ImageData without DOM dependency. */
export interface ImagePixelSource {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface TargetDimensions {
  readonly cols: number;
  readonly rows: number;
}

export interface ConversionSettings {
  readonly cols: number;
  readonly rampId: RampId;
  readonly customRamp: string;
  readonly contrast: number;
  readonly brightness: number;
  readonly gamma?: number;
  readonly invert: boolean;
  readonly color: boolean;
  readonly edges: boolean;
  readonly dither: boolean;
  readonly theme: ThemeMode;
  readonly background?: RgbColor;
}

export interface ConversionResult {
  readonly text: string;
  readonly cols: number;
  readonly rows: number;
  readonly colors?: Uint8ClampedArray;
}

/**
 * Computes aspect-corrected ASCII grid dimensions (`rows = round(cols * (srcH / srcW) * 0.5)`),
 * clamping `cols` to [MIN_COLS, maxCols] and capping `rows` at MAX_ROWS (300).
 */
export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  requestedCols: number,
  maxCols = MAX_COLS,
): TargetDimensions {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    throw new RangeError(`Invalid source dimensions: ${srcWidth}x${srcHeight}`);
  }
  const upperCols = Math.max(MIN_COLS, Math.floor(maxCols));
  const safeRequested = Number.isFinite(requestedCols) ? requestedCols : MIN_COLS;
  const cols = Math.round(Math.min(upperCols, Math.max(MIN_COLS, safeRequested)));
  const rawRows = Math.round(cols * (srcHeight / srcWidth) * CHAR_ASPECT_RATIO);
  const rows = Math.min(MAX_ROWS, Math.max(1, rawRows));
  return { cols, rows };
}

/**
 * Pure box-area downsampler (returns `source` untouched when dimensions already match).
 */
export function downsampleRgba(
  source: ImagePixelSource,
  targetWidth: number,
  targetHeight: number,
): ImagePixelSource {
  if (
    !Number.isInteger(targetWidth) ||
    !Number.isInteger(targetHeight) ||
    targetWidth <= 0 ||
    targetHeight <= 0
  ) {
    throw new RangeError(`Invalid target dimensions: ${targetWidth}x${targetHeight}`);
  }
  if (source.data.length < source.width * source.height * 4) {
    throw new RangeError(
      `Source buffer too small: expected at least ${source.width * source.height * 4} bytes, got ${source.data.length}`,
    );
  }
  if (source.width === targetWidth && source.height === targetHeight) {
    return source;
  }

  const out = new Uint8ClampedArray(targetWidth * targetHeight * 4);
  const scaleX = source.width / targetWidth;
  const scaleY = source.height / targetHeight;

  for (let ty = 0; ty < targetHeight; ty += 1) {
    const syStart = Math.min(source.height - 1, Math.floor(ty * scaleY));
    const syEnd = Math.min(source.height, Math.max(syStart + 1, Math.ceil((ty + 1) * scaleY)));

    for (let tx = 0; tx < targetWidth; tx += 1) {
      const sxStart = Math.min(source.width - 1, Math.floor(tx * scaleX));
      const sxEnd = Math.min(source.width, Math.max(sxStart + 1, Math.ceil((tx + 1) * scaleX)));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let count = 0;

      for (let sy = syStart; sy < syEnd; sy += 1) {
        const rowOffset = sy * source.width;
        for (let sx = sxStart; sx < sxEnd; sx += 1) {
          const idx = (rowOffset + sx) * 4;
          sumR += source.data[idx] ?? 0;
          sumG += source.data[idx + 1] ?? 0;
          sumB += source.data[idx + 2] ?? 0;
          sumA += source.data[idx + 3] ?? 255;
          count += 1;
        }
      }

      const outIdx = (ty * targetWidth + tx) * 4;
      out[outIdx] = Math.round(sumR / count);
      out[outIdx + 1] = Math.round(sumG / count);
      out[outIdx + 2] = Math.round(sumB / count);
      out[outIdx + 3] = Math.round(sumA / count);
    }
  }

  return { width: targetWidth, height: targetHeight, data: out };
}

/**
 * Converts an already-sized cell pixel grid (`cols x rows`) directly to ASCII text
 * and optional per-cell RGB colors.
 */
export function convertGridToAscii(
  cellGrid: ImagePixelSource,
  settings: Omit<ConversionSettings, 'cols'>,
): ConversionResult {
  const { width: cols, height: rows, data } = cellGrid;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) {
    throw new RangeError(`Invalid grid dimensions: ${cols}x${rows}`);
  }
  if (data.length < cols * rows * 4) {
    throw new RangeError(
      `Grid buffer too small: expected at least ${cols * rows * 4} bytes, got ${data.length}`,
    );
  }

  const background = settings.background ?? getSurfaceBackground(settings.theme);
  const colors = settings.color ? new Uint8ClampedArray(cols * rows * 3) : undefined;
  let luminance = extractLuminanceGrid(data, cols, rows, background, colors);

  applyAdjustmentsInPlace(luminance, {
    brightness: settings.brightness,
    contrast: settings.contrast,
    gamma: settings.gamma,
  });

  const edgeMap = settings.edges ? computeSobelEdgeMap(luminance, cols, rows) : null;
  const orderedChars = getOrderedRampChars(
    settings.rampId,
    settings.customRamp,
    settings.theme,
    settings.invert,
  );

  if (settings.dither) {
    luminance = floydSteinbergDither(luminance, cols, rows, orderedChars.length);
  }

  const lines: string[] = new Array<string>(rows);
  for (let y = 0; y < rows; y += 1) {
    const rowStart = y * cols;
    let line = '';
    for (let x = 0; x < cols; x += 1) {
      const idx = rowStart + x;
      const edgeGlyph = edgeMap?.[idx];
      if (edgeGlyph) {
        line += edgeGlyph;
      } else {
        line += mapLuminanceToChar(luminance[idx] ?? 0, orderedChars);
      }
    }
    lines[y] = line;
  }

  return colors !== undefined
    ? { text: lines.join('\n'), cols, rows, colors }
    : { text: lines.join('\n'), cols, rows };
}

/**
 * Full pure conversion pipeline: computes aspect-corrected dimensions, downsamples if needed,
 * composites transparent pixels onto terminal surface, adjusts tone, applies optional modes,
 * and maps to ASCII characters.
 */
export function convertImageData(
  source: ImagePixelSource,
  settings: ConversionSettings,
): ConversionResult {
  const { cols, rows } = computeTargetDimensions(source.width, source.height, settings.cols);
  const grid = downsampleRgba(source, cols, rows);
  return convertGridToAscii(grid, settings);
}
