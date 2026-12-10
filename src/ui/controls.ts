/**
 * Adjustment controls panel, mobile bottom sheet, and upload section host.
 * Main exports: ControlsPanelController, createControlsPanel.
 * Implements PROJECT.md Sections 2, 5, 7, and 8.
 */

export interface ControlsPanelController {
  readonly element: HTMLElement;
  setSheetExpanded: (expanded: boolean) => void;
  destroy: () => void;
}

/** Creates the controls panel shell with mobile bottom-sheet drag/tap behavior. */
export function createControlsPanel(uploadContent: HTMLElement): ControlsPanelController {
  const section = document.createElement('section');
  section.className = 'control-panel';
  section.setAttribute('aria-label', 'ASCII conversion controls');

  const handleBtn = document.createElement('button');
  handleBtn.type = 'button';
  handleBtn.className = 'sheet-handle-bar';
  handleBtn.setAttribute('aria-expanded', 'false');
  handleBtn.setAttribute('aria-label', 'Toggle upload and controls sheet');

  const grabber = document.createElement('span');
  grabber.className = 'sheet-grabber';
  grabber.setAttribute('aria-hidden', 'true');

  const handleLabel = document.createElement('span');
  handleLabel.className = 'sheet-handle-label';
  handleLabel.textContent = 'Upload & controls';

  handleBtn.append(grabber, handleLabel);

  const body = document.createElement('div');
  body.className = 'sheet-body';

  const uploadGroup = document.createElement('div');
  uploadGroup.className = 'panel-group';
  uploadGroup.append(uploadContent);

  const controlsPlaceholderGroup = document.createElement('div');
  controlsPlaceholderGroup.className = 'panel-group';

  const placeholderHeading = document.createElement('h2');
  placeholderHeading.className = 'panel-section-title';
  placeholderHeading.textContent = 'Adjustments';

  const placeholderText = document.createElement('p');
  placeholderText.className = 'panel-placeholder';
  placeholderText.textContent = 'Width, ramp, contrast, brightness, and invert controls arrive in Phase 3.';

  controlsPlaceholderGroup.append(placeholderHeading, placeholderText);

  const privacy = document.createElement('p');
  privacy.className = 'panel-privacy';
  privacy.textContent = 'Processed on your device. Nothing is uploaded.';

  body.append(uploadGroup, controlsPlaceholderGroup, privacy);
  section.append(handleBtn, body);

  let expanded = false;
  let dragStartY: number | null = null;
  let dragged = false;

  function setSheetExpanded(next: boolean): void {
    expanded = next;
    section.classList.toggle('is-expanded', expanded);
    handleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    handleLabel.textContent = expanded ? 'Close controls' : 'Upload & controls';
  }

  const onHandleClick = (): void => {
    if (dragged) {
      dragged = false;
      return;
    }
    setSheetExpanded(!expanded);
  };

  const onPointerDown = (event: PointerEvent): void => {
    dragStartY = event.clientY;
    dragged = false;
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (dragStartY === null) return;
    const delta = event.clientY - dragStartY;
    if (Math.abs(delta) > 28) {
      dragged = true;
      setSheetExpanded(delta < 0);
      dragStartY = null;
    }
  };

  const onPointerUp = (): void => {
    dragStartY = null;
  };

  handleBtn.addEventListener('click', onHandleClick);
  handleBtn.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  return {
    element: section,
    setSheetExpanded,
    destroy: () => {
      handleBtn.removeEventListener('click', onHandleClick);
      handleBtn.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}

// TODO(P3-02): Render width, charset/custom, contrast, brightness, invert, and reset controls.
// TODO(P6-04): Add color, edges, and dither toggles.
