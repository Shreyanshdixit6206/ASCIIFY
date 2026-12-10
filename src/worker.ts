/**
 * Web Worker pixel processing bridge using a single reusable OffscreenCanvas.
 * Main exports: WorkerRequest, WorkerResponse.
 * Implements PROJECT.md Sections 3 & 4 and D-003.
 */

export interface WorkerRequest {
  readonly requestId: number;
}

export interface WorkerResponse {
  readonly requestId: number;
  readonly error?: string;
}

// TODO(P3-03): Receive transferred ImageBitmap + settings, downscale on reusable OffscreenCanvas, and post result with requestId.
// TODO(P6-03): Transfer colors.buffer back when color mode is enabled.
