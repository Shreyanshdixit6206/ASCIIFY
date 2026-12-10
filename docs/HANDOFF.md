# Handoff — ASCIIFY

## 1. Last session summary
- **Date:** 2026-12-10
- **Phase:** P4 (Live Webcam Mode — Complete)
- **What was done:**
  - `P4-01`: Built accessible `[Upload]` / `[Go live]` tabs in `src/ui/tabs.ts` and toast host in `src/ui/toast.ts`.
  - `P4-02`: Built `src/live/camera.ts` (`getUserMedia`, front/back switching, `NotAllowedError`/`NotFoundError`/`NotReadableError`/insecure context mapping, guaranteed `track.stop()` on Stop, tab switch, `visibilitychange`, and `pagehide`) + `tests/unit/camera.test.ts`.
  - `P4-03`: Built `src/live/loop.ts` (`rVFC`/`rAF`, 1-in-flight back-pressure, `15/24/30` FPS cap, rolling title FPS counter, `160`-col live cap, and `<12 FPS` 2s auto-degrade + toast).
  - `P4-04`: Built Snapshot to Image mode and `src/live/recorder.ts` (`captureStream(24)` + `MediaRecorder` `.webm` with `.mp4` fallback, `15 s` max timer), verified end-to-end in `tests/e2e/live-webcam.spec.ts` with Chromium fake-media flags (`D-009`).

## 2. Current state
- **Typecheck (`tsc --noEmit`):** Passing (`0` errors).
- **Build (`vite build`):** Passing (`28` modules transformed, built in `322ms`).
- **Unit tests (`vitest run`):** `8` files, `32/32` tests passing.
- **E2E tests (`playwright test`):** `4` files, `15/15` tests passing.
- **Git state:** Clean working tree on `main`, tagged `phase-4-done`.

## 3. EXACT next step
- **Begin Phase 5 (`P5-01` .. `P5-04`):** Export (`Copy`, `.txt`, `.png` canvas render), dark/light theme toggle (`prefers-color-scheme`), guarded keyboard shortcuts (`C`, `S`, `I`, `L`, `Esc`), and `axe-core` accessibility verification.
