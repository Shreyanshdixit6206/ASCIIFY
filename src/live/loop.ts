/**
 * Live webcam frame loop (rVFC / rAF) with 1-frame-in-flight back-pressure and FPS auto-degrade.
 * Main exports: FpsCap, LiveLoopConfig, LiveLoopController, createLiveLoop.
 * Implements PROJECT.md Section 5 (Live webcam mode).
 */
import type { ConversionResult, ConversionSettings } from '../converter/convert';

export type FpsCap = 15 | 24 | 30;

export interface LiveLoopConfig {
  readonly video: HTMLVideoElement;
  readonly getFrameParams: () => {
    readonly settings: ConversionSettings;
    readonly mirror: boolean;
    readonly fpsCap: FpsCap;
  };
  readonly convertFrame: (
    bitmap: ImageBitmap,
    settings: ConversionSettings,
    mirror: boolean,
  ) => Promise<{ readonly result: ConversionResult }>;
  readonly onFrame: (result: ConversionResult, fps: number) => void;
  readonly onAutoDegrade: (nextCols: number) => void;
  readonly onError: (message: string) => void;
}

export interface LiveLoopController {
  start: () => void;
  stop: () => void;
  isRunning: () => boolean;
}

const LOW_FPS_THRESHOLD = 12;
const LOW_FPS_GRACE_MS = 2000;
const WARMUP_MS = 1200;

/** Creates a live webcam frame loop with strict 1-frame-in-flight worker back-pressure. */
export function createLiveLoop(config: LiveLoopConfig): LiveLoopController {
  const { video } = config;

  let running = false;
  let inFlight = false;
  let lastDispatchedMs = 0;
  let startedAtMs = 0;
  let lowFpsSinceMs: number | null = null;
  let lastAutoDegradeMs = 0;
  let rafId: number | null = null;
  let rvfcId: number | null = null;
  const frameTimestamps: number[] = [];

  function cancelScheduled(): void {
    if (rvfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(rvfcId);
      rvfcId = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function scheduleNext(): void {
    if (!running) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      rvfcId = video.requestVideoFrameCallback((now) => {
        rvfcId = null;
        void tick(now);
      });
    } else {
      rafId = requestAnimationFrame((now) => {
        rafId = null;
        void tick(now);
      });
    }
  }

  function computeRollingFps(now: number): number {
    frameTimestamps.push(now);
    while (frameTimestamps.length > 0 && now - (frameTimestamps[0] ?? 0) > 1000) {
      frameTimestamps.shift();
    }
    return frameTimestamps.length;
  }

  async function tick(now: number): Promise<void> {
    if (!running) return;
    scheduleNext();

    const { settings, mirror, fpsCap } = config.getFrameParams();
    const minIntervalMs = 1000 / fpsCap;

    if (inFlight || now - lastDispatchedMs < minIntervalMs) {
      return;
    }
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return;
    }

    inFlight = true;
    lastDispatchedMs = now;

    try {
      const bitmap = await createImageBitmap(video);
      if (!running) {
        bitmap.close();
        return;
      }

      // Skip heavy edges/dither above 120 cols in live mode (PROJECT.md Performance tips)
      const effectiveSettings: ConversionSettings =
        settings.cols > 120 && (settings.edges || settings.dither)
          ? { ...settings, edges: false, dither: false }
          : settings;

      const { result } = await config.convertFrame(bitmap, effectiveSettings, mirror);
      if (!running) {
        return;
      }

      const doneAt = performance.now();
      const fps = computeRollingFps(doneAt);
      config.onFrame(result, fps);

      // Auto-degrade width by 20% if FPS stays < 12 for 2 seconds after warmup
      if (doneAt - startedAtMs > WARMUP_MS) {
        if (fps < LOW_FPS_THRESHOLD) {
          if (lowFpsSinceMs === null) {
            lowFpsSinceMs = doneAt;
          } else if (
            doneAt - lowFpsSinceMs >= LOW_FPS_GRACE_MS &&
            doneAt - lastAutoDegradeMs >= LOW_FPS_GRACE_MS
          ) {
            const nextCols = Math.max(40, Math.round(effectiveSettings.cols * 0.8));
            if (nextCols < effectiveSettings.cols) {
              lastAutoDegradeMs = doneAt;
              lowFpsSinceMs = null;
              config.onAutoDegrade(nextCols);
            }
          }
        } else {
          lowFpsSinceMs = null;
        }
      }
    } catch (error) {
      if (running) {
        const message =
          error instanceof Error ? error.message : 'Failed to process live camera frame.';
        config.onError(message);
      }
    } finally {
      inFlight = false;
    }
  }

  return {
    start: () => {
      if (running) return;
      running = true;
      inFlight = false;
      lastDispatchedMs = 0;
      startedAtMs = performance.now();
      lowFpsSinceMs = null;
      lastAutoDegradeMs = 0;
      frameTimestamps.length = 0;
      scheduleNext();
    },
    stop: () => {
      running = false;
      cancelScheduled();
      frameTimestamps.length = 0;
      lowFpsSinceMs = null;
    },
    isRunning: () => running,
  };
}
