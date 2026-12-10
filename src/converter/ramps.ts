/**
 * Built-in ASCII character ramps, custom ramp sanitization, and luminance-to-character mapping.
 * Main exports: RampId, RAMPS, normalizeCustomRamp, isValidCustomRamp, resolveRamp,
 *   getOrderedRampChars, mapLuminanceToChar.
 * Implements PROJECT.md Section 3 (Character ramps) and D-001 / D-005.
 */

export type RampId =
  | 'standard'
  | 'detailed'
  | 'blocks'
  | 'digits'
  | 'letters'
  | 'binary'
  | 'custom';

/** Built-in character ramps ordered from densest ink glyph to lightest (space). */
export const RAMPS: Readonly<Record<Exclude<RampId, 'custom'>, string>> = {
  standard: '@%#*+=-:. ',
  detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ',
  blocks: '█▓▒░ ',
  digits: '8096532741 ',
  letters: 'MWNBHQEAKRXGDSZVUYOCPTFLJIi ',
  binary: '10 ',
};

/** Deduplicates a custom ramp string by Unicode code point while preserving order. */
export function normalizeCustomRamp(raw: string): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const ch of raw) {
    if (!seen.has(ch)) {
      seen.add(ch);
      unique.push(ch);
    }
  }
  return unique.join('');
}

/** Returns true when a custom ramp has at least 2 unique characters. */
export function isValidCustomRamp(raw: string): boolean {
  return Array.from(normalizeCustomRamp(raw)).length >= 2;
}

/** Resolves the active ramp string, falling back to standard if custom has < 2 unique chars. */
export function resolveRamp(rampId: RampId, customRamp: string): string {
  if (rampId !== 'custom') {
    return RAMPS[rampId];
  }
  const normalized = normalizeCustomRamp(customRamp);
  return Array.from(normalized).length >= 2 ? normalized : RAMPS.standard;
}

/**
 * Returns the ordered ramp characters indexed by luminance [0..255].
 * Per D-001:
 * - Dark theme maps dark (0) -> space and bright (255) -> densest char.
 * - Light theme maps dark (0) -> densest char and bright (255) -> space.
 * - Invert flips the active polarity once more.
 */
export function getOrderedRampChars(
  rampId: RampId,
  customRamp: string,
  theme: 'dark' | 'light',
  invert: boolean,
): readonly string[] {
  const chars = Array.from(resolveRamp(rampId, customRamp));
  const shouldReverse = (theme === 'dark') !== invert;
  if (shouldReverse) {
    chars.reverse();
  }
  return chars;
}

/** Maps a luminance value in [0, 255] to a character from an ordered ramp array. */
export function mapLuminanceToChar(luminance: number, orderedChars: readonly string[]): string {
  if (orderedChars.length === 0) {
    return ' ';
  }
  const clamped = Number.isNaN(luminance) ? 0 : Math.min(255, Math.max(0, luminance));
  const index = Math.min(
    orderedChars.length - 1,
    Math.floor((clamped / 256) * orderedChars.length),
  );
  return orderedChars[index] ?? orderedChars[0] ?? ' ';
}
