import { describe, expect, it } from 'vitest';
import { floydSteinbergDither } from '../../src/converter/dither';

describe('Floyd-Steinberg dithering', () => {
  it('preserves pure black and pure white grids without distortion', () => {
    const black = new Float32Array(16).fill(0);
    expect(Array.from(floydSteinbergDither(black, 4, 4, 2))).toEqual(new Array(16).fill(0));

    const white = new Float32Array(16).fill(255);
    expect(Array.from(floydSteinbergDither(white, 4, 4, 2))).toEqual(new Array(16).fill(255));
  });

  it('diffuses mid-gray into alternating quantized black/white cells for 2-level ramps', () => {
    const midGray = new Float32Array(64).fill(128);
    const dithered = floydSteinbergDither(midGray, 8, 8, 2);

    const blacks = dithered.filter((v) => v === 0).length;
    const whites = dithered.filter((v) => v === 255).length;

    expect(blacks + whites).toBe(64);
    expect(blacks).toBeGreaterThan(20);
    expect(whites).toBeGreaterThan(20);
  });

  it('handles 1-level or empty dimensions safely', () => {
    const grid = new Float32Array([100, 200]);
    expect(Array.from(floydSteinbergDither(grid, 2, 1, 1))).toEqual([100, 200]);
  });
});
