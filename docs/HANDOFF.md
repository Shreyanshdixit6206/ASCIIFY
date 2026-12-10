# Handoff — ASCIIFY

## 1. Last session summary
- **Date:** 2026-12-10
- **Phase:** P0 (Project Scaffolding) + Tool-Independent Handoff Setup
- **What was done:**
  - Installed Node.js (`v26.15.0`), npm (`11.21.3`), Git (`2.56.1`), project dependencies (`@fontsource/inter`, `@fontsource/jetbrains-mono`, `vite`, `typescript`, `vitest`, `@vitest/coverage-v8`, `@playwright/test`), and Playwright Chromium (`159.0.8154.6`).
  - Scaffolded the complete P0 repository structure, strict `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, dark/light `tokens.css`, base/layout/terminal/controls stylesheets, typed module stubs, and `public/sample.jpg`.
  - Verified the P0 UI shell in headless Chromium across `320px`, `375px`, `768px`, `1440px`, and `2560px` (`0` errors, `0` horizontal overflow, `3` local font faces loaded).
  - Created `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, and `docs/HANDOFF.md`, plus code-level header comments and `TODO(...)` breadcrumbs in `src/`.

## 2. Current state
- **Typecheck (`tsc --noEmit`):** Passing (`0` errors).
- **Build (`vite build`):** Passing (`dist/` builds cleanly with bundled `@fontsource` fonts).
- **Unit tests (`vitest run`):** `1` file, `3/3` tests passing (`tests/unit/smoke.test.ts`).
- **E2E tests (`playwright test`):** `1` file, `5/5` tests passing (`tests/e2e/smoke.spec.ts` across `320px`, `375px`, `768px`, `1440px`, `2560px`).
- **Git state:** Initialized on `main`, local `user.name` / `user.email` configured, no remote configured yet, P0 + handoff docs committed cleanly (no half-finished feature work; P1–P6 stubs are explicitly tracked in `docs/PROGRESS.md` and marked with `TODO(...)` in `src/`).

## 3. EXACT next step
- **Confirm P0 approval with the user, then start `P1-01`:**
  - **Open:** `src/converter/luminance.ts`, `docs/DECISIONS.md` (`D-001`, `D-002`), and `PROJECT.md` section 3.
  - **How to do it:**
    1. Implement pure RGBA-to-luminance conversion with alpha compositing onto the active terminal surface color (`#141416` for dark theme, `#FFFFFF` for light theme; no special-casing per `D-002`) before computing Rec. 709 luminance (`0.2126*R + 0.7152*G + 0.0722*B`).
    2. Export helpers needed by `src/converter/convert.ts` (including extracting composited RGB triples for future P6 color mode).
    3. Create `tests/unit/luminance.test.ts` testing opaque primaries, Rec. 709 weights, transparent/semi-transparent compositing on dark vs. light terminal backgrounds, and clamping/edge inputs.
    4. Run `npm run typecheck` and `npm test`, update `docs/PROGRESS.md`, and commit (`P1-01: ... (tests pass)`).

## 4. Next 3–5 tasks after that
1. **`P1-02`:** Implement brightness, contrast, internal gamma (`1.0` default, no UI), and inversion in `src/converter/adjust.ts` + `tests/unit/adjust.test.ts`.
2. **`P1-03`:** Implement built-in ramps (`standard`, `detailed`, `blocks`, `digits`, `letters`, `binary: "10 "`), custom ramp deduplication (min 2 chars), and theme-aware ink-density mapping (`D-001`) in `src/converter/ramps.ts` + `tests/unit/ramps.test.ts`.
3. **`P1-04`:** Implement aspect-corrected dimensions (`round(cols * (srcH / srcW) * 0.5)`, capped at `300` rows) and `convertImageData()` in `src/converter/convert.ts` + `tests/unit/convert.test.ts` (`>= 90%` coverage on `src/converter/`).
4. **Stop for P1 review** (verify, tag `phase-1-done`, update `HANDOFF.md`), then begin **`P2-01`** (upload dropzone).

## 5. Gotchas
- **Windows PowerShell `npm.ps1`:** PowerShell execution policy blocks `npm.ps1`; use `npm.cmd` / `npx.cmd` (or `./node_modules/.bin/*.cmd`) in PowerShell.
- **Playwright `webServer` on Windows:** Playwright's `webServer` spawning Vite dev server hangs on teardown in the sandbox. `playwright.config.ts` is configured for `vite preview` (build `dist/` first via `npm run build` or `npm run test:e2e`), and if `playwright test` ever hangs shutting down its spawned server in sandboxed Windows, start/stop `vite preview` around `playwright test` in the same PowerShell command.
- **Node/Git PATH:** Freshly installed `C:\Program Files\nodejs` and `C:\Program Files\Git\cmd` may not appear in an existing parent process's `PATH` until restarted; prepend them to `$env:PATH` if a shell session cannot resolve `node`/`git`.
- **Ramp polarity (`D-001`):** Do **not** follow the unamended `PROJECT.md` acceptance wording where black -> `@` in dark mode. Per `D-001`, dark theme maps black (`L = 0`) -> `' '` (space) and white (`L = 255`) -> densest char (`@`), light theme reverses automatically, and `invert` flips once more.
- **No remote yet:** Local Git repo has no `origin` remote; ask the user for a remote URL before pushing at the end of a phase.

## 6. Resume prompt
```text
Read AGENTS.md, PROJECT.md, docs/PROGRESS.md, docs/DECISIONS.md, docs/HANDOFF.md, and docs/ARCHITECTURE.md in order. Run typecheck, build, unit tests, and E2E tests to verify the baseline matches docs/HANDOFF.md, confirm with me, and then continue with task P1-01.
```
