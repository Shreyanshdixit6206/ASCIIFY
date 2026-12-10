import { describe, expect, it } from 'vitest';
import {
  adjustLuminanceValue,
  applyAdjustmentsInPlace,
  clampAdjustment,
  clampByte,
  computeContrastFactor,
} from '../../src/converter/adjust';

describe('adjust', () => {
  it('clamps bytes and adjustment ranges cleanly', () => {
    expect(clampByte(-20)).toBe(0);
    expect(clampByte(127.5)).toBe(127.5);
    expect(clampByte(999)).toBe(255);
    expect(clampByte(Number.NaN)).toBe(0);

    expect(clampAdjustment(-150)).toBe(-100);
    expect(clampAdjustment(200)).toBe(100);
    expect(clampAdjustment(Number.NaN)).toBe(0);
  });

  it('acts as identity when brightness=0, contrast=0, gamma=1', () => {
    expect(computeContrastFactor(0)).toBeCloseTo(1, 6);
    expect(adjustLuminanceValue(0, { brightness: 0, contrast: 0 })).toBe(0);
    expect(adjustLuminanceValue(128, { brightness: 0, contrast: 0 })).toBe(128);
    expect(adjustLuminanceValue(255, { brightness: 0, contrast: 0 })).toBe(255);
  });

  it('applies brightness shifts and clamps to [0, 255]', () => {
    expect(adjustLuminanceValue(100, { brightness: 50, contrast: 0 })).toBeCloseTo(227.5, 2);
    expect(adjustLuminanceValue(200, { brightness: 100, contrast: 0 })).toBe(255);
    expect(adjustLuminanceValue(50, { brightness: -100, contrast: 0 })).toBe(0);
  });

  it('applies contrast expansion and compression around midpoint 128', () => {
    const highDark = adjustLuminanceValue(64, { brightness: 0, contrast: 50 });
    const highBright = adjustLuminanceValue(192, { brightness: 0, contrast: 50 });
    expect(highDark).toBeLessThan(64);
    expect(highBright).toBeGreaterThan(192);

    // At minimum contrast (-100), all values collapse toward midpoint 128
    expect(adjustLuminanceValue(0, { brightness: 0, contrast: -100 })).toBeCloseTo(128, 2);
    expect(adjustLuminanceValue(255, { brightness: 0, contrast: -100 })).toBeCloseTo(128, 2);
  });

  it('supports internal gamma correction and inversion', () => {
    const brightened = adjustLuminanceValue(64, { brightness: 0, contrast: 0, gamma: 2.0 });
    expect(brightened).toBeCloseTo(255 * Math.sqrt(64 / 255), 3);

    expect(adjustLuminanceValue(0, { brightness: 0, contrast: 0, invert: true })).toBe(255);
    expect(adjustLuminanceValue(255, { brightness: 0, contrast: 0, invert: true })).toBe(0);
  });

  it('adjusts Float32Array grids in-place', () => {
    const grid = new Float32Array([0, 128, 255, -10, 300]);
    applyAdjustmentsInPlace(grid, { brightness: 0, contrast: 0 });
    expect(Array.from(grid)).toEqual([0, 128, 255, 0, 255]);

    const grid2 = new Float32Array([0, 255]);
    applyAdjustmentsInPlace(grid2, { brightness: 0, contrast: 0, invert: true });
    expect(Array.from(grid2)).toEqual([255, 0]);
  });
});
