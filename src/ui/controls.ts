/**
 * Adjustment controls panel, mobile bottom sheet, and reset actions.
 * Main exports: renderControlsShell.
 * Implements PROJECT.md Sections 2, 5, 7, and 8.
 */

/** Renders the P0 controls panel shell. */
export function renderControlsShell(container: HTMLElement): void {
  const section = document.createElement('section');
  section.className = 'control-panel';
  section.setAttribute('aria-label', 'ASCII conversion controls');

  const heading = document.createElement('p');
  heading.className = 'panel-placeholder';
  heading.textContent = 'Controls & upload options will appear here in Phases 2–3.';

  const privacy = document.createElement('p');
  privacy.className = 'panel-privacy';
  privacy.textContent = 'Processed on your device. Nothing is uploaded.';

  section.append(heading, privacy);
  container.replaceChildren(section);
}

// TODO(P2-04): Add mobile bottom-sheet container and >=44px tap targets.
// TODO(P3-02): Render width, charset/custom, contrast, brightness, invert, and reset controls.
// TODO(P6-04): Add color, edges, and dither toggles.
