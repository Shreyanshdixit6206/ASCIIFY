/**
 * Webcam MediaStream acquisition, front/back camera switching, and guaranteed track teardown.
 * Main exports: CameraFacingMode.
 * Implements PROJECT.md Section 5 (Live webcam mode).
 */

export type CameraFacingMode = 'user' | 'environment';

// TODO(P4-02): Implement getUserMedia, error classification (NotAllowedError/NotFoundError/NotReadableError/insecure), and stopAllTracks().
