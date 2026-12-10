import { describe, expect, it } from 'vitest';
import {
  RAMPS,
  getOrderedRampChars,
  isValidCustomRamp,
  mapLuminanceToChar,
  normalizeCustomRamp,
  resolveRamp,
} from '../../src/converter/ramps';

describe('ramps', () => {
  it('defines all 6 built-in ramps matching PROJECT.md and D-005', () => {
    expect(RAMPS.standard).toBe('@%#*+=-:. ');
    expect(RAMPS.detailed.length).toBe(70);
    expect(RAMPS.blocks).toBe('█▓▒░ ');
    expect(RAMPS.digits).toBe('8096532741 ');
    expect(RAMPS.letters).toBe('MWNBHQEAKRXGDSZVUYOCPTFLJIi ');
    expect(RAMPS.binary).toBe('10 ');
  });

  it('deduplicates and validates custom ramps with min 2 unique chars', () => {
    expect(normalizeCustomRamp('aaabbbccca')).toBe('abc');
    expect(normalizeCustomRamp('██░░  ')).toBe('█░ ');
    expect(isValidCustomRamp('a')).toBe(false);
    expect(isValidCustomRamp('aaaa')).toBe(false);
    expect(isValidCustomRamp('ab')).toBe(true);

    expect(resolveRamp('custom', 'a')).toBe(RAMPS.standard);
    expect(resolveRamp('custom', 'XYXX')).toBe('XY');
  });

  it('maps dark theme by ink density (black -> space, white -> densest) and flips with light/invert', () => {
    const darkChars = getOrderedRampChars('standard', '', 'dark', false);
    expect(mapLuminanceToChar(0, darkChars)).toBe(' ');
    expect(mapLuminanceToChar(255, darkChars)).toBe('@');

    const darkInverted = getOrderedRampChars('standard', '', 'dark', true);
    expect(mapLuminanceToChar(0, darkInverted)).toBe('@');
    expect(mapLuminanceToChar(255, darkInverted)).toBe(' ');

    const lightChars = getOrderedRampChars('standard', '', 'light', false);
    expect(mapLuminanceToChar(0, lightChars)).toBe('@');
    expect(mapLuminanceToChar(255, lightChars)).toBe(' ');

    const lightInverted = getOrderedRampChars('standard', '', 'light', true);
    expect(mapLuminanceToChar(0, lightInverted)).toBe(' ');
    expect(mapLuminanceToChar(255, lightInverted)).toBe('@');
  });

  it('clamps out-of-range and NaN luminance values cleanly', () => {
    const chars = getOrderedRampChars('blocks', '', 'dark', false);
    expect(mapLuminanceToChar(-50, chars)).toBe(' ');
    expect(mapLuminanceToChar(300, chars)).toBe('█');
    expect(mapLuminanceToChar(Number.NaN, chars)).toBe(' ');
    expect(mapLuminanceToChar(128, [])).toBe(' ');
  });
});
