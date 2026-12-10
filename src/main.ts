/**
 * Application bootstrapper, event wiring, worker lifecycle, debounced conversion, and shortcuts.
 * Main exports: none (side-effect entry module).
 * Implements PROJECT.md Sections 2, 4, 5, and 8.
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
} from './converter/convert';
import { createDefaultSettings } from './state';
import { createControlsPanel } from './ui/controls';
import { createDropzone } from './ui/dropzone';
import { createTerminal } from './ui/terminal';

/** Temporary P2 main-thread ImageBitmap -> ImageData converter (moved to Web Worker in P3-03). */
function extractDownscaledImageData(
  bitmap: ImageBitmap,
  cols: number,
  rows: number,
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, cols, rows);
  return ctx.getImageData(0, 0, cols, rows);
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Missing #app root element.');
  }

  const settings = createDefaultSettings(window.innerWidth);
  document.documentElement.setAttribute('data-theme', settings.theme);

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

  const dropzone = createDropzone(
    {
      onImageDecoded: ({ bitmap, fileName }) => {
        try {
          const { cols, rows } = computeTargetDimensions(
            bitmap.width,
            bitmap.height,
            settings.cols,
          );
          const imageData = extractDownscaledImageData(bitmap, cols, rows);
          const result = convertGridToAscii(imageData, settings);
          terminal.renderAscii({
            text: result.text,
            cols: result.cols,
            rows: result.rows,
            title: `~/asciify — ${fileName}`,
            animate: true,
          });
        } catch {
          terminal.renderError('Failed to process image pixels.');
        } finally {
          bitmap.close();
        }
      },
      onError: (message) => {
        terminal.renderError(message);
      },
    },
    terminal.element,
  );

  const controlsPanel = createControlsPanel(dropzone.element);
  panelHost.append(controlsPanel.element);

  workspace.append(panelHost, terminalHost);
  shell.append(header, workspace);
  root.replaceChildren(shell);
}

bootstrap();

// TODO(P3-03): Wire Web Worker pool/restart and monotonic requestId tracking.
// TODO(P3-04): Wire 16 ms debounced image conversion on settings changes.
// TODO(P4-01): Wire [Upload] / [Go live] tabs, visibilitychange, and pagehide cleanup.
// TODO(P5-03): Wire theme toggle and guarded keyboard shortcuts (C, S, I, L, Esc).
