# Architecture — ASCIIFY

## 1. Repository & Folder Tree

```text
asciify/
  AGENTS.md                  # Agent entry point & rules
  CLAUDE.md                  # Tool redirect -> AGENTS.md
  GEMINI.md                  # Tool redirect -> AGENTS.md
  .cursorrules               # Tool redirect -> AGENTS.md
  PROJECT.md                 # Full product & engineering specification (source of truth)
  index.html                 # Single-page HTML shell (#app root, dark default attribute)
  package.json               # Scripts (dev, build, typecheck, test, test:e2e) & dependencies
  tsconfig.json              # Strict TypeScript compiler configuration
  vite.config.ts             # Vite + Vitest configuration
  playwright.config.ts       # Playwright E2E configuration (serves dist/ via vite preview)
  public/
    sample.jpg               # Local sample JPEG image for empty-state quick test
  docs/
    PROGRESS.md              # Live P0–P6 task checklist, acceptance checklist, known issues
    DECISIONS.md             # Append-only log of spec clarifications and overrides
    HANDOFF.md               # Session-end state snapshot and exact next step
    ARCHITECTURE.md          # Module map, data flows, worker protocol, state types
  src/
    vite-env.d.ts            # Vite client ambient types (.css imports)
    main.ts                  # App bootstrap, mode orchestration, debouncing, worker lifecycle, shortcuts
    state.ts                 # Typed AppSettings / AppState store, bounds clamping, localStorage sync
    worker.ts                # Web Worker: reusable OffscreenCanvas downscale + pure converter call
    converter/
      luminance.ts           # Alpha compositing onto terminal surface + Rec. 709 luminance
      adjust.ts              # Brightness, contrast, internal gamma, and inversion math
      ramps.ts               # Built-in ramps, custom ramp dedup/validation, density mapping
      dither.ts              # Floyd–Steinberg 2D luminance error diffusion (P6)
      edges.ts               # Sobel gradient filter & directional edge characters (P6)
      convert.ts             # Pure ImageData -> { text, cols, rows, colors? } pipeline
    live/
      camera.ts              # getUserMedia, facingMode toggle, error mapping, strict track.stop()
      loop.ts                # rVFC/rAF frame loop, 1-in-flight back-pressure, FPS + auto-degrade
      recorder.ts            # ASCII canvas renderer + captureStream(24) + MediaRecorder (.webm/.mp4)
    ui/
      tabs.ts                # [Upload] / [Go live] accessible tab switcher
      dropzone.ts            # Drag/drop, file picker, Ctrl+V paste, MIME/size validation, ImageBitmap decode
      controls.ts            # Adjustment sliders, charset selector, mobile bottom sheet, reset
      terminal.ts            # Terminal chrome, ResizeObserver + measureText scaling, reveal anim, fullscreen
      export.ts              # Clipboard copy, .txt download, theme-colored .png canvas export
      toast.ts               # Accessible aria-live toast notifications
    styles/
      tokens.css             # Dark/light CSS variables, typography, spacing scale, radius
      base.css               # Box-sizing reset, overflow guard, focus-visible rings, sr-only
      layout.css             # Responsive breakpoints (<640px, 640–1024px, >1024px)
      terminal.css           # Terminal window, 3-dot bar, cursor blink, scanlines, fullscreen
      controls.css           # Controls panel, sliders, bottom sheet styles
  tests/
    unit/                    # Vitest pure unit tests (converter/, state)
    e2e/                     # Playwright E2E, responsive, accessibility, performance specs
```

---

## 2. Data Flow Diagrams

### Image Mode (`Upload` tab)
```text
File / Paste / Sample
  │
  ▼ dropzone.ts (MIME + 0B..20MB check)
createImageBitmap(file, { imageOrientation: 'from-image' })
  │
  ▼ main.ts (debounced 16 ms on slider changes; assigns monotonic requestId)
postMessage({ requestId, bitmap, settings }, [bitmap])   ──► worker.ts
                                                               │
                                         OffscreenCanvas.drawImage(cols, rows)
                                         ctx.getImageData(0, 0, cols, rows)
                                         convertImageData(imageData, settings)
                                                               │
main.ts ◄── postMessage({ requestId, result }, [colors.buffer])┘
  │
  ├─ if requestId !== latestRequestId: discard stale response
  └─ terminal.ts (single textContent write or canvas draw + reveal anim)
       └─ export.ts reads cached latest result (Copy / .txt / .png)
```

### Live Webcam Mode (`Go live` tab)
```text
camera.ts: getUserMedia(facingMode) ──► hidden <video playsinline muted autoplay>
  │
  ▼ loop.ts (rVFC / rAF gated by fpsCap 15/24/30 AND !inFlight)
createImageBitmap(video)
  │
  ▼ postMessage({ requestId, bitmap, settings, mirror }, [bitmap]) ──► worker.ts
                                                                         │
main.ts / loop.ts ◄── { requestId, result } ─────────────────────────────┘
  │
  ├─ inFlight = false; update rolling FPS counter; auto-degrade cols -20% if FPS < 12 for 2s
  ├─ terminal.ts: single pre.textContent write (plain) or single canvas draw (color)
  └─ recorder.ts (if recording): draw frame to recording canvas -> MediaRecorder (.webm/.mp4, <=15s)

Exit triggers (Stop button / Upload tab / Esc / L / visibilitychange=hidden / pagehide):
  └─ cancel rVFC/rAF + stop MediaRecorder + stream.getTracks().forEach(t => t.stop())
```

---

## 3. Worker Message Protocol (`src/worker.ts`)

Every message includes a monotonic `requestId: number` so `main.ts` discards stale out-of-order results (`D-003`).

```ts
export interface WorkerConvertRequest {
  readonly type: 'convert';
  readonly requestId: number;
  readonly bitmap: ImageBitmap; // Transferred zero-copy; closed in worker finally{}
  readonly settings: ConversionSettings;
  readonly mirror?: boolean;
  readonly isLive?: boolean;
}

export interface WorkerConvertSuccess {
  readonly type: 'result';
  readonly requestId: number;
  readonly result: ConversionResult; // colors?.buffer transferred back when color=true
  readonly durationMs: number;
}

export interface WorkerConvertError {
  readonly type: 'error';
  readonly requestId: number;
  readonly message: string;
}

export type WorkerResponse = WorkerConvertSuccess | WorkerConvertError;
```

- **Crash recovery:** `main.ts` attaches `worker.onerror` and `worker.onmessageerror` handlers, renders an explicit error message in the terminal, clears any `inFlight` gate, terminates the crashed worker, and spawns a fresh `Worker` instance.

---

## 4. State Shape (`src/state.ts`)

```ts
export type RampId =
  | 'standard'
  | 'detailed'
  | 'blocks'
  | 'digits'
  | 'letters'
  | 'binary'
  | 'custom';

export type ThemeMode = 'dark' | 'light';
export type AppTab = 'upload' | 'live';
export type FpsCap = 15 | 24 | 30;

export interface AppSettings {
  readonly cols: number;        // 40..300 (image), 40..160 (live); default 100 (<640px) or 120 (>=640px)
  readonly rampId: RampId;
  readonly customRamp: string;  // Min 2 chars after deduplication
  readonly contrast: number;    // -100..100
  readonly brightness: number;  // -100..100
  readonly invert: boolean;
  readonly color: boolean;      // P6
  readonly edges: boolean;      // P6
  readonly dither: boolean;     // P6
  readonly theme: ThemeMode;
}
```

`AppSettings` is validated/clamped on load and persisted in `localStorage`.

---

## 5. Extending ASCIIFY

### How to add a new character ramp
1. Add the ramp ID to `RampId` and its dark-to-light character string to `RAMPS` in `src/converter/ramps.ts`.
2. Add the `<option>` entry in `src/ui/controls.ts` charset `<select>`.
3. Add ramp validation & mapping assertions in `tests/unit/ramps.test.ts` (and `smoke.test.ts` if checking built-in ramp keys).
4. Run `npm run typecheck`, `npm test`, and `npm run test:e2e`.

### How to add a new conversion mode
1. Implement the pure pixel/luminance transform in `src/converter/` (zero DOM/Worker imports).
2. Add the boolean/config field to `ConversionSettings` (`src/converter/convert.ts`) and `AppSettings` (`src/state.ts`, with validation & persistence default).
3. Wire the toggle/control in `src/ui/controls.ts` and handle any live-mode performance guard in `src/live/loop.ts` or `src/worker.ts`.
4. Add unit tests in `tests/unit/` covering the algorithm and E2E verification in `tests/e2e/`.
