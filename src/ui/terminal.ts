/**
 * Minimal terminal window component, glyph-measured scaling, reveal animation, and fullscreen view.
 * Main exports: renderTerminalShell.
 * Implements PROJECT.md Sections 6 & 7 and D-004.
 */

/** Renders the P0 minimal terminal window shell with empty state. */
export function renderTerminalShell(container: HTMLElement): void {
  const windowEl = document.createElement('section');
  windowEl.className = 'terminal-window';
  windowEl.setAttribute('aria-label', 'ASCII terminal output');

  const titlebar = document.createElement('header');
  titlebar.className = 'terminal-titlebar';

  const dots = document.createElement('div');
  dots.className = 'terminal-dots';
  dots.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'terminal-dot';
    dots.append(dot);
  }

  const title = document.createElement('span');
  title.className = 'terminal-title';
  title.textContent = '~/asciify';

  const spacer = document.createElement('div');
  spacer.className = 'terminal-actions';
  spacer.setAttribute('aria-hidden', 'true');

  titlebar.append(dots, title, spacer);

  const body = document.createElement('div');
  body.className = 'terminal-body';

  const emptyLine = document.createElement('p');
  emptyLine.className = 'terminal-empty';

  const promptText = document.createTextNode('$ drop an image or press Go live');
  const cursor = document.createElement('span');
  cursor.className = 'terminal-cursor';
  cursor.setAttribute('aria-hidden', 'true');

  emptyLine.append(promptText, cursor);
  body.append(emptyLine);
  windowEl.append(titlebar, body);

  container.replaceChildren(windowEl);
}

// TODO(P2-02): Add line-by-line reveal animation, scan lines, error state, and fullscreen toggle.
// TODO(P2-03): Add ResizeObserver + Canvas measureText glyph scaling and pinch/zoom support.
// TODO(P6-03): Add canvas-based Color ASCII renderer.
