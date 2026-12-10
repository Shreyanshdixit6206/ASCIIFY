/**
 * Export handlers for clipboard copy, .txt file download, and theme-colored .png canvas render.
 * Main exports: ExportFormat, ExportBarController, downloadBlob, copyAsciiToClipboard,
 *   exportTxtFile, exportPngFile, createExportBar.
 * Implements PROJECT.md Section 8 (Export & extras).
 */
import type { ConversionResult, ThemeMode } from '../converter/convert';

export type ExportFormat = 'clipboard' | 'txt' | 'png';

export interface ExportBarCallbacks {
  readonly onCopy: () => void;
  readonly onDownloadTxt: () => void;
  readonly onDownloadPng: () => void;
}

export interface ExportBarController {
  readonly element: HTMLElement;
  setEnabled: (enabled: boolean) => void;
  destroy: () => void;
}

/** Triggers a client-side file download for any Blob and revokes the object URL safely. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Copies ASCII output text synchronously within user-gesture context with fallback. */
export async function copyAsciiToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    textarea.remove();
  }
  return copied;
}

function sanitizeBaseName(fileName?: string): string {
  const raw = (fileName || 'asciify').replace(/\.[^.]+$/, '');
  const clean = raw.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || 'asciify';
}

/** Downloads ASCII text as a UTF-8 .txt file. */
export function exportTxtFile(text: string, sourceName?: string): void {
  const base = sanitizeBaseName(sourceName);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${base}.txt`);
}

/** Renders ASCII output onto an offscreen canvas in current theme colors and downloads a .png. */
export async function exportPngFile(
  result: ConversionResult,
  theme: ThemeMode,
  sourceName?: string,
): Promise<void> {
  const lines = result.text.split('\n');
  const cols = Math.max(1, result.cols);
  const rows = Math.max(1, lines.length);

  const fontSize = 16;
  const padding = 24;

  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  measureCtx.font = `${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  const measuredCellW = measureCtx.measureText('M').width;
  const cellW = Number.isFinite(measuredCellW) && measuredCellW > 0 ? measuredCellW : fontSize * 0.6;
  const lineH = fontSize;

  canvas.width = Math.max(64, Math.ceil(cols * cellW + padding * 2));
  canvas.height = Math.max(64, Math.ceil(rows * lineH + padding * 2));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const bg = theme === 'light' ? '#FFFFFF' : '#141416';
  const fg = theme === 'light' ? '#1C1917' : '#EDEDED';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.font = `${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // TODO(P6-03): Render per-cell RGB colors when result.colors is provided.
  if (result.colors && result.colors.length >= cols * rows * 3) {
    for (let y = 0; y < rows; y += 1) {
      const chars = Array.from(lines[y] ?? '');
      const py = padding + y * lineH;
      for (let x = 0; x < chars.length; x += 1) {
        const ch = chars[x] ?? ' ';
        if (ch === ' ') continue;
        const cIdx = (y * cols + x) * 3;
        const r = result.colors[cIdx] ?? 237;
        const g = result.colors[cIdx + 1] ?? 237;
        const b = result.colors[cIdx + 2] ?? 237;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(ch, padding + x * cellW, py);
      }
    }
  } else {
    ctx.fillStyle = fg;
    for (let y = 0; y < rows; y += 1) {
      ctx.fillText(lines[y] ?? '', padding, padding + y * lineH);
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))),
      'image/png',
    );
  });

  const base = sanitizeBaseName(sourceName);
  downloadBlob(blob, `${base}.png`);
}

/** Creates the Copy / .txt / .png export action bar. */
export function createExportBar(callbacks: ExportBarCallbacks): ExportBarController {
  const wrap = document.createElement('div');
  wrap.className = 'export-group';

  const heading = document.createElement('h2');
  heading.className = 'panel-section-title';
  heading.textContent = 'Export';

  const row = document.createElement('div');
  row.className = 'export-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-primary';
  copyBtn.textContent = 'Copy';
  copyBtn.disabled = true;
  copyBtn.setAttribute('aria-label', 'Copy ASCII text (shortcut C)');

  const txtBtn = document.createElement('button');
  txtBtn.type = 'button';
  txtBtn.className = 'btn btn-secondary';
  txtBtn.textContent = '.txt';
  txtBtn.disabled = true;
  txtBtn.setAttribute('aria-label', 'Download .txt file (shortcut S)');

  const pngBtn = document.createElement('button');
  pngBtn.type = 'button';
  pngBtn.className = 'btn btn-secondary';
  pngBtn.textContent = '.png';
  pngBtn.disabled = true;
  pngBtn.setAttribute('aria-label', 'Download .png image');

  row.append(copyBtn, txtBtn, pngBtn);
  wrap.append(heading, row);

  const onCopyClick = (): void => callbacks.onCopy();
  const onTxtClick = (): void => callbacks.onDownloadTxt();
  const onPngClick = (): void => callbacks.onDownloadPng();

  copyBtn.addEventListener('click', onCopyClick);
  txtBtn.addEventListener('click', onTxtClick);
  pngBtn.addEventListener('click', onPngClick);

  return {
    element: wrap,
    setEnabled: (enabled) => {
      copyBtn.disabled = !enabled;
      txtBtn.disabled = !enabled;
      pngBtn.disabled = !enabled;
    },
    destroy: () => {
      copyBtn.removeEventListener('click', onCopyClick);
      txtBtn.removeEventListener('click', onTxtClick);
      pngBtn.removeEventListener('click', onPngClick);
    },
  };
}
