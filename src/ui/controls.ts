/**
 * Adjustment controls panel, mobile bottom sheet, and upload/live section host.
 * Main exports: ControlsPanelController, createControlsPanel.
 * Implements PROJECT.md Sections 2, 5, 7, and 8.
 */
import { MAX_COLS, MAX_LIVE_COLS, MIN_COLS } from '../converter/convert';
import { isValidCustomRamp, type RampId } from '../converter/ramps';
import type { FpsCap } from '../live/loop';
import { MAX_RECORD_SECONDS, type RecordingStatus } from '../live/recorder';
import type { AppSettings, SettingsStore } from '../state';

export interface LiveControlsCallbacks {
  readonly onToggleStartStop: () => void;
  readonly onSwitchCamera: () => void;
  readonly onMirrorChange: (mirror: boolean) => void;
  readonly onFpsCapChange: (fps: FpsCap) => void;
  readonly onSnapshot: () => void;
  readonly onToggleRecord: () => void;
}

export interface LiveControlsController {
  readonly element: HTMLElement;
  setStreaming: (streaming: boolean) => void;
  setMirror: (mirror: boolean) => void;
  setRecordingStatus: (status: RecordingStatus) => void;
  destroy: () => void;
}

/** Creates the live webcam control group rendered under the [Go live] tab. */
export function createLiveControls(callbacks: LiveControlsCallbacks): LiveControlsController {
  const root = document.createElement('div');
  root.className = 'live-controls';

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'btn btn-primary live-primary-btn';
  startBtn.textContent = 'Start camera';
  startBtn.setAttribute('aria-label', 'Start camera');

  const actionGrid = document.createElement('div');
  actionGrid.className = 'live-action-grid';

  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.className = 'btn btn-secondary';
  switchBtn.textContent = 'Switch camera';
  switchBtn.disabled = true;
  switchBtn.setAttribute('aria-label', 'Switch camera');

  const snapshotBtn = document.createElement('button');
  snapshotBtn.type = 'button';
  snapshotBtn.className = 'btn btn-secondary';
  snapshotBtn.textContent = 'Snapshot';
  snapshotBtn.disabled = true;
  snapshotBtn.setAttribute('aria-label', 'Snapshot current frame');

  const recordBtn = document.createElement('button');
  recordBtn.type = 'button';
  recordBtn.className = 'btn btn-secondary live-record-btn';
  recordBtn.textContent = 'Record';
  recordBtn.disabled = true;
  recordBtn.setAttribute('aria-label', 'Record ASCII video');

  const fpsSelect = document.createElement('select');
  fpsSelect.className = 'control-select';
  fpsSelect.setAttribute('aria-label', 'FPS cap');
  for (const fps of [15, 24, 30] as const) {
    const opt = document.createElement('option');
    opt.value = String(fps);
    opt.textContent = `${fps} fps cap`;
    if (fps === 24) opt.selected = true;
    fpsSelect.append(opt);
  }

  actionGrid.append(switchBtn, fpsSelect, snapshotBtn, recordBtn);

  const mirrorLabel = document.createElement('label');
  mirrorLabel.className = 'toggle-label';
  mirrorLabel.htmlFor = 'ctrl-live-mirror';
  const mirrorInput = document.createElement('input');
  mirrorInput.id = 'ctrl-live-mirror';
  mirrorInput.type = 'checkbox';
  mirrorInput.className = 'toggle-checkbox';
  mirrorInput.checked = true;
  const mirrorText = document.createElement('span');
  mirrorText.textContent = 'Mirror camera';
  mirrorLabel.append(mirrorInput, mirrorText);

  root.append(startBtn, actionGrid, mirrorLabel);

  const onStartClick = (): void => callbacks.onToggleStartStop();
  const onSwitchClick = (): void => callbacks.onSwitchCamera();
  const onSnapshotClick = (): void => callbacks.onSnapshot();
  const onRecordClick = (): void => callbacks.onToggleRecord();
  const onMirrorChange = (): void => callbacks.onMirrorChange(mirrorInput.checked);
  const onFpsChange = (): void => {
    const parsed = Number(fpsSelect.value);
    const fps: FpsCap = parsed === 15 || parsed === 30 ? parsed : 24;
    callbacks.onFpsCapChange(fps);
  };

  startBtn.addEventListener('click', onStartClick);
  switchBtn.addEventListener('click', onSwitchClick);
  snapshotBtn.addEventListener('click', onSnapshotClick);
  recordBtn.addEventListener('click', onRecordClick);
  mirrorInput.addEventListener('change', onMirrorChange);
  fpsSelect.addEventListener('change', onFpsChange);

  function formatSeconds(sec: number): string {
    return `00:${String(sec).padStart(2, '0')}`;
  }

  return {
    element: root,
    setStreaming: (streaming) => {
      startBtn.textContent = streaming ? 'Stop camera' : 'Start camera';
      startBtn.setAttribute('aria-label', streaming ? 'Stop camera' : 'Start camera');
      switchBtn.disabled = !streaming;
      snapshotBtn.disabled = !streaming;
      recordBtn.disabled = !streaming;
    },
    setMirror: (mirror) => {
      mirrorInput.checked = mirror;
    },
    setRecordingStatus: (status) => {
      recordBtn.classList.toggle('is-recording', status.active);
      if (status.active) {
        recordBtn.textContent = `Stop ${formatSeconds(status.elapsedSeconds)} / ${formatSeconds(MAX_RECORD_SECONDS)}`;
      } else {
        recordBtn.textContent = 'Record';
      }
    },
    destroy: () => {
      startBtn.removeEventListener('click', onStartClick);
      switchBtn.removeEventListener('click', onSwitchClick);
      snapshotBtn.removeEventListener('click', onSnapshotClick);
      recordBtn.removeEventListener('click', onRecordClick);
      mirrorInput.removeEventListener('change', onMirrorChange);
      fpsSelect.removeEventListener('change', onFpsChange);
    },
  };
}

export interface ControlsPanelController {
  readonly element: HTMLElement;
  readonly tabsSlot: HTMLElement;
  readonly sourceSlot: HTMLElement;
  readonly exportSlot: HTMLElement;
  setSheetExpanded: (expanded: boolean) => void;
  setLiveMode: (isLive: boolean) => void;
  destroy: () => void;
}

const RAMP_OPTIONS: ReadonlyArray<{ readonly id: RampId; readonly label: string }> = [
  { id: 'standard', label: 'Standard (@%#*+=-:. )' },
  { id: 'detailed', label: 'Detailed (70 chars)' },
  { id: 'blocks', label: 'Blocks (█▓▒░ )' },
  { id: 'digits', label: 'Digits (8096532741 )' },
  { id: 'letters', label: 'Letters (MWNBH...)' },
  { id: 'binary', label: 'Binary (10 )' },
  { id: 'custom', label: 'Custom...' },
];

/** Creates the controls panel with responsive bottom sheet, sliders, ramp selector, and reset. */
export function createControlsPanel(
  store: SettingsStore,
  uploadContent: HTMLElement,
): ControlsPanelController {
  const section = document.createElement('section');
  section.className = 'control-panel';
  section.setAttribute('aria-label', 'ASCII conversion controls');

  const handleBtn = document.createElement('button');
  handleBtn.type = 'button';
  handleBtn.className = 'sheet-handle-bar';
  handleBtn.setAttribute('aria-expanded', 'false');

  const grabber = document.createElement('span');
  grabber.className = 'sheet-grabber';
  grabber.setAttribute('aria-hidden', 'true');

  const handleLabel = document.createElement('span');
  handleLabel.className = 'sheet-handle-label';
  handleLabel.textContent = 'Upload & controls';

  handleBtn.append(grabber, handleLabel);

  const body = document.createElement('div');
  body.className = 'sheet-body';

  const tabsSlot = document.createElement('div');
  tabsSlot.className = 'panel-tabs-slot';

  const sourceSlot = document.createElement('div');
  sourceSlot.className = 'panel-group panel-source-slot';
  sourceSlot.append(uploadContent);

  // Adjustments grid
  const controlsGroup = document.createElement('div');
  controlsGroup.className = 'panel-group panel-adjustments';

  // Width (cols)
  const colsRow = document.createElement('div');
  colsRow.className = 'control-row';
  const colsHeader = document.createElement('div');
  colsHeader.className = 'control-header';
  const colsLabel = document.createElement('label');
  colsLabel.htmlFor = 'ctrl-cols';
  colsLabel.textContent = 'Width';
  const colsValue = document.createElement('span');
  colsValue.className = 'control-value';
  colsHeader.append(colsLabel, colsValue);

  const colsInput = document.createElement('input');
  colsInput.id = 'ctrl-cols';
  colsInput.type = 'range';
  colsInput.className = 'control-slider';
  colsInput.min = String(MIN_COLS);
  colsInput.max = String(MAX_COLS);
  colsInput.step = '1';
  colsInput.setAttribute('aria-label', 'Width in columns');
  colsRow.append(colsHeader, colsInput);

  // Character set select + custom field
  const rampRow = document.createElement('div');
  rampRow.className = 'control-row';
  const rampLabel = document.createElement('label');
  rampLabel.htmlFor = 'ctrl-ramp';
  rampLabel.textContent = 'Character set';

  const rampSelect = document.createElement('select');
  rampSelect.id = 'ctrl-ramp';
  rampSelect.className = 'control-select';
  rampSelect.setAttribute('aria-label', 'Character set');
  for (const opt of RAMP_OPTIONS) {
    const option = document.createElement('option');
    option.value = opt.id;
    option.textContent = opt.label;
    rampSelect.append(option);
  }
  rampRow.append(rampLabel, rampSelect);

  const customRow = document.createElement('div');
  customRow.className = 'control-row';
  const customLabel = document.createElement('label');
  customLabel.htmlFor = 'ctrl-custom-ramp';
  customLabel.textContent = 'Custom characters (dark → light)';
  const customInput = document.createElement('input');
  customInput.id = 'ctrl-custom-ramp';
  customInput.type = 'text';
  customInput.className = 'control-input';
  customInput.placeholder = '@#+-:. ';
  customInput.setAttribute('aria-label', 'Custom character ramp');
  const customHint = document.createElement('span');
  customHint.className = 'control-hint';
  customHint.textContent = 'Enter at least 2 unique characters (falling back to Standard).';
  customHint.hidden = true;
  customRow.append(customLabel, customInput, customHint);

  // Contrast
  const contrastRow = document.createElement('div');
  contrastRow.className = 'control-row';
  const contrastHeader = document.createElement('div');
  contrastHeader.className = 'control-header';
  const contrastLabel = document.createElement('label');
  contrastLabel.htmlFor = 'ctrl-contrast';
  contrastLabel.textContent = 'Contrast';
  const contrastValue = document.createElement('span');
  contrastValue.className = 'control-value';
  contrastHeader.append(contrastLabel, contrastValue);

  const contrastInput = document.createElement('input');
  contrastInput.id = 'ctrl-contrast';
  contrastInput.type = 'range';
  contrastInput.className = 'control-slider';
  contrastInput.min = '-100';
  contrastInput.max = '100';
  contrastInput.step = '1';
  contrastInput.setAttribute('aria-label', 'Contrast');
  contrastRow.append(contrastHeader, contrastInput);

  // Brightness
  const brightnessRow = document.createElement('div');
  brightnessRow.className = 'control-row';
  const brightnessHeader = document.createElement('div');
  brightnessHeader.className = 'control-header';
  const brightnessLabel = document.createElement('label');
  brightnessLabel.htmlFor = 'ctrl-brightness';
  brightnessLabel.textContent = 'Brightness';
  const brightnessValue = document.createElement('span');
  brightnessValue.className = 'control-value';
  brightnessHeader.append(brightnessLabel, brightnessValue);

  const brightnessInput = document.createElement('input');
  brightnessInput.id = 'ctrl-brightness';
  brightnessInput.type = 'range';
  brightnessInput.className = 'control-slider';
  brightnessInput.min = '-100';
  brightnessInput.max = '100';
  brightnessInput.step = '1';
  brightnessInput.setAttribute('aria-label', 'Brightness');
  brightnessRow.append(brightnessHeader, brightnessInput);

  // Toggles row (Invert + P6 hooks)
  const togglesRow = document.createElement('div');
  togglesRow.className = 'control-toggles';

  const invertLabel = document.createElement('label');
  invertLabel.className = 'toggle-label';
  invertLabel.htmlFor = 'ctrl-invert';
  const invertInput = document.createElement('input');
  invertInput.id = 'ctrl-invert';
  invertInput.type = 'checkbox';
  invertInput.className = 'toggle-checkbox';
  const invertText = document.createElement('span');
  invertText.textContent = 'Invert';
  invertLabel.append(invertInput, invertText);

  const colorLabel = document.createElement('label');
  colorLabel.className = 'toggle-label';
  colorLabel.htmlFor = 'ctrl-color';
  const colorInput = document.createElement('input');
  colorInput.id = 'ctrl-color';
  colorInput.type = 'checkbox';
  colorInput.className = 'toggle-checkbox';
  const colorText = document.createElement('span');
  colorText.textContent = 'Color';
  colorLabel.append(colorInput, colorText);

  const edgesLabel = document.createElement('label');
  edgesLabel.className = 'toggle-label';
  edgesLabel.htmlFor = 'ctrl-edges';
  const edgesInput = document.createElement('input');
  edgesInput.id = 'ctrl-edges';
  edgesInput.type = 'checkbox';
  edgesInput.className = 'toggle-checkbox';
  const edgesText = document.createElement('span');
  edgesText.textContent = 'Edges';
  edgesLabel.append(edgesInput, edgesText);

  const ditherLabel = document.createElement('label');
  ditherLabel.className = 'toggle-label';
  ditherLabel.htmlFor = 'ctrl-dither';
  const ditherInput = document.createElement('input');
  ditherInput.id = 'ctrl-dither';
  ditherInput.type = 'checkbox';
  ditherInput.className = 'toggle-checkbox';
  const ditherText = document.createElement('span');
  ditherText.textContent = 'Dither';
  ditherLabel.append(ditherInput, ditherText);

  togglesRow.append(invertLabel, colorLabel, edgesLabel, ditherLabel);

  // Action buttons row (Reset)
  const actionRow = document.createElement('div');
  actionRow.className = 'control-actions';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary control-reset-btn';
  resetBtn.textContent = 'Reset settings';
  resetBtn.setAttribute('aria-label', 'Reset settings');
  actionRow.append(resetBtn);

  controlsGroup.append(
    colsRow,
    rampRow,
    customRow,
    contrastRow,
    brightnessRow,
    togglesRow,
    actionRow,
  );

  const exportSlot = document.createElement('div');
  exportSlot.className = 'panel-group panel-export-slot';

  const privacy = document.createElement('p');
  privacy.className = 'panel-privacy';
  privacy.textContent = 'Processed on your device. Nothing is uploaded.';

  body.append(tabsSlot, sourceSlot, controlsGroup, exportSlot, privacy);
  section.append(handleBtn, body);

  let expanded = false;
  let dragStartY: number | null = null;
  let dragged = false;
  let liveModeActive = false;

  function syncFromSettings(settings: AppSettings): void {
    const maxCols = liveModeActive ? MAX_LIVE_COLS : MAX_COLS;
    colsInput.max = String(maxCols);
    const effectiveCols = Math.min(maxCols, settings.cols);
    colsInput.value = String(effectiveCols);
    colsValue.textContent = `${effectiveCols} cols`;

    rampSelect.value = settings.rampId;
    customRow.hidden = settings.rampId !== 'custom';
    if (customInput.value !== settings.customRamp) {
      customInput.value = settings.customRamp;
    }
    customHint.hidden =
      settings.rampId !== 'custom' || isValidCustomRamp(settings.customRamp);

    contrastInput.value = String(settings.contrast);
    contrastValue.textContent = String(settings.contrast);

    brightnessInput.value = String(settings.brightness);
    brightnessValue.textContent = String(settings.brightness);

    invertInput.checked = settings.invert;
    colorInput.checked = settings.color;
    edgesInput.checked = settings.edges;
    ditherInput.checked = settings.dither;
  }

  function setSheetExpanded(next: boolean): void {
    expanded = next;
    section.classList.toggle('is-expanded', expanded);
    handleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    handleLabel.textContent = expanded ? 'Close controls' : 'Upload & controls';
  }

  function setLiveMode(isLive: boolean): void {
    liveModeActive = isLive;
    syncFromSettings(store.get());
  }

  const onColsInput = (): void => {
    store.update({ cols: Number(colsInput.value) });
  };
  const onRampChange = (): void => {
    store.update({ rampId: rampSelect.value as RampId });
  };
  const onCustomInput = (): void => {
    store.update({ customRamp: customInput.value });
  };
  const onContrastInput = (): void => {
    store.update({ contrast: Number(contrastInput.value) });
  };
  const onBrightnessInput = (): void => {
    store.update({ brightness: Number(brightnessInput.value) });
  };
  const onInvertChange = (): void => {
    store.update({ invert: invertInput.checked });
  };
  const onColorChange = (): void => {
    store.update({ color: colorInput.checked });
  };
  const onEdgesChange = (): void => {
    store.update({ edges: edgesInput.checked });
  };
  const onDitherChange = (): void => {
    store.update({ dither: ditherInput.checked });
  };
  const onResetClick = (): void => {
    store.reset();
  };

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

  colsInput.addEventListener('input', onColsInput);
  rampSelect.addEventListener('change', onRampChange);
  customInput.addEventListener('input', onCustomInput);
  contrastInput.addEventListener('input', onContrastInput);
  brightnessInput.addEventListener('input', onBrightnessInput);
  invertInput.addEventListener('change', onInvertChange);
  colorInput.addEventListener('change', onColorChange);
  edgesInput.addEventListener('change', onEdgesChange);
  ditherInput.addEventListener('change', onDitherChange);
  resetBtn.addEventListener('click', onResetClick);

  handleBtn.addEventListener('click', onHandleClick);
  handleBtn.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  const unsubscribe = store.subscribe((next) => {
    syncFromSettings(next);
  });

  syncFromSettings(store.get());

  return {
    element: section,
    tabsSlot,
    sourceSlot,
    exportSlot,
    setSheetExpanded,
    setLiveMode,
    destroy: () => {
      unsubscribe();
      colsInput.removeEventListener('input', onColsInput);
      rampSelect.removeEventListener('change', onRampChange);
      customInput.removeEventListener('input', onCustomInput);
      contrastInput.removeEventListener('input', onContrastInput);
      brightnessInput.removeEventListener('input', onBrightnessInput);
      invertInput.removeEventListener('change', onInvertChange);
      colorInput.removeEventListener('change', onColorChange);
      edgesInput.removeEventListener('change', onEdgesChange);
      ditherInput.removeEventListener('change', onDitherChange);
      resetBtn.removeEventListener('click', onResetClick);
      handleBtn.removeEventListener('click', onHandleClick);
      handleBtn.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}
