/**
 * Accessible transient toast notification banner (aria-live="polite").
 * Main exports: ToastMessage.
 * Implements PROJECT.md Sections 5 & 8.
 */

export interface ToastMessage {
  readonly text: string;
}

// TODO(P5-01): Implement accessible toast queue and auto-dismiss timer.
