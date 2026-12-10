/**
 * Sobel 3x3 gradient convolution and directional edge glyph mapping.
 * Main exports: EdgeConfig.
 * Implements PROJECT.md Section 3 (Optional edges mode).
 */

export interface EdgeConfig {
  readonly enabled: boolean;
}

// TODO(P6-01): Implement Sobel edge detection mapping gradient angles to / \ | _ -.
