import { describe, expect, it } from 'vitest';
import {
  MAX_COLS,
  MAX_LIVE_COLS,
  MAX_ROWS,
  MIN_COLS,
  computeTargetDimensions,
  convertGridToAscii,
  convertImageData,
  downsampleRgba,
  type ConversionSettings,
  type ImagePixelSource,
} from '../../src/converter/convert';
import { RAMPS, resolveRamp, type RampId } from '../../src/converter/ramps';

function makeSolidImage(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): ImagePixelSource {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = a;
  }
  return { width, height, data };
}

function baseSettings(overrides: Partial<ConversionSettings> = {}): ConversionSettings {
  return {
    cols: 40,
    rampId: 'standard',
    customRamp: '@#+-:. ',
    contrast: 0,
    brightness: 0,
    invert: false,
    color: false,
    edges: false,
    dither: false,
    theme: 'dark',
    ...overrides,
  };
}

describe('convert', () => {
  it('computes aspect-corrected dimensions with 0.5 factor and 300-row cap', () => {
    // Landscape 1600x800 at 120 cols -> 120 * 0.5 * 0.5 = 30 rows
    expect(computeTargetDimensions(1600, 800, 120)).toEqual({ cols: 120, rows: 30 });

    // Portrait 800x1600 at 120 cols -> 120 * 2.0 * 0.5 = 120 rows
    expect(computeTargetDimensions(800, 1600, 120)).toEqual({ cols: 120, rows: 120 });

    // Extremely tall image 100x5000 at 100 cols -> capped at 300 rows
    expect(computeTargetDimensions(100, 5000, 100)).toEqual({ cols: 100, rows: MAX_ROWS });

    // Clamps columns to [40, 300] (or 160 for live)
    expect(computeTargetDimensions(100, 100, 10)).toEqual({ cols: MIN_COLS, rows: 20 });
    expect(computeTargetDimensions(100, 100, 999)).toEqual({ cols: MAX_COLS, rows: 150 });
    expect(computeTargetDimensions(100, 100, 200, MAX_LIVE_COLS)).toEqual({
      cols: MAX_LIVE_COLS,
      rows: 80,
    });

    expect(() => computeTargetDimensions(0, 100, 80)).toThrow(RangeError);
    expect(() => computeTargetDimensions(100, -5, 80)).toThrow(RangeError);
  });

  it('maps black -> spaces and white -> densest char on dark theme (D-001)', () => {
    const black = makeSolidImage(4, 2, 0, 0, 0);
    const white = makeSolidImage(4, 2, 255, 255, 255);

    const blackDark = convertGridToAscii(black, baseSettings({ theme: 'dark', invert: false }));
    expect(blackDark.text).toBe('    \n    ');

    const whiteDark = convertGridToAscii(white, baseSettings({ theme: 'dark', invert: false }));
    expect(whiteDark.text).toBe('@@@@\n@@@@');
  });

  it('flips polarity automatically for light theme and invert toggle', () => {
    const black = makeSolidImage(3, 1, 0, 0, 0);
    const white = makeSolidImage(3, 1, 255, 255, 255);

    expect(convertGridToAscii(black, baseSettings({ theme: 'light', invert: false })).text).toBe('@@@');
    expect(convertGridToAscii(white, baseSettings({ theme: 'light', invert: false })).text).toBe('   ');

    // Invert flips polarity on dark and light themes
    expect(convertGridToAscii(black, baseSettings({ theme: 'dark', invert: true })).text).toBe('@@@');
    expect(convertGridToAscii(white, baseSettings({ theme: 'dark', invert: true })).text).toBe('   ');
    expect(convertGridToAscii(black, baseSettings({ theme: 'light', invert: true })).text).toBe('   ');
    expect(convertGridToAscii(white, baseSettings({ theme: 'light', invert: true })).text).toBe('@@@');
  });

  it('maps a 2-pixel black-to-white gradient to two distinct characters', () => {
    const gradient: ImagePixelSource = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]),
    };

    const darkResult = convertGridToAscii(gradient, baseSettings({ theme: 'dark' }));
    expect(darkResult.text).toBe(' @');
    expect(darkResult.text[0]).not.toBe(darkResult.text[1]);

    const lightResult = convertGridToAscii(gradient, baseSettings({ theme: 'light' }));
    expect(lightResult.text).toBe('@ ');
  });

  it('composites transparent pixels onto active terminal surface background (D-002)', () => {
    const transparent = makeSolidImage(3, 1, 255, 0, 0, 0);

    // Dark theme composites onto #141416 (near-black -> spaces)
    expect(convertGridToAscii(transparent, baseSettings({ theme: 'dark' })).text).toBe('   ');
    // Light theme composites onto #FFFFFF (white -> spaces)
    expect(convertGridToAscii(transparent, baseSettings({ theme: 'light' })).text).toBe('   ');
  });

  it('downsamples larger images via convertImageData preserving spatial contrast', () => {
    // 80x40 image: top half white, bottom half black
    const width = 80;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const val = y < height / 2 ? 255 : 0;
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    const result = convertImageData({ width, height, data }, baseSettings({ cols: 40 }));
    expect(result.cols).toBe(40);
    expect(result.rows).toBe(10); // 40 * (40/80) * 0.5 = 10

    const lines = result.text.split('\n');
    expect(lines.length).toBe(10);
    for (let y = 0; y < 5; y += 1) {
      expect(lines[y]).toBe('@'.repeat(40));
    }
    for (let y = 5; y < 10; y += 1) {
      expect(lines[y]).toBe(' '.repeat(40));
    }
  });

  it('emits only characters from the active ramp across all built-in and custom ramps', () => {
    // Horizontal ramp across 0..255
    const width = 64;
    const height = 8;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const v = Math.round((x / (width - 1)) * 255);
        const idx = (y * width + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }

    const rampIds: RampId[] = [
      'standard',
      'detailed',
      'blocks',
      'digits',
      'letters',
      'binary',
      'custom',
    ];

    for (const rampId of rampIds) {
      const customRamp = 'XYZ ';
      const res = convertImageData(
        { width, height, data },
        baseSettings({ cols: 40, rampId, customRamp }),
      );
      const allowed = new Set(Array.from(resolveRamp(rampId, customRamp)));
      for (const ch of res.text) {
        if (ch !== '\n') {
          expect(allowed.has(ch)).toBe(true);
        }
      }
    }
    expect(RAMPS.binary).toBe('10 ');
  });

  it('validates invalid grid and downsampler inputs explicitly', () => {
    const valid = makeSolidImage(2, 2, 100, 100, 100);
    expect(downsampleRgba(valid, 2, 2)).toBe(valid);
    expect(() => downsampleRgba(valid, 0, 2)).toThrow(RangeError);
    expect(() =>
      downsampleRgba({ width: 4, height: 4, data: new Uint8ClampedArray(4) }, 2, 2),
    ).toThrow(RangeError);
    expect(() =>
      convertGridToAscii({ width: 0, height: 1, data: new Uint8ClampedArray(4) }, baseSettings()),
    ).toThrow(RangeError);
    expect(() =>
      convertGridToAscii({ width: 2, height: 2, data: new Uint8ClampedArray(4) }, baseSettings()),
    ).toThrow(RangeError);
  });

  it('supports Color, Sobel Edges, and Floyd-Steinberg Dither modes', () => {
    // Color mode emits Uint8ClampedArray of cols*rows*3 RGB triples
    const rgbGrid: ImagePixelSource = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([255, 40, 20, 255, 10, 200, 90, 255]),
    };
    const colorRes = convertGridToAscii(rgbGrid, baseSettings({ color: true }));
    expect(colorRes.colors).toBeInstanceOf(Uint8ClampedArray);
    expect(Array.from(colorRes.colors ?? [])).toEqual([255, 40, 20, 10, 200, 90]);

    // Edges mode emits directional edge characters on sharp boundaries
    const step = new Uint8ClampedArray(5 * 5 * 4);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const v = x >= 2 ? 255 : 0;
        const idx = (y * 5 + x) * 4;
        step[idx] = v;
        step[idx + 1] = v;
        step[idx + 2] = v;
        step[idx + 3] = 255;
      }
    }
    const edgeRes = convertGridToAscii({ width: 5, height: 5, data: step }, baseSettings({ edges: true }));
    expect(edgeRes.text).toContain('|');

    // Dither mode produces mixed characters across uniform mid-gray for binary ramp
    const mid = makeSolidImage(8, 8, 128, 128, 128);
    const ditherRes = convertGridToAscii(
      mid,
      baseSettings({ rampId: 'custom', customRamp: '10', dither: true }),
    );
    expect(ditherRes.text).toContain('1');
    expect(ditherRes.text).toContain('0');
  });
});
