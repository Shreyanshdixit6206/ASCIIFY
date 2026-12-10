# AGENTS.md — ASCIIFY Repository Guide

ASCIIFY is a privacy-first, 100% client-side web application built with Vite, vanilla TypeScript (strict mode), plain CSS custom properties, Canvas 2D, and Web Workers (`OffscreenCanvas`) that converts uploaded images and live webcam video into terminal-style ASCII art without ever sending pixels or frames off the user's device.

## Read in this order

1. `AGENTS.md` (this file)
2. `PROJECT.md` (the full specification — source of truth for WHAT to build)
3. `docs/PROGRESS.md` (what is done, in progress, or remaining across P0–P6)
4. `docs/DECISIONS.md` (every decision that clarified or overrode `PROJECT.md`)
5. `docs/HANDOFF.md` (exact state at the last stop, test results, and next step)
6. `docs/ARCHITECTURE.md` (how modules, worker messages, and state are organized)

## Rules for any agent working here

- Never contradict `PROJECT.md` unless `docs/DECISIONS.md` explicitly records an override.
- Work **one phase at a time** (P0–P6) and **stop for user review** after each phase.
- Do not add features outside `PROJECT.md` without asking first.
- Keep `src/converter/` pure, DOM-free, and Worker-free; keep all pixel processing off the main thread in `src/worker.ts`.
- Never use `innerHTML` with user-controlled input.
- Update `docs/PROGRESS.md`, `docs/HANDOFF.md` (and `docs/DECISIONS.md` / `docs/ARCHITECTURE.md` when applicable) **before** ending any session or after every completed task.
- Run all checks (`typecheck`, `build`, `test`, and relevant `test:e2e`) before marking any task `DONE`.
- Follow the Git discipline: commit completed tasks (`P2-03: ... (tests pass)`), tag finished phases (`git tag phase-N-done`), never leave the repo broken (use `wip/<task-id>` if pausing mid-task), and push after each phase if a remote is configured (ask the user for the remote URL if none exists).

## Resuming in a fresh session

When starting in a new session:
1. Read the 6 files in the **"Read in this order"** list above.
2. Run install (if `node_modules/` is missing), `build`, `typecheck`, `test`, and `test:e2e`; compare the results against `docs/HANDOFF.md`.
3. If build or test results differ from `docs/HANDOFF.md`, report the difference to the user before writing any code.
4. Confirm the next task (`EXACT next step` in `docs/HANDOFF.md`) with the user, then continue.

## Quick commands

> **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, invoke `npm.cmd` (and `npx.cmd`) directly. In `playwright.config.ts`, E2E tests serve `dist/` via `vite preview` (run `npm run build` before running `playwright test` directly).

- **Install dependencies:** `npm install` (and `npx playwright install chromium` for E2E)
- **Dev server:** `npm run dev`
- **Production build:** `npm run build` (runs `tsc --noEmit && vite build`)
- **Typecheck:** `npm run typecheck` (`tsc --noEmit`)
- **Unit tests:** `npm test` (`vitest run`)
- **E2E tests:** `npm run test:e2e` (`vite build && playwright test`)
- **Lint:** No separate ESLint/Prettier script is configured; strict static checks are enforced via `npm run typecheck` (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noUncheckedIndexedAccess`).

## Environment requirements

- **Node.js:** v20+ LTS recommended (verified on `v26.15.0`)
- **Package manager:** `npm` (verified on `11.21.3`)
- **Playwright browsers:** Chromium (`npx playwright install chromium`)
- **Git:** `git` CLI (`2.56+`)
- **Webcam / HTTPS:** `navigator.mediaDevices.getUserMedia` requires a secure context (`https://`, `http://localhost`, or `http://127.0.0.1`).
