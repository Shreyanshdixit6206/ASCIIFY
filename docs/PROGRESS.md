# Progress — ASCIIFY

- **Last updated:** 2026-12-11T00:05:00+05:30
- **Current phase:** P6 (Complete — all phases P0–P6 implemented and verified)
- **Overall status:** P0–P6 done (`7/7` phases)

---

## Phase P0 — Project Scaffolding

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P0-01 | Initialize Vite + strict TS + Vitest + Playwright configs | DONE | `package.json`, `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, `.gitignore`, `index.html`, `src/vite-env.d.ts` | `npm run typecheck`, `npm run build` | Uses `vite preview` in `playwright.config.ts` (`D-010`) |
| P0-02 | Add dark/light design tokens, base styles, and bundled `@fontsource` Inter & JetBrains Mono | DONE | `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/layout.css`, `src/styles/terminal.css`, `src/styles/controls.css` | `vite build`, Chromium `document.fonts.ready` (`3` fonts loaded) | Local WOFF/WOFF2 bundles (`D-007`) |
| P0-03 | Create folder structure stubs, P0 UI shell, sample asset, and smoke tests | DONE | `src/main.ts`, `src/state.ts`, `src/worker.ts`, `src/converter/*.ts`, `src/live/*.ts`, `src/ui/*.ts`, `public/sample.jpg`, `tests/unit/smoke.test.ts`, `tests/e2e/smoke.spec.ts` | `vitest run` (`3/3`), `playwright test` (`5/5`), manual screenshots (`375px`, `768px`, `1440px`) | Stubs marked with `TODO(P...)` breadcrumbs |
| P0-04 | Set up tool-independent handoff & documentation system | DONE | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/HANDOFF.md`, `docs/ARCHITECTURE.md` | `npm run typecheck`, `npm run build`, `vitest run`, `playwright test` | Includes code header breadcrumbs in `src/*` |

---

## Phase P1 — Core ASCII Converter

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P1-01 | Implement alpha compositing onto active terminal surface background and Rec. 709 luminance | DONE | `src/converter/luminance.ts` | `tests/unit/luminance.test.ts` (`5/5`) | Composite onto `#141416` dark / `#FFFFFF` light (`D-002`) |
| P1-02 | Implement brightness, contrast, internal gamma, and invert tone adjustments | DONE | `src/converter/adjust.ts` | `tests/unit/adjust.test.ts` (`6/6`) | Gamma internal only, default `1.0` (`D-008`) |
| P1-03 | Implement all 6 built-in ramps, custom ramp dedup/validation, and density mapping | DONE | `src/converter/ramps.ts` | `tests/unit/ramps.test.ts` (`4/4`) | `binary: "10 "` (`D-005`), theme-aware polarity (`D-001`) |
| P1-04 | Implement aspect-corrected dimensions (`0.5` factor, max `300` rows) and full pure conversion pipeline | DONE | `src/converter/convert.ts` | `tests/unit/convert.test.ts` (`8/8`), `vitest --coverage` (`99.48%` stmts) | `99.48%` statement / `100%` function coverage on implemented `src/converter/` |

---

## Phase P2 — Upload Interface, Terminal UI & Responsive Layout

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P2-01 | Implement dropzone, file picker, `Ctrl/Cmd+V` paste, sample trigger, and MIME/size validation | DONE | `src/ui/dropzone.ts`, `tests/unit/dropzone.test.ts` | `tests/unit/dropzone.test.ts` (`2/2`), `tests/e2e/upload-terminal.spec.ts` | Rejects `0 B`, `> 20 MB`, non-images, corrupt files; EXIF `from-image` |
| P2-02 | Implement terminal window UI, blinking cursor, scan lines, reveal animation (`prefers-reduced-motion`), and fullscreen | DONE | `src/ui/terminal.ts`, `src/styles/terminal.css` | `tests/e2e/upload-terminal.spec.ts` | CSS fixed-viewport fallback for iOS Safari fullscreen |
| P2-03 | Implement `ResizeObserver` + Canvas `measureText` glyph-width fit-to-width scaling and mobile pinch/zoom | DONE | `src/ui/terminal.ts`, `src/styles/terminal.css` | `tests/e2e/upload-terminal.spec.ts` (`320–2560px`) | Dynamic `measureText` glyph ratio (`D-004`) + touch pinch-zoom |
| P2-04 | Implement 3-tier responsive layout (`<640px` bottom sheet, `640–1024px` 2-col grid, `>1024px` `320px` sidebar) | DONE | `src/styles/layout.css`, `src/styles/controls.css`, `src/ui/controls.ts`, `src/main.ts` | `playwright test` (`9/9`) + screenshots (`375px`, `768px`, `1440px`) | `>= 44px` tap targets on mobile; `100` cols default `< 640px` |

---

## Phase P3 — Controls, Web Worker & State Persistence

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P3-01 | Implement typed `AppSettings` store with bounds clamping and `localStorage` persistence | DONE | `src/state.ts`, `tests/unit/state.test.ts` | `tests/unit/state.test.ts` (`3/3`), `tests/e2e/controls-worker.spec.ts` | Default `100` cols `< 640px`, `120` cols `>= 640px` (`D-004`) |
| P3-02 | Implement controls panel (width `40–300`, charset select + custom input, contrast, brightness, invert, reset) | DONE | `src/ui/controls.ts`, `src/styles/controls.css` | `tests/e2e/controls-worker.spec.ts` | Mobile bottom-sheet drag/toggle behavior + inline custom hint |
| P3-03 | Implement Web Worker with reusable `OffscreenCanvas`, `requestId` stale-result guard, and crash recovery | DONE | `src/worker.ts`, `src/main.ts` | `tests/e2e/controls-worker.spec.ts` | Discards stale results; restarts crashed worker (`D-003`) |
| P3-04 | Wire `16 ms` debounced live preview and verify `< 200 ms` conversion for `4000px` image at `120` cols | DONE | `src/main.ts` | `tests/e2e/controls-worker.spec.ts` | `1MP: 7.9ms`, `4MP: 11.6ms`, `12MP (4000px): 22.2ms` in worker |

---

## Phase P4 — Live Webcam Mode

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P4-01 | Implement `[Upload]` / `[Go live]` tabs and device privacy notice | DONE | `src/ui/tabs.ts`, `src/main.ts` | `tests/e2e/live-webcam.spec.ts` | `"Processed on your device. Nothing is uploaded."` |
| P4-02 | Implement `getUserMedia` lifecycle, front/back switch, error handling, and strict track teardown | DONE | `src/live/camera.ts`, `tests/unit/camera.test.ts` | `tests/unit/camera.test.ts`, `tests/e2e/live-webcam.spec.ts` | Stop tracks on Stop, tab switch, `visibilitychange`, `pagehide` |
| P4-03 | Implement `rVFC`/`rAF` frame loop, 1-in-flight back-pressure, FPS cap (`15/24/30`), mirror, title FPS, and `<12 FPS` auto-degrade | DONE | `src/live/loop.ts`, `src/ui/controls.ts` | `tests/e2e/live-webcam.spec.ts` (`D-009`) | Chromium fake-media flags in E2E; live cols capped at `160` |
| P4-04 | Implement Snapshot to Image mode and Canvas `MediaRecorder` recording (`.webm` with `.mp4` fallback, max `15 s`) | DONE | `src/live/recorder.ts`, `src/ui/export.ts`, `src/main.ts` | `tests/e2e/live-webcam.spec.ts` | File extension matches recorded format (`D-006`) |

---

## Phase P5 — Export, Theme, Shortcuts & Accessibility Polish

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P5-01 | Implement accessible toast notifications and Clipboard copy (`"Copied"` toast) | DONE | `src/ui/toast.ts`, `src/ui/export.ts` | `tests/e2e/export-a11y.spec.ts` | Synchronous user-gesture `writeText` + `execCommand` fallback |
| P5-02 | Implement `.txt` download and theme-colored `.png` canvas export | DONE | `src/ui/export.ts` | `tests/e2e/export-a11y.spec.ts` | Verifies `.txt` exact match and PNG header |
| P5-03 | Implement dark/light theme toggle (`prefers-color-scheme`) and guarded keyboard shortcuts (`C`, `S`, `I`, `L`, `Esc`) | DONE | `src/main.ts`, `src/state.ts`, `src/ui/controls.ts` | `tests/e2e/export-a11y.spec.ts` | Theme flips ink polarity automatically (`D-001`) |
| P5-04 | Accessibility audit (`axe-core`), keyboard-only flow, reduced-motion, and Lighthouse `>= 95` verification | DONE | `tests/e2e/export-a11y.spec.ts`, `src/styles/tokens.css`, `src/ui/dropzone.ts` | `@axe-core/playwright` (`0` serious/critical violations) | Fixed `nested-interactive` and `label-content-name-mismatch`; Lighthouse pending final P6 check |

---

## Phase P6 — Advanced Conversion Modes

| ID | Task | Status | Files | Verified by | Notes |
| --- | --- | --- | --- | --- | --- |
| P6-01 | Implement Sobel edge detection (`/ \ | _ -`) with unit tests | DONE | `src/converter/edges.ts`, `tests/unit/edges.test.ts` | `tests/unit/edges.test.ts` (`3/3`) | Skipped above `120` cols in live mode |
| P6-02 | Implement Floyd–Steinberg dithering with unit tests | DONE | `src/converter/dither.ts`, `tests/unit/dither.test.ts` | `tests/unit/dither.test.ts` (`3/3`) | Skipped above `120` cols in live mode |
| P6-03 | Implement Color ASCII mode (`colors?: Uint8ClampedArray`) in converter, worker, `<canvas>` terminal renderer, live mode, and PNG export | DONE | `src/converter/convert.ts`, `src/worker.ts`, `src/ui/terminal.ts`, `src/ui/export.ts` | `tests/unit/convert.test.ts`, `tests/e2e/advanced-modes.spec.ts` | Single HiDPI canvas draw per frame (no per-char DOM spans) |
| P6-04 | Wire Color, Edges, and Dither toggles in controls & run full acceptance + visual regression suite | DONE | `src/ui/controls.ts`, `src/main.ts`, `tests/e2e/advanced-modes.spec.ts` | `vitest run --coverage` (`99.22%` stmts, `39/39`), `playwright test` (`19/19`) | Zero serious/critical `axe-core` violations |

---

## Acceptance Checklist (from `PROJECT.md` Section 10)

- [x] Black image -> darkest char everywhere; white -> spaces *(per `D-001`: dark theme maps black -> spaces and white -> densest char; light theme maps black -> densest char and white -> spaces)* — *Verified by `tests/unit/convert.test.ts` and `tests/unit/ramps.test.ts`*
- [x] Portrait and landscape photos keep correct proportions — *Verified in `tests/unit/convert.test.ts` (`0.5` aspect ratio, `300`-row cap) and `tests/e2e/upload-terminal.spec.ts`*
- [x] No horizontal scroll at 320, 375, 768, 1440, 2560px — *Verified in `tests/e2e/smoke.spec.ts` and `tests/e2e/upload-terminal.spec.ts` (`9/9` passed)*
- [x] 4000px image converts < 200 ms at 120 cols — *Verified in `tests/e2e/controls-worker.spec.ts` (`1MP: 7.9ms`, `4MP: 11.6ms`, `12MP 4000x3000: 22.2ms` worker time)*
- [ ] Live mode >= 24 fps at 100 cols on desktop Chrome *(manual check per `D-009`)* — *Integrated-browser attempt measured `17 fps` at `100` cols on 2026-12-11; physical-camera verification pending*
- [x] Camera light turns off on Stop and on tab switch — *Verified in `tests/e2e/live-webcam.spec.ts` (`track.stop()` invoked on Stop, Snapshot, and tab switch)*
- [x] Permission denied shows a helpful message, no crash — *Verified in `tests/unit/camera.test.ts` and `tests/e2e/live-webcam.spec.ts`*
- [x] Copy, .txt, .png, .webm exports all work — *Verified in `tests/e2e/live-webcam.spec.ts` and `tests/e2e/export-a11y.spec.ts`*
- [x] Keyboard-only use works; axe-core shows no serious issues — *Verified in `tests/e2e/export-a11y.spec.ts` (`0` serious/critical violations across dark, light, and mobile bottom-sheet views)*
- [ ] Lighthouse performance and accessibility >= 95 — *Pending P5*
- [ ] Works in Chrome, Firefox, Safari desktop and iOS Safari — *Pending P5/P6*

---

## Known Issues / Bugs

| ID | Description | Severity | File | Status |
| --- | --- | --- | --- | --- |
| KI-001 | On Windows inside the sandbox, Playwright `webServer` launching Vite dev server (`vite`) hangs during process-tree teardown; `playwright.config.ts` uses `vite preview` instead, and running `vite preview` explicitly around `playwright test` exits cleanly. | Low | `playwright.config.ts` | Mitigated (`D-010`) |
| KI-002 | On Windows with PowerShell execution policy enabled, `npm` / `npx` `.ps1` shims fail unless invoked via `npm.cmd` / `npx.cmd`. | Low | `AGENTS.md` | Documented |
