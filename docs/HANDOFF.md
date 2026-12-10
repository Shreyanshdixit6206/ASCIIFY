# Handoff — ASCIIFY

## 1. Last session summary
- **Date:** 2026-12-10
- **Phase:** P1 (Core ASCII Converter — Complete, awaiting review)
- **What was done:**
  - `P1-01`: Implemented alpha compositing onto active terminal surface background (`#141416` dark / `#FFFFFF` light per `D-002`) and Rec. 709 luminance extraction in `src/converter/luminance.ts` with `tests/unit/luminance.test.ts` (`5/5` passed).
  - `P1-02`: Implemented brightness (`-100..100`), contrast (`-100..100`), internal-only gamma (`1.0` default per `D-008`), and inversion in `src/converter/adjust.ts` with `tests/unit/adjust.test.ts` (`6/6` passed).
  - `P1-03`: Implemented all 6 built-in character ramps (`standard`, `detailed`, `blocks`, `digits`, `letters`, `binary: "10 "` per `D-005`), custom ramp deduplication (`>= 2` unique chars), and theme-aware density polarity (`D-001`) in `src/converter/ramps.ts` with `tests/unit/ramps.test.ts` (`4/4` passed).
  - `P1-04`: Implemented aspect-corrected dimension calculation (`0.5` factor, `40..300` cols, `300`-row cap), box-area downsampler, and full pure `convertImageData()` / `convertGridToAscii()` pipeline in `src/converter/convert.ts` with `tests/unit/convert.test.ts` (`8/8` passed).
  - Updated `docs/PROGRESS.md`, committed `P1-01` through `P1-04`, tagged `phase-1-done`, and rewrote `docs/HANDOFF.md`.

## 2. Current state
- **Typecheck (`tsc --noEmit`):** Passing (`0` errors).
- **Build (`vite build`):** Passing (`17` modules transformed, built in `267ms`).
- **Unit tests (`vitest run --coverage`):** `5` files, `26/26` tests passing (`5` in `luminance.test.ts`, `6` in `adjust.test.ts`, `4` in `ramps.test.ts`, `8` in `convert.test.ts`, `3` in `smoke.test.ts`). Statement coverage across `src/converter/` is `99.48%` (`100%` functions, `99.43%` lines; P6 stubs `dither.ts` & `edges.ts` remain `0%` until P6).
- **E2E tests (`playwright test`):** `1` file, `5/5` tests passing (`tests/e2e/smoke.spec.ts` across `320px`, `375px`, `768px`, `1440px`, `2560px`).
- **Git state:** Clean working tree on `main` (commit `P1-04`, tagged `phase-1-done`). No remote configured yet.

## 3. EXACT next step
- **Confirm P1 approval with the user, then start `P2-01`:**
  - **Open:** `src/ui/dropzone.ts`, `src/main.ts`, `PROJECT.md` section 4 (`Image mode`), and `docs/PROGRESS.md`.
  - **How to do it:**
    1. Build the upload dropzone component in `src/ui/dropzone.ts` supporting drag-and-drop, click-to-browse `<input type="file">`, `Ctrl/Cmd+V` clipboard image paste, and a `"Try sample image"` button loading `/sample.jpg`.
    2. Validate MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/gif`), reject `0-byte` and `> 20 MB` files, and decode via `createImageBitmap(file, { imageOrientation: 'from-image' })` (with safe fallback if options dictionary fails) so invalid/corrupt files like a PDF renamed to `.jpg` surface a friendly error in the terminal.
    3. Wire P2 temporary direct conversion via `convertImageData` (until `src/worker.ts` moves pixel processing off-thread in `P3-03`) or coordinate with `P2-02` terminal rendering so uploaded images render cleanly.
    4. Add Playwright tests in `tests/e2e/upload.spec.ts`, run `typecheck`, `build`, `test`, and `test:e2e`, update `docs/PROGRESS.md`, and commit (`P2-01: ... (tests pass)`).

## 4. Next 3–5 tasks after that
1. **`P2-02`:** Implement full terminal window UI in `src/ui/terminal.ts` & `src/styles/terminal.css` (dynamic title `~/asciify — <filename>`, blinking cursor, faint scan lines disabled under `prefers-reduced-motion`, line-by-line reveal animation, in-terminal error rendering, and fullscreen toggle with iOS CSS fallback).
2. **`P2-03`:** Implement `ResizeObserver` + Canvas `measureText` glyph-width fit-to-width scaling (`D-004`) and mobile pinch/zoom inside `src/ui/terminal.ts`.
3. **`P2-04`:** Implement 3-tier responsive layout (`<640px` bottom sheet with drag handle and `>=44px` tap targets, `640–1024px` 2-column grid, `>1024px` `320px` sidebar) and verify screenshots at `320px`, `375px`, `768px`, `1440px`, `2560px`.
4. **Stop for P2 review**, tag `phase-2-done`, update `HANDOFF.md`, then start **`P3-01`** (`src/state.ts` persistence).

## 5. Gotchas
- **Windows PowerShell `npm.ps1`:** Invoke `npm.cmd` / `npx.cmd` (or `./node_modules/.bin/*.cmd`) instead of `npm` in PowerShell.
- **Playwright `webServer` on Windows:** Use `vite preview` after `npm run build` (`npm run test:e2e`), and if running inside the sandbox on Windows where Playwright's `webServer` teardown hangs, start/stop `vite preview` explicitly around `playwright.cmd test` in PowerShell.
- **`noUncheckedIndexedAccess: true`:** Indexing `TypedArray` / arrays in `src/` yields `T | undefined`; use `?? 0` / explicit bounds guards rather than `!`.
- **Ramp polarity (`D-001`) & transparency (`D-002`):** Already implemented and verified in `src/converter/`; do not revert dark theme back to `0 -> @`.
- **No remote yet:** Local Git repo has no `origin` remote; ask the user for a remote URL before pushing.

## 6. Resume prompt
```text
Read AGENTS.md, PROJECT.md, docs/PROGRESS.md, docs/DECISIONS.md, docs/HANDOFF.md, and docs/ARCHITECTURE.md in order. Run typecheck, build, unit tests, and E2E tests to verify the baseline matches docs/HANDOFF.md, confirm with me, and then continue with task P2-01.
```
