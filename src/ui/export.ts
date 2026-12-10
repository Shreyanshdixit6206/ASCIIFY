/**
 * Export handlers for clipboard copy, .txt file download, and theme-colored .png canvas render.
 * Main exports: ExportFormat, downloadBlob.
 * Implements PROJECT.md Section 8 (Export & extras).
 */

export type ExportFormat = 'clipboard' | 'txt' | 'png';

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

// TODO(P5-01): Implement synchronous clipboard copy with "Copied" toast.
// TODO(P5-02): Implement .txt download and theme-colored .png canvas export.
// TODO(P6-03): Support color mode per-cell RGB rendering in .png export.
