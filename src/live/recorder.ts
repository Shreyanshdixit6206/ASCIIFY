/**
 * Live ASCII canvas capture and MediaRecorder export (.webm with .mp4 fallback, max 15 s).
 * Main exports: RecordingStatus.
 * Implements PROJECT.md Section 5 (Record) and D-006.
 */

export interface RecordingStatus {
  readonly active: boolean;
  readonly elapsedSeconds: number;
}

// TODO(P4-04): Implement captureStream(24) + MediaRecorder with .webm -> .mp4 fallback and 15 s cap.
