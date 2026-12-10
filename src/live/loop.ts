/**
 * Live webcam frame loop (rVFC / rAF) with 1-frame-in-flight back-pressure and FPS auto-degrade.
 * Main exports: FpsCap.
 * Implements PROJECT.md Section 5 (Live webcam mode).
 */

export type FpsCap = 15 | 24 | 30;

// TODO(P4-03): Implement rVFC/rAF loop, fpsCap gating, 1-in-flight back-pressure, FPS counter, and <12 FPS 2s auto-degrade.
