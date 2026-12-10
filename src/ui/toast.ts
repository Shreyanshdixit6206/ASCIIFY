/**
 * Accessible transient toast notification banner (aria-live="polite").
 * Main exports: ToastMessage, ToastController, createToastHost.
 * Implements PROJECT.md Sections 5 & 8.
 */

export interface ToastMessage {
  readonly text: string;
}

export interface ToastController {
  readonly element: HTMLElement;
  show: (text: string, durationMs?: number) => void;
  destroy: () => void;
}

/** Creates an accessible live-region toast banner fixed cleanly at the bottom/top edge. */
export function createToastHost(): ToastController {
  const host = document.createElement('div');
  host.className = 'toast-region';
  host.setAttribute('role', 'status');
  host.setAttribute('aria-live', 'polite');
  host.setAttribute('aria-atomic', 'true');
  host.hidden = true;

  let timerId: number | null = null;

  function show(text: string, durationMs = 2400): void {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    host.textContent = text;
    host.hidden = false;
    host.classList.add('is-visible');

    timerId = window.setTimeout(() => {
      host.classList.remove('is-visible');
      host.hidden = true;
      timerId = null;
    }, durationMs);
  }

  return {
    element: host,
    show,
    destroy: () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    },
  };
}
