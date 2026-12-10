/**
 * Minimal terminal window component, glyph-measured scaling, reveal animation, zoom, and fullscreen.
 * Main exports: TerminalRenderOptions, TerminalController, createTerminal, measureMonospaceGlyphRatio.
 * Implements PROJECT.md Sections 6 & 7 and D-004.
 */

export interface TerminalRenderOptions {
  readonly text: string;
  readonly cols: number;
  readonly rows: number;
  readonly colors?: Uint8ClampedArray;
  readonly title?: string;
  readonly animate?: boolean;
  readonly isLive?: boolean;
}

export interface TerminalController {
  readonly element: HTMLElement;
  setTitle: (title: string) => void;
  renderEmpty: (title?: string) => void;
  renderError: (message: string, title?: string) => void;
  renderAscii: (options: TerminalRenderOptions) => void;
  setZoom: (zoom: number) => void;
  toggleFullscreen: () => Promise<void>;
  remeasure: () => void;
  destroy: () => void;
}

const DEFAULT_GLYPH_RATIO = 0.6;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const REVEAL_TARGET_FRAMES = 16;

let cachedGlyphRatio: number | null = null;

/** Measures JetBrains Mono character width-to-font-size ratio via Canvas 2D measureText (D-004). */
export function measureMonospaceGlyphRatio(forceRefresh = false): number {
  if (cachedGlyphRatio !== null && !forceRefresh) {
    return cachedGlyphRatio;
  }
  if (typeof document === 'undefined') {
    return DEFAULT_GLYPH_RATIO;
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return DEFAULT_GLYPH_RATIO;
  }
  const sampleSize = 100;
  ctx.font = `${sampleSize}px "JetBrains Mono", ui-monospace, monospace`;
  const width = ctx.measureText('M').width;
  if (!Number.isFinite(width) || width <= 0) {
    return DEFAULT_GLYPH_RATIO;
  }
  cachedGlyphRatio = width / sampleSize;
  return cachedGlyphRatio;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Creates the minimal terminal window component and binds ResizeObserver + zoom + fullscreen. */
export function createTerminal(): TerminalController {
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

  const titleEl = document.createElement('span');
  titleEl.className = 'terminal-title';
  titleEl.textContent = '~/asciify';

  const actions = document.createElement('div');
  actions.className = 'terminal-actions';

  const zoomGroup = document.createElement('div');
  zoomGroup.className = 'terminal-zoom-group';
  zoomGroup.hidden = true;

  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = 'terminal-icon-btn';
  zoomOutBtn.textContent = '−';
  zoomOutBtn.setAttribute('aria-label', 'Zoom out ASCII');

  const zoomResetBtn = document.createElement('button');
  zoomResetBtn.type = 'button';
  zoomResetBtn.className = 'terminal-icon-btn terminal-zoom-label';
  zoomResetBtn.textContent = '1x';
  zoomResetBtn.setAttribute('aria-label', 'Reset zoom to 1x');

  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = 'terminal-icon-btn';
  zoomInBtn.textContent = '+';
  zoomInBtn.setAttribute('aria-label', 'Zoom in ASCII');

  zoomGroup.append(zoomOutBtn, zoomResetBtn, zoomInBtn);

  const fullscreenBtn = document.createElement('button');
  fullscreenBtn.type = 'button';
  fullscreenBtn.className = 'terminal-icon-btn';
  fullscreenBtn.textContent = 'Full';
  fullscreenBtn.setAttribute('aria-label', 'Full screen terminal');
  fullscreenBtn.setAttribute('aria-pressed', 'false');

  actions.append(zoomGroup, fullscreenBtn);
  titlebar.append(dots, titleEl, actions);

  const body = document.createElement('div');
  body.className = 'terminal-body';

  const scanlines = document.createElement('div');
  scanlines.className = 'terminal-scanlines';
  scanlines.setAttribute('aria-hidden', 'true');

  const viewport = document.createElement('div');
  viewport.className = 'terminal-viewport';

  const emptyEl = document.createElement('p');
  emptyEl.className = 'terminal-empty';
  const emptyPrompt = document.createTextNode('$ drop an image or press Go live');
  const emptyCursor = document.createElement('span');
  emptyCursor.className = 'terminal-cursor';
  emptyCursor.setAttribute('aria-hidden', 'true');
  emptyEl.append(emptyPrompt, emptyCursor);

  const errorEl = document.createElement('p');
  errorEl.className = 'terminal-error';
  errorEl.setAttribute('role', 'status');
  errorEl.setAttribute('aria-live', 'polite');
  errorEl.hidden = true;

  const outputWrap = document.createElement('div');
  outputWrap.className = 'terminal-output-wrap';
  outputWrap.hidden = true;

  const preEl = document.createElement('pre');
  preEl.className = 'terminal-ascii';
  preEl.setAttribute('aria-label', 'Generated ASCII art');

  const colorCanvas = document.createElement('canvas');
  colorCanvas.className = 'terminal-color-canvas';
  colorCanvas.setAttribute('aria-label', 'Generated color ASCII art');
  colorCanvas.hidden = true;

  const outputCursor = document.createElement('span');
  outputCursor.className = 'terminal-cursor';
  outputCursor.setAttribute('aria-hidden', 'true');

  outputWrap.append(preEl, colorCanvas, outputCursor);
  viewport.append(emptyEl, errorEl, outputWrap);
  body.append(viewport, scanlines);
  windowEl.append(titlebar, body);

  let currentCols = 120;
  let currentZoom = 1;
  let glyphRatio = measureMonospaceGlyphRatio();
  let revealRafId: number | null = null;
  let isCssFullscreen = false;
  let activeColorFrame: {
    readonly text: string;
    readonly cols: number;
    readonly rows: number;
    readonly colors: Uint8ClampedArray;
  } | null = null;

  // Touch pinch-zoom state
  let initialPinchDistance: number | null = null;
  let initialPinchZoom = 1;

  function cancelReveal(): void {
    if (revealRafId !== null) {
      cancelAnimationFrame(revealRafId);
      revealRafId = null;
    }
  }

  function drawColorCanvas(effectiveFontSize: number): void {
    if (!activeColorFrame) return;
    const ctx = colorCanvas.getContext('2d');
    if (!ctx) return;

    const { text, cols, rows, colors } = activeColorFrame;
    const cellW = effectiveFontSize * glyphRatio;
    const lineH = effectiveFontSize;
    const cssWidth = Math.max(1, Math.ceil(cols * cellW));
    const cssHeight = Math.max(1, Math.ceil(rows * lineH));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    colorCanvas.width = Math.max(1, Math.round(cssWidth * dpr));
    colorCanvas.height = Math.max(1, Math.round(cssHeight * dpr));
    colorCanvas.style.width = `${cssWidth}px`;
    colorCanvas.style.height = `${cssHeight}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const themeBg =
      document.documentElement.getAttribute('data-theme') === 'light' ? '#FFFFFF' : '#141416';
    ctx.fillStyle = themeBg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    ctx.font = `${effectiveFontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const lines = text.split('\n');
    for (let y = 0; y < lines.length; y += 1) {
      const chars = Array.from(lines[y] ?? '');
      const py = y * lineH;
      for (let x = 0; x < chars.length; x += 1) {
        const ch = chars[x] ?? ' ';
        if (ch === ' ') continue;
        const cIdx = (y * cols + x) * 3;
        const r = colors[cIdx] ?? 237;
        const g = colors[cIdx + 1] ?? 237;
        const b = colors[cIdx + 2] ?? 237;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(ch, x * cellW, py);
      }
    }
  }

  function updateFontSize(): void {
    const bodyStyles = getComputedStyle(body);
    const padLeft = Number.parseFloat(bodyStyles.paddingLeft) || 0;
    const padRight = Number.parseFloat(bodyStyles.paddingRight) || 0;
    const availableWidth = Math.max(120, body.clientWidth - padLeft - padRight);
    const baseFontSize = availableWidth / (Math.max(1, currentCols) * glyphRatio);
    const effectiveFontSize = Math.max(1, baseFontSize * currentZoom);

    preEl.style.fontSize = `${effectiveFontSize.toFixed(3)}px`;
    viewport.classList.toggle('is-zoomed', currentZoom > 1.01);
    zoomResetBtn.textContent = `${currentZoom.toFixed(currentZoom % 1 === 0 ? 0 : 1)}x`;

    if (activeColorFrame && !colorCanvas.hidden) {
      drawColorCanvas(effectiveFontSize);
    }
  }

  function setZoom(zoom: number): void {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    currentZoom = Math.round(clamped * 10) / 10;
    updateFontSize();
  }

  function setTitle(title: string): void {
    titleEl.textContent = title;
  }

  function renderEmpty(title = '~/asciify'): void {
    cancelReveal();
    activeColorFrame = null;
    setTitle(title);
    windowEl.classList.remove('is-live');
    emptyEl.hidden = false;
    errorEl.hidden = true;
    outputWrap.hidden = true;
    zoomGroup.hidden = true;
    preEl.hidden = false;
    colorCanvas.hidden = true;
    preEl.textContent = '';
    setZoom(1);
  }

  function renderError(message: string, title = '~/asciify — error'): void {
    cancelReveal();
    activeColorFrame = null;
    setTitle(title);
    windowEl.classList.remove('is-live');
    emptyEl.hidden = true;
    outputWrap.hidden = true;
    zoomGroup.hidden = true;
    preEl.hidden = false;
    colorCanvas.hidden = true;
    errorEl.hidden = false;
    errorEl.replaceChildren();
    errorEl.append(document.createTextNode(`$ error: ${message}`));
    const cursor = document.createElement('span');
    cursor.className = 'terminal-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    errorEl.append(cursor);
  }

  function renderAscii(options: TerminalRenderOptions): void {
    cancelReveal();
    currentCols = Math.max(1, options.cols);
    setTitle(options.title ?? '~/asciify');
    windowEl.classList.toggle('is-live', Boolean(options.isLive));

    emptyEl.hidden = true;
    errorEl.hidden = true;
    outputWrap.hidden = false;
    zoomGroup.hidden = false;

    const hasColors =
      options.colors !== undefined &&
      options.colors.length >= options.cols * options.rows * 3;

    if (hasColors && options.colors) {
      activeColorFrame = {
        text: options.text,
        cols: options.cols,
        rows: options.rows,
        colors: options.colors,
      };
      preEl.textContent = '';
      preEl.hidden = true;
      colorCanvas.hidden = false;
      updateFontSize();
      return;
    }

    activeColorFrame = null;
    preEl.hidden = false;
    colorCanvas.hidden = true;
    updateFontSize();

    const shouldAnimate =
      options.animate === true && !options.isLive && !prefersReducedMotion();

    if (!shouldAnimate) {
      preEl.textContent = options.text;
      return;
    }

    const lines = options.text.split('\n');
    const step = Math.max(1, Math.ceil(lines.length / REVEAL_TARGET_FRAMES));
    let visibleCount = step;

    const tick = (): void => {
      if (visibleCount >= lines.length) {
        preEl.textContent = options.text;
        revealRafId = null;
        return;
      }
      preEl.textContent = lines.slice(0, visibleCount).join('\n');
      visibleCount += step;
      revealRafId = requestAnimationFrame(tick);
    };

    preEl.textContent = lines.slice(0, Math.min(lines.length, step)).join('\n');
    if (step < lines.length) {
      visibleCount = step * 2;
      revealRafId = requestAnimationFrame(tick);
    }
  }

  function syncFullscreenButtonState(active: boolean): void {
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fullscreenBtn.textContent = active ? 'Exit' : 'Full';
    fullscreenBtn.setAttribute(
      'aria-label',
      active ? 'Exit full screen terminal' : 'Full screen terminal',
    );
  }

  async function toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement === windowEl) {
      await document.exitFullscreen();
      return;
    }

    if (isCssFullscreen) {
      isCssFullscreen = false;
      windowEl.classList.remove('is-fullscreen');
      syncFullscreenButtonState(false);
      updateFontSize();
      return;
    }

    if (typeof windowEl.requestFullscreen === 'function' && document.fullscreenEnabled) {
      try {
        await windowEl.requestFullscreen();
        return;
      } catch {
        // Fall back to CSS fixed-viewport fullscreen on iOS Safari / restricted embeds.
      }
    }

    isCssFullscreen = true;
    windowEl.classList.add('is-fullscreen');
    syncFullscreenButtonState(true);
    updateFontSize();
  }

  const onFullscreenChange = (): void => {
    const active = document.fullscreenElement === windowEl;
    if (!active && isCssFullscreen) {
      return;
    }
    syncFullscreenButtonState(active);
    updateFontSize();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && isCssFullscreen) {
      isCssFullscreen = false;
      windowEl.classList.remove('is-fullscreen');
      syncFullscreenButtonState(false);
      updateFontSize();
    }
  };

  const onZoomOut = (): void => setZoom(currentZoom - 0.5);
  const onZoomReset = (): void => setZoom(1);
  const onZoomIn = (): void => setZoom(currentZoom + 0.5);
  const onFullscreenClick = (): void => {
    void toggleFullscreen();
  };

  const getTouchDistance = (t1: Touch, t2: Touch): number => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const onTouchStart = (event: TouchEvent): void => {
    if (event.touches.length === 2 && event.touches[0] && event.touches[1]) {
      initialPinchDistance = getTouchDistance(event.touches[0], event.touches[1]);
      initialPinchZoom = currentZoom;
    }
  };

  const onTouchMove = (event: TouchEvent): void => {
    if (
      initialPinchDistance !== null &&
      event.touches.length === 2 &&
      event.touches[0] &&
      event.touches[1]
    ) {
      const dist = getTouchDistance(event.touches[0], event.touches[1]);
      if (initialPinchDistance > 0) {
        event.preventDefault();
        setZoom(initialPinchZoom * (dist / initialPinchDistance));
      }
    }
  };

  const onTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) {
      initialPinchDistance = null;
    }
  };

  zoomOutBtn.addEventListener('click', onZoomOut);
  zoomResetBtn.addEventListener('click', onZoomReset);
  zoomInBtn.addEventListener('click', onZoomIn);
  fullscreenBtn.addEventListener('click', onFullscreenClick);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  window.addEventListener('keydown', onKeyDown);
  viewport.addEventListener('touchstart', onTouchStart, { passive: true });
  viewport.addEventListener('touchmove', onTouchMove, { passive: false });
  viewport.addEventListener('touchend', onTouchEnd);

  const resizeObserver = new ResizeObserver(() => {
    updateFontSize();
  });
  resizeObserver.observe(body);

  if (typeof document.fonts?.ready?.then === 'function') {
    void document.fonts.ready.then(() => {
      glyphRatio = measureMonospaceGlyphRatio(true);
      updateFontSize();
    });
  }

  return {
    element: windowEl,
    setTitle,
    renderEmpty,
    renderError,
    renderAscii,
    setZoom,
    toggleFullscreen,
    remeasure: () => {
      glyphRatio = measureMonospaceGlyphRatio(true);
      updateFontSize();
    },
    destroy: () => {
      cancelReveal();
      resizeObserver.disconnect();
      zoomOutBtn.removeEventListener('click', onZoomOut);
      zoomResetBtn.removeEventListener('click', onZoomReset);
      zoomInBtn.removeEventListener('click', onZoomIn);
      fullscreenBtn.removeEventListener('click', onFullscreenClick);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
      viewport.removeEventListener('touchstart', onTouchStart);
      viewport.removeEventListener('touchmove', onTouchMove);
      viewport.removeEventListener('touchend', onTouchEnd);
    },
  };
}
