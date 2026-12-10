/**
 * Web Worker pixel processing bridge using a single reusable OffscreenCanvas.
 * Main exports: WorkerConvertRequest, WorkerConvertSuccess, WorkerConvertError,
 *   WorkerRequest, WorkerResponse.
 * Implements PROJECT.md Sections 3 & 4 and D-003.
 */
import {
  MAX_COLS,
  MAX_LIVE_COLS,
  computeTargetDimensions,
  convertGridToAscii,
  type ConversionResult,
  type ConversionSettings,
} from './converter/convert';

export interface WorkerConvertRequest {
  readonly type: 'convert';
  readonly requestId: number;
  readonly bitmap: ImageBitmap;
  readonly settings: ConversionSettings;
  readonly mirror?: boolean;
  readonly isLive?: boolean;
}

export interface WorkerConvertSuccess {
  readonly type: 'result';
  readonly requestId: number;
  readonly result: ConversionResult;
  readonly durationMs: number;
}

export interface WorkerConvertError {
  readonly type: 'error';
  readonly requestId: number;
  readonly message: string;
}

export type WorkerRequest = WorkerConvertRequest;
export type WorkerResponse = WorkerConvertSuccess | WorkerConvertError;

interface WorkerScopeMinimal {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
}

let reusableCanvas: OffscreenCanvas | null = null;
let reusableCtx: OffscreenCanvasRenderingContext2D | null = null;

function getOffscreenContext(
  cols: number,
  rows: number,
): OffscreenCanvasRenderingContext2D {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas is unavailable in this browser.');
  }

  if (reusableCanvas === null) {
    reusableCanvas = new OffscreenCanvas(cols, rows);
    reusableCtx = reusableCanvas.getContext('2d', { willReadFrequently: true });
  } else if (reusableCanvas.width !== cols || reusableCanvas.height !== rows) {
    reusableCanvas.width = cols;
    reusableCanvas.height = rows;
  }

  if (!reusableCtx) {
    reusableCtx = reusableCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!reusableCtx) {
    throw new Error('Failed to acquire OffscreenCanvas 2D context.');
  }

  return reusableCtx;
}

const workerSelf = globalThis as unknown as WorkerScopeMinimal;

workerSelf.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const req = event.data;
  if (req.type !== 'convert') {
    return;
  }

  const start = performance.now();
  const { bitmap, settings, requestId, mirror = false, isLive = false } = req;

  try {
    const maxCols = isLive ? MAX_LIVE_COLS : MAX_COLS;
    const { cols, rows } = computeTargetDimensions(
      bitmap.width,
      bitmap.height,
      settings.cols,
      maxCols,
    );

    const ctx = getOffscreenContext(cols, rows);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = isLive ? 'medium' : 'high';
    ctx.clearRect(0, 0, cols, rows);

    if (mirror) {
      ctx.save();
      ctx.translate(cols, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(bitmap, 0, 0, cols, rows);
      ctx.restore();
    } else {
      ctx.drawImage(bitmap, 0, 0, cols, rows);
    }

    const imageData = ctx.getImageData(0, 0, cols, rows);
    const result = convertGridToAscii(imageData, settings);
    const durationMs = performance.now() - start;

    // TODO(P6-03): Include result.colors.buffer in transferables when color mode is enabled.
    const transfers: Transferable[] = [];
    if (result.colors !== undefined) {
      transfers.push(result.colors.buffer);
    }

    workerSelf.postMessage(
      {
        type: 'result',
        requestId,
        result,
        durationMs,
      },
      transfers,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unexpected conversion error in worker.';
    workerSelf.postMessage({
      type: 'error',
      requestId,
      message,
    });
  } finally {
    bitmap.close();
  }
};
