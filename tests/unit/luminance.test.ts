import { describe, expect, it } from 'vitest';
import {
  DARK_SURFACE_BG,
  LIGHT_SURFACE_BG,
  compositePixelOntoBackground,
  computeRec709Luminance,
  extractLuminanceGrid,
  getSurfaceBackground,
} from '../../src/converter/luminance';

describe('luminance', () => {
  it('returns dark and light terminal surface colors', () => {
    expect(getSurfaceBackground('dark')).toEqual({ r: 20, g: 20, b: 22 });
    expect(getSurfaceBackground('light')).toEqual({ r: 255, g: 255, b: 255 });
  });

  it('computes Rec. 709 luminance weights accurately', () => {
    expect(computeRec709Luminance(0, 0, 0)).toBe(0);
    expect(computeRec709Luminance(255, 255, 255)).toBeCloseTo(255, 4);
    expect(computeRec709Luminance(255, 0, 0)).toBeCloseTo(0.2126 * 255, 4);
    expect(computeRec709Luminance(0, 255, 0)).toBeCloseTo(0.7152 * 255, 4);
    expect(computeRec709Luminance(0, 0, 255)).toBeCloseTo(0.0722 * 255, 4);
    expect(computeRec709Luminance(-10, -10, -10)).toBe(0);
    expect(computeRec709Luminance(300, 300, 300)).toBe(255);
  });

  it('composites opaque, transparent, and semi-transparent pixels onto background', () => {
    expect(compositePixelOntoBackground(100, 150, 200, 255, DARK_SURFACE_BG)).toEqual({
      r: 100,
      g: 150,
      b: 200,
    });
    expect(compositePixelOntoBackground(100, 150, 200, 0, DARK_SURFACE_BG)).toEqual(
      DARK_SURFACE_BG,
    );
    expect(compositePixelOntoBackground(100, 150, 200, 0, LIGHT_SURFACE_BG)).toEqual(
      LIGHT_SURFACE_BG,
    );

    const semi = compositePixelOntoBackground(0, 0, 0, 128, LIGHT_SURFACE_BG);
    expect(semi.r).toBeCloseTo((255 * 127) / 255, 4);
    expect(semi.g).toBeCloseTo((255 * 127) / 255, 4);
    expect(semi.b).toBeCloseTo((255 * 127) / 255, 4);
  });

  it('extracts luminance grid and optional composited RGB triples', () => {
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255, // opaque white
      0, 0, 0, 0,         // transparent -> composites onto DARK_SURFACE_BG
      255, 0, 0, 128,     // semi-transparent red
      0, 0, 0, 255,       // opaque black
    ]);
    const colors = new Uint8ClampedArray(4 * 3);
    const grid = extractLuminanceGrid(rgba, 2, 2, DARK_SURFACE_BG, colors);

    expect(grid.length).toBe(4);
    expect(grid[0]).toBeCloseTo(255, 3);
    expect(grid[1]).toBeCloseTo(computeRec709Luminance(20, 20, 22), 3);
    expect(grid[3]).toBe(0);

    expect(Array.from(colors.slice(0, 3))).toEqual([255, 255, 255]);
    expect(Array.from(colors.slice(3, 6))).toEqual([20, 20, 22]);
    expect(Array.from(colors.slice(9, 12))).toEqual([0, 0, 0]);
  });

  it('validates dimensions and buffer sizes explicitly', () => {
    expect(() => extractLuminanceGrid(new Uint8ClampedArray(4), 0, 1, DARK_SURFACE_BG)).toThrow(
      RangeError,
    );
    expect(() => extractLuminanceGrid(new Uint8ClampedArray(4), 2, 2, DARK_SURFACE_BG)).toThrow(
      RangeError,
    );
    expect(() =>
      extractLuminanceGrid(new Uint8ClampedArray(16), 2, 2, DARK_SURFACE_BG, new Uint8ClampedArray(3)),
    ).toThrow(RangeError);
  });
});
