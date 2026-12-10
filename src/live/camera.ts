/**
 * Webcam MediaStream acquisition, front/back camera switching, and guaranteed track teardown.
 * Main exports: CameraFacingMode, CameraController, classifyCameraError, createCameraController.
 * Implements PROJECT.md Section 5 (Live webcam mode).
 */

export type CameraFacingMode = 'user' | 'environment';

export interface CameraController {
  readonly videoElement: HTMLVideoElement;
  start: (facingMode?: CameraFacingMode) => Promise<void>;
  stop: () => void;
  switchCamera: () => Promise<CameraFacingMode>;
  getFacingMode: () => CameraFacingMode;
  isActive: () => boolean;
  captureSnapshotBitmap: (mirror: boolean) => Promise<ImageBitmap>;
  destroy: () => void;
}

/** Maps getUserMedia DOMExceptions and context failures to clear user-facing terminal messages. */
export function classifyCameraError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'Camera permission denied. Allow camera access in browser settings and try again.';
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'No camera found on this device.';
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'Camera is currently in use by another application.';
    }
    if (error.name === 'OverconstrainedError') {
      return 'Requested camera mode is unavailable on this device.';
    }
    return error.message || 'Unable to access camera.';
  }
  return 'Unable to access camera.';
}

/** Creates a webcam stream controller backed by a hidden muted <video playsinline>. */
export function createCameraController(): CameraController {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.className = 'sr-only';
  video.setAttribute('aria-hidden', 'true');

  let stream: MediaStream | null = null;
  let facingMode: CameraFacingMode = 'user';
  let startToken = 0;

  function stopStream(target: MediaStream | null): void {
    if (!target) return;
    for (const track of target.getTracks()) {
      track.stop();
    }
  }

  function stop(): void {
    startToken += 1;
    stopStream(stream);
    stream = null;
    video.pause();
    video.srcObject = null;
  }

  async function start(requestedFacingMode: CameraFacingMode = facingMode): Promise<void> {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      throw new Error('Camera access requires a secure context (HTTPS or localhost).');
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Camera access (getUserMedia) is not supported in this browser.');
    }

    stop();
    const myToken = startToken;
    facingMode = requestedFacingMode;

    let acquired: MediaStream;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacingMode },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
    } catch (error) {
      throw new Error(classifyCameraError(error));
    }

    // If stop() or another start() ran while awaiting getUserMedia, release tracks immediately!
    if (myToken !== startToken) {
      stopStream(acquired);
      throw new Error('Camera start cancelled.');
    }

    stream = acquired;
    video.srcObject = acquired;
    try {
      await video.play();
    } catch {
      // Muted inline playback can resolve on loadedmetadata even if play() rejects in headless.
    }
  }

  async function switchCamera(): Promise<CameraFacingMode> {
    const next: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    await start(next);
    return next;
  }

  async function captureSnapshotBitmap(mirror: boolean): Promise<ImageBitmap> {
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    return createImageBitmap(canvas);
  }

  return {
    videoElement: video,
    start,
    stop,
    switchCamera,
    getFacingMode: () => facingMode,
    isActive: () =>
      stream !== null && stream.getTracks().some((track) => track.readyState === 'live'),
    captureSnapshotBitmap,
    destroy: () => {
      stop();
      video.remove();
    },
  };
}
