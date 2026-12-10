/**
 * Live ASCII canvas capture and MediaRecorder export (.webm with .mp4 fallback, max 15 s).
 * Main exports: MAX_RECORD_SECONDS, RecordingFormat, RecordingStatus,
 *   pickRecordingFormat, createLiveRecorder.
 * Implements PROJECT.md Section 5 (Record) and D-006.
 */
import type { ConversionResult, ThemeMode } from '../converter/convert';

export const MAX_RECORD_SECONDS = 15;

export interface RecordingFormat {
  readonly mimeType: string;
  readonly extension: 'webm' | 'mp4';
}

export interface RecordingStatus {
  readonly active: boolean;
  readonly elapsedSeconds: number;
}

export interface LiveRecorderCallbacks {
  readonly onStatusChange: (status: RecordingStatus) => void;
  readonly onComplete: (blob: Blob, fileName: string) => void;
  readonly onError: (message: string) => void;
}

export interface LiveRecorderController {
  start: (initialResult: ConversionResult, theme: ThemeMode) => void;
  pushFrame: (result: ConversionResult, theme: ThemeMode) => void;
  stop: () => void;
  isRecording: () => boolean;
}

const CANDIDATE_FORMATS: ReadonlyArray<RecordingFormat> = [
  { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' },
  { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
  { mimeType: 'video/mp4', extension: 'mp4' },
];

/** Selects the best supported MediaRecorder MIME type (.webm preferred, .mp4 fallback per D-006). */
export function pickRecordingFormat(): RecordingFormat | null {
  if (typeof MediaRecorder === 'undefined') {
    return null;
  }
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }
  for (const candidate of CANDIDATE_FORMATS) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return null;
}

function drawAsciiFrameToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  result: ConversionResult,
  theme: ThemeMode,
): void {
  const bg = theme === 'light' ? '#FFFFFF' : '#141416';
  const fg = theme === 'light' ? '#1C1917' : '#EDEDED';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const lines = result.text.split('\n');
  const cols = Math.max(1, result.cols);
  const rows = Math.max(1, lines.length);

  const padding = 16;
  const availW = Math.max(100, canvas.width - padding * 2);
  const availH = Math.max(100, canvas.height - padding * 2);
  const fontSize = Math.max(4, Math.min(availW / (cols * 0.6), availH / rows));

  ctx.font = `${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textBaseline = 'top';

  const startY = padding + Math.max(0, (availH - rows * fontSize) / 2);

  if (result.colors && result.colors.length >= cols * rows * 3) {
    const cellW = fontSize * 0.6;
    const totalLineW = cols * cellW;
    const startX = padding + Math.max(0, (availW - totalLineW) / 2);
    for (let y = 0; y < rows; y += 1) {
      const line = lines[y] ?? '';
      const chars = Array.from(line);
      const py = startY + y * fontSize;
      for (let x = 0; x < chars.length; x += 1) {
        const ch = chars[x] ?? ' ';
        if (ch === ' ') continue;
        const cIdx = (y * cols + x) * 3;
        const r = result.colors[cIdx] ?? 237;
        const g = result.colors[cIdx + 1] ?? 237;
        const b = result.colors[cIdx + 2] ?? 237;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(ch, startX + x * cellW, py);
      }
    }
    return;
  }

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  const centerX = canvas.width / 2;
  for (let y = 0; y < rows; y += 1) {
    ctx.fillText(lines[y] ?? '', centerX, startY + y * fontSize);
  }
}

/** Creates a canvas-backed MediaRecorder controller capped at 15 seconds. */
export function createLiveRecorder(callbacks: LiveRecorderCallbacks): LiveRecorderController {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');

  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: BlobPart[] = [];
  let timerId: number | null = null;
  let startedAt = 0;
  let activeFormat: RecordingFormat | null = null;

  function cleanup(): void {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    recorder = null;
  }

  function stop(): void {
    if (!recorder || recorder.state === 'inactive') {
      cleanup();
      callbacks.onStatusChange({ active: false, elapsedSeconds: 0 });
      return;
    }
    recorder.stop();
  }

  function start(initialResult: ConversionResult, theme: ThemeMode): void {
    if (recorder && recorder.state !== 'inactive') {
      return;
    }
    if (!ctx || typeof canvas.captureStream !== 'function') {
      callbacks.onError('Canvas video recording is not supported in this browser.');
      return;
    }

    const format = pickRecordingFormat();
    if (!format) {
      callbacks.onError('No supported video recording codec (.webm/.mp4) found.');
      return;
    }
    activeFormat = format;

    drawAsciiFrameToCanvas(canvas, ctx, initialResult, theme);

    try {
      stream = canvas.captureStream(24);
      recorder = new MediaRecorder(stream, { mimeType: format.mimeType });
    } catch (error) {
      cleanup();
      callbacks.onError(
        error instanceof Error ? error.message : 'Unable to start video recording.',
      );
      return;
    }

    chunks = [];
    startedAt = Date.now();

    recorder.ondataavailable = (event): void => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = (): void => {
      cleanup();
      callbacks.onStatusChange({ active: false, elapsedSeconds: 0 });
      callbacks.onError('Recording failed unexpectedly.');
    };

    recorder.onstop = (): void => {
      const ext = activeFormat?.extension ?? 'webm';
      const mime = activeFormat?.mimeType ?? 'video/webm';
      const recordedChunks = chunks.slice();
      chunks = [];
      cleanup();
      callbacks.onStatusChange({ active: false, elapsedSeconds: 0 });
      if (recordedChunks.length > 0) {
        const blob = new Blob(recordedChunks, { type: mime });
        callbacks.onComplete(blob, `asciify-live.${ext}`);
      }
    };

    recorder.start(250);
    callbacks.onStatusChange({ active: true, elapsedSeconds: 0 });

    timerId = window.setInterval(() => {
      const elapsed = Math.min(
        MAX_RECORD_SECONDS,
        Math.floor((Date.now() - startedAt) / 1000),
      );
      callbacks.onStatusChange({ active: true, elapsedSeconds: elapsed });
      if (Date.now() - startedAt >= MAX_RECORD_SECONDS * 1000) {
        stop();
      }
    }, 250);
  }

  function pushFrame(result: ConversionResult, theme: ThemeMode): void {
    if (!recorder || recorder.state !== 'recording' || !ctx) {
      return;
    }
    drawAsciiFrameToCanvas(canvas, ctx, result, theme);
  }

  return {
    start,
    pushFrame,
    stop,
    isRecording: () => recorder !== null && recorder.state === 'recording',
  };
}
