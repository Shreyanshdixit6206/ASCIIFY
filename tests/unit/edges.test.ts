import { describe, expect, it } from 'vitest';
import { computeSobelEdgeMap, gradientToEdgeGlyph } from '../../src/converter/edges';

describe('Sobel edge detection', () => {
  it('maps gradient angles to /, \\, |, _, and - glyphs', () => {
    expect(gradientToEdgeGlyph(200, 0)).toBe('|');
    expect(gradientToEdgeGlyph(-200, 0)).toBe('|');
    expect(gradientToEdgeGlyph(0, 200)).toBe('_');
    expect(gradientToEdgeGlyph(0, -200)).toBe('-');
    expect(gradientToEdgeGlyph(-200, -200)).toBe('/');
    expect(gradientToEdgeGlyph(200, -200)).toBe('\\');
  });

  it('produces no edges on a uniform flat luminance grid', () => {
    const flat = new Float32Array(25).fill(128);
    const map = computeSobelEdgeMap(flat, 5, 5);
    expect(map.every((v) => v === null)).toBe(true);
  });

  it('detects vertical and horizontal step edges at expected coordinates', () => {
    // 5x5 vertical split: left 2 cols black, right 3 cols white
    const vert = new Float32Array(25);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        vert[y * 5 + x] = x >= 2 ? 255 : 0;
      }
    }
    const vertEdges = computeSobelEdgeMap(vert, 5, 5);
    expect(vertEdges[2 * 5 + 2]).toBe('|');

    // 5x5 horizontal split: top 2 rows white, bottom 3 rows black
    const horiz = new Float32Array(25);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        horiz[y * 5 + x] = y < 2 ? 255 : 0;
      }
    }
    const horizEdges = computeSobelEdgeMap(horiz, 5, 5);
    expect(horizEdges[2 * 5 + 2]).toBe('-');
  });
});
