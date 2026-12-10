import { describe, expect, it } from 'vitest';
import { computeRec709Luminance } from '../../src/converter/luminance';
import { RAMPS } from '../../src/converter/ramps';
import { createDefaultSettings, getDefaultCols } from '../../src/state';

describe('P0 scaffold smoke tests', () => {
  it('exposes all required built-in character ramps', () => {
    expect(RAMPS.standard).toBe('@%#*+=-:. ');
    expect(RAMPS.blocks).toBe('█▓▒░ ');
    expect(RAMPS.digits).toBe('8096532741 ');
    expect(RAMPS.letters).toBe('MWNBHQEAKRXGDSZVUYOCPTFLJIi ');
    expect(RAMPS.binary).toBe('10 ');
    expect(RAMPS.detailed.length).toBeGreaterThan(60);
  });

  it('computes Rec. 709 luminance bounds', () => {
    expect(computeRec709Luminance(0, 0, 0)).toBe(0);
    expect(Math.round(computeRec709Luminance(255, 255, 255))).toBe(255);
  });

  it('uses 100 default columns below 640px and 120 above', () => {
    expect(getDefaultCols(375)).toBe(100);
    expect(getDefaultCols(1440)).toBe(120);
    expect(createDefaultSettings(375).cols).toBe(100);
  });
});
