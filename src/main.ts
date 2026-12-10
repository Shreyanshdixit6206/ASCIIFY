/**
 * Application bootstrapper, event wiring, worker lifecycle, debounced conversion, live mode, and shortcuts.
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
  MAX_COLS,
  MAX_LIVE_COLS,
  computeTargetDimensions,
  convertGridToAscii,
  type ConversionResult,
  type ConversionSettings,
} from './converter/convert';
import { getSurfaceBackground } from './converter/luminance';
import { createCameraController } from './live/camera';
import { createLiveLoop, type FpsCap } from './live/loop';
import { createLiveRecorder } from './live/recorder';
import { createSettingsStore, type AppSettings } from './state';
import { createControlsPanel, createLiveControls } from './ui/controls';
import { createDropzone } from './ui/dropzone';
import {
  copyAsciiToClipboard,
  createExportBar,
  downloadBlob,
  exportPngFile,
  exportTxtFile,
} from './ui/export';
import { createTabs, type AppTab } from './ui/tabs';
import { createTerminal } from './ui/terminal';
import { createToastHost } from './ui/toast';
import type { WorkerRequest, WorkerResponse } from './worker';

interface PendingWorkerJob {
  readonly resolve: (payload: { result: ConversionResult; durationMs: number }) => void;
  readonly reject: (reason: Error) => void;
}

function toConversionSettings(settings: AppSettings, isLive = false): ConversionSettings {
  const maxCols = isLive ? MAX_LIVE_COLS : MAX_COLS;
  return {
    cols: Math.min(maxCols, settings.cols),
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
    const maxCols = isLive ? MAX_LIVE_COLS : MAX_COLS;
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

  const store = createSettingsStore(window.localStorage, window.innerWidth);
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

  const headerActions = document.createElement('div');
  headerActions.className = 'header-actions';

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'theme-toggle-btn';

  function syncThemeButton(theme: 'dark' | 'light'): void {
    themeBtn.textContent = theme === 'dark' ? 'Theme: Dark' : 'Theme: Light';
    themeBtn.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Theme: Dark, switch to light' : 'Theme: Light, switch to dark',
    );
    themeBtn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
  }
  syncThemeButton(store.get().theme);

  headerActions.append(themeBtn);
  header.append(brand, headerActions);

  const workspace = document.createElement('main');
  workspace.className = 'app-workspace';

  const panelHost = document.createElement('aside');
  panelHost.className = 'workspace-panel';

  const terminalHost = document.createElement('div');
  terminalHost.className = 'workspace-terminal';

  const terminal = createTerminal();
  terminalHost.append(terminal.element);

  const toast = createToastHost();

  let activeTab: AppTab = 'upload';
  let activeImage: { bitmap: ImageBitmap; fileName: string } | null = null;
  let latestResult: ConversionResult | null = null;
  let latestSourceName: string | undefined;
  let latestLiveResult: ConversionResult | null = null;
  let debounceTimer: number | null = null;
  let liveMirror = true;
  let liveFpsCap: FpsCap = 24;

  const exportBar = createExportBar({
    onCopy: () => {
      void handleCopy();
    },
    onDownloadTxt: () => {
      handleDownloadTxt();
    },
    onDownloadPng: () => {
      void handleDownloadPng();
    },
  });

  async function handleCopy(): Promise<void> {
    if (!latestResult?.text) return;
    const ok = await copyAsciiToClipboard(latestResult.text);
    toast.show(ok ? 'Copied' : 'Copy failed');
  }

  function handleDownloadTxt(): void {
    if (!latestResult?.text) return;
    exportTxtFile(latestResult.text, latestSourceName);
    toast.show('Downloaded .txt');
  }

  async function handleDownloadPng(): Promise<void> {
    if (!latestResult?.text) return;
    try {
      await exportPngFile(latestResult, store.get().theme, latestSourceName);
      toast.show('Downloaded .png');
    } catch {
      toast.show('Failed to export PNG');
    }
  }

  const workerClient = new AsciiWorkerClient((crashMessage) => {
    terminal.renderError(crashMessage);
  });

  const camera = createCameraController();

  const recorder = createLiveRecorder({
    onStatusChange: (status) => {
      liveControls.setRecordingStatus(status);
    },
    onComplete: (blob, fileName) => {
      downloadBlob(blob, fileName);
      toast.show(`Saved ${fileName}`);
    },
    onError: (message) => {
      toast.show(message);
    },
  });

  const liveLoop = createLiveLoop({
    video: camera.videoElement,
    getFrameParams: () => ({
      settings: toConversionSettings(store.get(), true),
      mirror: liveMirror,
      fpsCap: liveFpsCap,
    }),
    convertFrame: async (bitmap, settings, mirror) => {
      const response = await workerClient.convert(bitmap, settings, {
        mirror,
        isLive: true,
      });
      return { result: response.result };
    },
    onFrame: (result, fps) => {
      latestLiveResult = result;
      latestResult = result;
      latestSourceName = 'asciify-live';
      exportBar.setEnabled(true);
      terminal.renderAscii({
        text: result.text,
        cols: result.cols,
        rows: result.rows,
        colors: result.colors,
        title: `~/asciify — live · ${fps} fps`,
        animate: false,
        isLive: true,
      });
      recorder.pushFrame(result, store.get().theme);
    },
    onAutoDegrade: (nextCols) => {
      store.update({ cols: nextCols });
      toast.show(`Reduced width to ${nextCols} cols to keep FPS smooth`);
    },
    onError: (message) => {
      stopLiveSession();
      terminal.renderError(message);
    },
  });

  function stopLiveSession(resetTerminal = false): void {
    recorder.stop();
    liveLoop.stop();
    camera.stop();
    liveControls.setStreaming(false);
    if (resetTerminal) {
      terminal.renderEmpty('~/asciify — live · stopped');
    }
  }

  async function startLiveSession(): Promise<void> {
    try {
      await camera.start(camera.getFacingMode());
      liveControls.setStreaming(true);
      terminal.setTitle('~/asciify — live · starting...');
      liveLoop.start();
    } catch (error) {
      stopLiveSession();
      const message =
        error instanceof Error ? error.message : 'Unable to start camera stream.';
      terminal.renderError(message);
    }
  }

  const liveControls = createLiveControls({
    onToggleStartStop: () => {
      if (camera.isActive() || liveLoop.isRunning()) {
        stopLiveSession(true);
      } else {
        void startLiveSession();
      }
    },
    onSwitchCamera: () => {
      void (async () => {
        try {
          liveLoop.stop();
          const nextFacing = await camera.switchCamera();
          liveMirror = nextFacing === 'user';
          liveControls.setMirror(liveMirror);
          liveLoop.start();
        } catch (error) {
          stopLiveSession();
          terminal.renderError(
            error instanceof Error ? error.message : 'Failed to switch camera.',
          );
        }
      })();
    },
    onMirrorChange: (mirror) => {
      liveMirror = mirror;
    },
    onFpsCapChange: (fps) => {
      liveFpsCap = fps;
    },
    onSnapshot: () => {
      void (async () => {
        if (!camera.isActive()) return;
        try {
          const snapshotBitmap = await camera.captureSnapshotBitmap(liveMirror);
          stopLiveSession();
          tabs.setActiveTab('upload');
          if (activeImage) {
            activeImage.bitmap.close();
          }
          activeImage = { bitmap: snapshotBitmap, fileName: 'snapshot.png' };
          await renderActiveImage(false);
          toast.show('Snapshot captured');
        } catch {
          toast.show('Could not capture snapshot.');
        }
      })();
    },
    onToggleRecord: () => {
      if (recorder.isRecording()) {
        recorder.stop();
        return;
      }
      if (!latestLiveResult) {
        toast.show('Waiting for first live frame...');
        return;
      }
      recorder.start(latestLiveResult, store.get().theme);
    },
  });

  async function renderActiveImage(animate: boolean): Promise<void> {
    if (!activeImage || activeTab !== 'upload') {
      return;
    }
    const currentFile = activeImage.fileName;
    const sourceBitmap = activeImage.bitmap;

    try {
      const cloned = await createImageBitmap(sourceBitmap);
      const settings = toConversionSettings(store.get(), false);
      const response = await workerClient.convert(cloned, settings);

      if (response.requestId !== workerClient.getCurrentRequestId()) {
        return;
      }

      terminal.element.dataset.convertMs = response.durationMs.toFixed(2);
      latestResult = response.result;
      latestSourceName = currentFile;
      exportBar.setEnabled(true);
      terminal.renderAscii({
        text: response.result.text,
        cols: response.result.cols,
        rows: response.result.rows,
        colors: response.result.colors,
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
    if (!activeImage || activeTab !== 'upload') {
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
        if (activeTab !== 'upload') {
          stopLiveSession();
          tabs.setActiveTab('upload');
        }
        if (activeImage) {
          activeImage.bitmap.close();
        }
        activeImage = { bitmap, fileName };
        void renderActiveImage(true);
      },
      onError: (message) => {
        latestResult = null;
        exportBar.setEnabled(false);
        terminal.renderError(message);
      },
    },
    terminal.element,
  );

  const controlsPanel = createControlsPanel(store, dropzone.element);

  const tabs = createTabs((nextTab) => {
    activeTab = nextTab;
    if (nextTab === 'live') {
      latestResult = null;
      exportBar.setEnabled(false);
      controlsPanel.setLiveMode(true);
      controlsPanel.sourceSlot.replaceChildren(liveControls.element);
      terminal.renderEmpty('~/asciify — live · ready');
    } else {
      stopLiveSession();
      controlsPanel.setLiveMode(false);
      controlsPanel.sourceSlot.replaceChildren(dropzone.element);
      if (activeImage) {
        void renderActiveImage(false);
      } else {
        latestResult = null;
        exportBar.setEnabled(false);
        terminal.renderEmpty();
      }
    }
  });

  controlsPanel.tabsSlot.append(tabs.element);
  controlsPanel.exportSlot.append(exportBar.element);
  panelHost.append(controlsPanel.element);

  const onThemeClick = (): void => {
    const nextTheme = store.get().theme === 'dark' ? 'light' : 'dark';
    store.update({ theme: nextTheme });
  };
  themeBtn.addEventListener('click', onThemeClick);

  store.subscribe((next) => {
    document.documentElement.setAttribute('data-theme', next.theme);
    syncThemeButton(next.theme);
    scheduleDebouncedRender();
  });

  const onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'c') {
      void handleCopy();
    } else if (key === 's') {
      handleDownloadTxt();
    } else if (key === 'i') {
      store.update({ invert: !store.get().invert });
    } else if (key === 'l') {
      if (activeTab === 'live') {
        tabs.setActiveTab('upload');
      } else {
        tabs.setActiveTab('live');
      }
    } else if (event.key === 'Escape') {
      if (camera.isActive() || liveLoop.isRunning()) {
        stopLiveSession(true);
      }
    }
  };
  window.addEventListener('keydown', onGlobalKeyDown);

  workspace.append(panelHost, terminalHost);
  shell.append(header, workspace, camera.videoElement, toast.element);
  root.replaceChildren(shell);

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden' && (camera.isActive() || liveLoop.isRunning())) {
      stopLiveSession(true);
      toast.show('Camera stopped (tab hidden)');
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);

  window.addEventListener('pagehide', () => {
    stopLiveSession();
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (activeImage) {
      activeImage.bitmap.close();
      activeImage = null;
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('keydown', onGlobalKeyDown);
    themeBtn.removeEventListener('click', onThemeClick);
    workerClient.destroy();
  });
}

bootstrap();
