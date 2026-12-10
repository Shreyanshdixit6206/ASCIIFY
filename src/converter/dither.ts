/**
 * Floyd-Steinberg 2D luminance error-diffusion dithering.
 * Main exports: DitherConfig.
 * Implements PROJECT.md Section 3 (Optional dither mode).
 */

export interface DitherConfig {
  readonly enabled: boolean;
}

// TODO(P6-02): Implement Floyd-Steinberg error diffusion on luminance grid before ramp mapping.
