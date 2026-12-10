# Decisions Log

Append-only log of architecture, UX, and specification decisions for ASCIIFY. Newest entries sit at the bottom.

---

### D-001 · 2026-12-10 · Ink-Density Ramp Polarity & Theme Auto-Flip
- **Context:** `PROJECT.md` section 3 defines ramps `DARK -> LIGHT` and states `L = 0` maps to `@` while `L = 255` maps to `' '`, whereas section 6 uses a dark-background terminal (`#141416`) with light text (`#EDEDED`), making `@` render bright and `' '` render dark.
- **Decision:** Map luminance by ink density relative to the active terminal background. On dark theme, dark pixels (`L = 0`) map to `' '` (space) and bright pixels (`L = 255`) map to the densest character (`@`); light theme flips polarity automatically (`L = 0` -> `@`, `L = 255` -> `' '`); the user `invert` toggle flips polarity once more (`effectiveInvert = (theme === 'dark') !== invert`). Unit tests assert dark theme maps black -> spaces and white -> densest char.
- **Why:** Ensures rendered ASCII matches real-world brightness on both dark and light terminal surfaces without manual inversion.
- **Affects:** `src/converter/ramps.ts`, `src/converter/convert.ts`, `tests/unit/`, `PROJECT.md` sections 3 & 10.

---

### D-002 · 2026-12-10 · Transparency Composited Onto Active Terminal Background
- **Context:** `PROJECT.md` states transparent PNGs must be flattened/composited onto "the background color" before luminance computation, without naming whether that background is pure white/black or the theme surface color.
- **Decision:** Composite semi-transparent and transparent pixels directly onto the active terminal surface background color (`#141416` in dark theme, `#FFFFFF` in light theme) with no special-casing.
- **Why:** Paired with D-001, compositing onto `#141416` (dark) or `#FFFFFF` (light) naturally maps fully transparent pixels to spaces in both themes and preserves accurate foreground edge blending.
- **Affects:** `src/converter/luminance.ts`, `src/converter/convert.ts`, `PROJECT.md` section 3.

---

### D-003 · 2026-12-10 · Worker Request IDs & Crash Recovery
- **Context:** Rapid slider adjustments or image changes can resolve out of order in a Web Worker, and unhandled worker exceptions could leave the UI stuck.
- **Decision:** Include a monotonically increasing `requestId` on every worker request and response, discard stale results where `response.requestId !== latestRequestId`, display worker errors inside the terminal window, and automatically terminate and restart a crashed worker.
- **Why:** Prevents stale renders from overwriting newer settings and keeps the app recoverable after unexpected worker failures.
- **Affects:** `src/worker.ts`, `src/main.ts`, `docs/ARCHITECTURE.md`.

---

### D-004 · 2026-12-10 · Mobile Default Width (100 Cols) & Measured Glyph Width
- **Context:** `PROJECT.md` section 7 specifies `font-size = containerWidth / (cols * 0.6)` and mentions `40–300` columns, without specifying the initial mobile column default or accounting for exact font metrics.
- **Decision:** Default `cols` to `100` when initial viewport width is `< 640px` (and `120` at `>= 640px`). Measure actual `JetBrains Mono` glyph advance ratio dynamically via Canvas 2D `ctx.measureText('M').width / fontSize` instead of hardcoding `0.6`.
- **Why:** Prevents overly tiny initial text on narrow phones while ensuring zero horizontal overflow regardless of OS font rendering differences.
- **Affects:** `src/state.ts`, `src/ui/terminal.ts`, `PROJECT.md` section 7.

---

### D-005 · 2026-12-10 · Canonical Character Ramps & Binary Ramp ("10 ")
- **Context:** The initial build plan table in `PROJECT.md` padded ramps with leading spaces in Markdown backticks and called binary `"binary 0/1"`, whereas the Master Specification defined `"10 "` without leading spaces.
- **Decision:** Use the exact ramp strings from `PROJECT.md` Master Specification section 3 without leading spaces, including `binary = "10 "`.
- **Why:** Keeps pure-black/pure-white mapping consistent across all built-in ramps and matches the Master Specification verbatim.
- **Affects:** `src/converter/ramps.ts`, `PROJECT.md` section 3.

---

### D-006 · 2026-12-10 · Live Recording Format (.webm with .mp4 Fallback)
- **Context:** `PROJECT.md` specifies `.webm` recording via `canvas.captureStream(24)` and `MediaRecorder`, which Safari and iOS Safari do not support (`video/mp4` is supported instead).
- **Decision:** Prefer `video/webm` (`vp9` / `vp8` / generic) in `MediaRecorder`, fall back to `video/mp4` when `video/webm` is unsupported, and match the downloaded filename extension (`.webm` or `.mp4`) to the selected MIME type (showing an in-terminal notice if `MediaRecorder` is completely unavailable).
- **Why:** Enables live recording across Chromium/Firefox and Safari/iOS Safari without runtime errors.
- **Affects:** `src/live/recorder.ts`, `PROJECT.md` section 5.

---

### D-007 · 2026-12-10 · Locally Bundled Fonts via @fontsource
- **Context:** `PROJECT.md` requires `Inter` and `JetBrains Mono` while enforcing strict privacy and client-side isolation. Loading fonts from a CDN introduces external network requests and test flakiness.
- **Decision:** Bundle `@fontsource/inter` and `@fontsource/jetbrains-mono` WOFF2/WOFF assets locally via Vite.
- **Why:** Guarantees zero external network calls, offline reliability, and deterministic font metrics in Playwright tests.
- **Affects:** `package.json`, `src/main.ts`, `src/styles/tokens.css`.

---

### D-008 · 2026-12-10 · Internal-Only Gamma in adjust.ts
- **Context:** `PROJECT.md` lists `gamma` in `src/converter/adjust.ts` comments, but omits any gamma slider from the Controls specification.
- **Decision:** Support an optional `gamma` parameter (default `1.0`) inside `src/converter/adjust.ts` without exposing a gamma control in the UI.
- **Why:** Preserves the specified module API while avoiding unrequested UI clutter.
- **Affects:** `src/converter/adjust.ts`, `src/ui/controls.ts`.

---

### D-009 · 2026-12-10 · Webcam E2E Fake Media Flags & Manual 24 FPS Check
- **Context:** Headless CI/test runners lack physical webcams, and headless software rendering FPS is not representative of real GPU laptop webcam frame rates.
- **Decision:** Run automated webcam E2E tests in Playwright using Chromium fake-media flags (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) alongside mocked permission/device errors, and verify the desktop `>= 24 fps` performance target manually.
- **Why:** Allows deterministic automated regression testing of live stream lifecycle and UI without flaky hardware dependencies.
- **Affects:** `playwright.config.ts`, `tests/e2e/`, `PROJECT.md` section 10.

---

### D-010 · 2026-12-10 · Canonical Phase Order, Folder Structure & Playwright Preview Server
- **Context:** `PROJECT.md` contains two phase lists (initial build plan vs. Master Specification), and on Windows Vite 8 dev server (`vite`) under Playwright's `webServer` hung during process teardown inside the sandbox.
- **Decision:** Follow the Master Specification folder tree and P0–P6 phase sequence (Responsive in P2, Webcam in P4, Export/Polish in P5, Advanced Modes in P6). Configure Playwright's `webServer` to run `vite preview` against the built `dist/` bundle (`npm run test:e2e` runs `vite build && playwright test`), and start/stop `vite preview` explicitly when running in sandboxed PowerShell if needed.
- **Why:** Aligns all phases with the Master Specification and ensures clean, deterministic Playwright teardown on Windows.
- **Affects:** `playwright.config.ts`, `package.json`, `docs/PROGRESS.md`.
