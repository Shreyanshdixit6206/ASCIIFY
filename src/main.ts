/**
 * Application bootstrapper, event wiring, worker lifecycle, debounced conversion, and shortcuts.
 * Main exports: none (side-effect entry module).
 * Implements PROJECT.md Sections 2, 4, 5, and 8 and D-003.
 */
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/terminal.css';
import './styles/controls.css';

import {
  computeTargetDimensions,
  convertGridToAscii,
  type ConversionResult,
  type ConversionSettings,
} from './converter/convert';
import { getSurfaceBackground } from './converter/luminance';
import { createSettingsStore, type AppSettings } from './state';
import { createControlsPanel } from './ui/controls';
import { createDropzone } from './ui/dropzone';
import { createTerminal } from './ui/terminal';
import type { WorkerRequest, WorkerResponse } from './worker';

interface PendingWorkerJob {
  readonly resolve: (payload: { result: ConversionResult; durationMs: number }) => void;
  readonly reject: (reason: Error) => void;
}

function toConversionSettings(settings: AppSettings): ConversionSettings {
  return {
    cols: settings.cols,
    rampId: settings.rampId,
    customRamp: settings.customRamp,
    contrast: settings.contrast,
    brightness: settings.brightness,
    invert: settings.invert,
    color: settings.color,
    edges: settings.edges,
    dither: settings.dither,
    theme: settings.theme,
    background: getSurfaceBackground(settings.theme),
  };
}

/** Fallback main-thread canvas conversion when Worker/OffscreenCanvas is unavailable. */
function convertOnMainThread(
  bitmap: ImageBitmap,
  settings: ConversionSettings,
  mirror = false,
  isLive = false,
): { result: ConversionResult; durationMs: number } {
  const start = performance.now();
  try {
    const maxCols = isLive ? 160 : 300;
    const { cols, rows } = computeTargetDimensions(
      bitmap.width,
      bitmap.height,
      settings.cols,
      maxCols,
    );
    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = isLive ? 'medium' : 'high';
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
    return { result, durationMs: performance.now() - start };
  } finally {
    bitmap.close();
  }
}

class AsciiWorkerClient {
  private worker: Worker | null = null;
  private latestRequestId = 0;
  private pending = new Map<number, PendingWorkerJob>();
  private readonly onCrash: (message: string) => void;

  constructor(onCrash: (message: string) => void) {
    this.onCrash = onCrash;
    this.spawnWorker();
  }

  private spawnWorker(): void {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      this.worker = null;
      return;
    }

    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerResponse>): void => {
      const msg = event.data;
      const job = this.pending.get(msg.requestId);
      this.pending.delete(msg.requestId);
      if (!job) {
        return;
      }

      if (msg.type === 'error') {
        job.reject(new Error(msg.message));
        return;
      }

      job.resolve({ result: msg.result, durationMs: msg.durationMs });
    };

    const handleFailure = (message: string): void => {
      this.failAllPending(message);
      this.restart();
      this.onCrash(message);
    };

    worker.onerror = (event): void => {
      handleFailure(event.message || 'Conversion worker crashed. Restarted worker.');
    };

    worker.onmessageerror = (): void => {
      handleFailure('Failed to deserialize worker message. Restarted worker.');
    };

    this.worker = worker;
  }

  private failAllPending(message: string): void {
    for (const job of this.pending.values()) {
      job.reject(new Error(message));
    }
    this.pending.clear();
  }

  private restart(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.spawnWorker();
  }

  public getCurrentRequestId(): number {
    return this.latestRequestId;
  }

  public convert(
    bitmap: ImageBitmap,
    settings: ConversionSettings,
    options: { mirror?: boolean; isLive?: boolean } = {},
  ): Promise<{ requestId: number; result: ConversionResult; durationMs: number }> {
    this.latestRequestId += 1;
    const requestId = this.latestRequestId;

    if (!this.worker) {
      try {
        const res = convertOnMainThread(bitmap, settings, options.mirror, options.isLive);
        return Promise.resolve({ requestId, ...res });
      } catch (err) {
        return Promise.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }

    return new Promise((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: (payload) => resolve({ requestId, ...payload }),
        reject,
      });

      const request: WorkerRequest = {
        type: 'convert',
        requestId,
        bitmap,
        settings,
        mirror: options.mirror,
        isLive: options.isLive,
      };

      try {
        this.worker?.postMessage(request, [bitmap]);
      } catch (err) {
        this.pending.delete(requestId);
        bitmap.close();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  public destroy(): void {
    this.failAllPending('Worker shut down.');
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Missing #app root element.');
  }

  const store = createSettingsStore(window.localStorage, window.innerWidth, 'dark');
  document.documentElement.setAttribute('data-theme', store.get().theme);

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const header = document.createElement('header');
  header.className = 'app-header';

  const brand = document.createElement('div');
  brand.className = 'app-brand';

  const title = document.createElement('h1');
  title.className = 'app-title';
  title.textContent = 'ASCIIFY';

  const subtitle = document.createElement('p');
  subtitle.className = 'app-subtitle';
  subtitle.textContent = 'Image & Webcam to Terminal ASCII';

  brand.append(title, subtitle);
  header.append(brand);

  const workspace = document.createElement('main');
  workspace.className = 'app-workspace';

  const panelHost = document.createElement('aside');
  panelHost.className = 'workspace-panel';

  const terminalHost = document.createElement('div');
  terminalHost.className = 'workspace-terminal';

  const terminal = createTerminal();
  terminalHost.append(terminal.element);

  let activeImage: { bitmap: ImageBitmap; fileName: string } | null = null;
  let debounceTimer: number | null = null;

  const workerClient = new AsciiWorkerClient((crashMessage) => {
    terminal.renderError(crashMessage);
  });

  async function renderActiveImage(animate: boolean): Promise<void> {
    if (!activeImage) {
      return;
    }
    const currentFile = activeImage.fileName;
    const sourceBitmap = activeImage.bitmap;

    try {
      const cloned = await createImageBitmap(sourceBitmap);
      const settings = toConversionSettings(store.get());
      const response = await workerClient.convert(cloned, settings);

      // Discard stale out-of-order worker responses (D-003)
      if (response.requestId !== workerClient.getCurrentRequestId()) {
        return;
      }

      terminal.element.dataset.convertMs = response.durationMs.toFixed(2);
      terminal.renderAscii({
        text: response.result.text,
        cols: response.result.cols,
        rows: response.result.rows,
        title: `~/asciify — ${currentFile}`,
        animate,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to convert image in worker.';
      terminal.renderError(message);
    }
  }

  function scheduleDebouncedRender(): void {
    if (!activeImage) {
      return;
    }
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void renderActiveImage(false);
    }, 16);
  }

  const dropzone = createDropzone(
    {
      onImageDecoded: ({ bitmap, fileName }) => {
        if (activeImage) {
          activeImage.bitmap.close();
        }
        activeImage = { bitmap, fileName };
        void renderActiveImage(true);
      },
      onError: (message) => {
        terminal.renderError(message);
      },
    },
    terminal.element,
  );

  const controlsPanel = createControlsPanel(store, dropzone.element);
  panelHost.append(controlsPanel.element);

  store.subscribe((next) => {
    document.documentElement.setAttribute('data-theme', next.theme);
    scheduleDebouncedRender();
  });

  workspace.append(panelHost, terminalHost);
  shell.append(header, workspace);
  root.replaceChildren(shell);

  window.addEventListener('pagehide', () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (activeImage) {
      activeImage.bitmap.close();
      activeImage = null;
    }
    workerClient.destroy();
  });
}

bootstrap();

// TODO(P4-01): Wire [Upload] / [Go live] tabs, visibilitychange, and pagehide cleanup.
// TODO(P5-03): Wire theme toggle and guarded keyboard shortcuts (C, S, I, L, Esc).
