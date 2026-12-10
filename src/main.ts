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

import { createDefaultSettings } from './state';
import { renderControlsShell } from './ui/controls';
import { renderTerminalShell } from './ui/terminal';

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

  renderControlsShell(panelHost);
  renderTerminalShell(terminalHost);

  workspace.append(panelHost, terminalHost);
  shell.append(header, workspace);
  root.replaceChildren(shell);
}

bootstrap();

// TODO(P3-03): Wire Web Worker pool/restart and monotonic requestId tracking.
// TODO(P3-04): Wire 16 ms debounced image conversion on settings changes.
// TODO(P4-01): Wire [Upload] / [Go live] tabs, visibilitychange, and pagehide cleanup.
// TODO(P5-03): Wire theme toggle and guarded keyboard shortcuts (C, S, I, L, Esc).
