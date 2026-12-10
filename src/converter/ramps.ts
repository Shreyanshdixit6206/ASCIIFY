/**
 * Built-in ASCII character ramps, custom ramp sanitization, and luminance-to-character mapping.
 * Main exports: RampId, RAMPS.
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

/** Built-in character ramps ordered from darkest ink density to lightest. */
export const RAMPS: Readonly<Record<Exclude<RampId, 'custom'>, string>> = {
  standard: '@%#*+=-:. ',
  detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ',
  blocks: '█▓▒░ ',
  digits: '8096532741 ',
  letters: 'MWNBHQEAKRXGDSZVUYOCPTFLJIi ',
  binary: '10 ',
};

// TODO(P1-03): Implement custom ramp deduplication (min 2 chars) and theme-aware density mapping.
