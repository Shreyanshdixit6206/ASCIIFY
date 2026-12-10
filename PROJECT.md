# ASCII Image Terminal — Build Plan

Dec 10, 2026 · @Shreyansh Dixit

## Overview and goals

Build a fully client-side web app, working name **ASCIIFY**, that turns any uploaded image into text art shown inside a minimal terminal window. No server is needed: the browser's Canvas API reads the pixels, so images never leave the user's device. That makes it fast, private and free to host.

**Must have (v1)**

- Upload by drag-and-drop, file picker or paste (Ctrl+V); JPG, PNG, WebP, GIF (first frame).
- Live conversion as the user moves sliders: width in characters, contrast, brightness, invert.
- Character sets: standard ramp, detailed 70-char ramp, blocks, digits only, letters only, binary 0/1, custom.
- Output in a terminal-style panel with a typing/scan-line reveal animation.
- Export: copy text, download .txt, download as PNG.
- Live webcam mode: real-time ASCII video of the camera feed, with snapshot and recording.
- Fully responsive from 320 px phones to 4K screens; light and dark theme.

**Success criteria:** a 4000 px photo converts in under 200 ms at 120 columns; Lighthouse scores of 95+ for performance and accessibility; works on mobile Safari and Chrome.

## How image-to-ASCII works

Every character is a "pixel" whose ink density stands in for brightness. The pipeline has five steps:

1. **Load** the file into an `Image` via `URL.createObjectURL`.
2. **Downscale** it onto a hidden `<canvas>` at `cols × rows`. Monospace characters are about twice as tall as wide, so `rows = round(cols × (imgH / imgW) × 0.5)`, otherwise the art looks stretched.
3. **Read pixels** with `ctx.getImageData()` and compute luminance per cell: `L = 0.2126·R + 0.7152·G + 0.0722·B` (0–255).
4. **Adjust**: apply contrast and brightness, optional gamma, optional invert (dark-on-light vs light-on-dark).
5. **Map** luminance to a character: `ramp[floor(L / 256 × ramp.length)]`, joining each row with `\n`.

**Character ramps** (dark → light):

| Name | Ramp |
| --- | --- |
| Standard | ` @%#*+=-:.  ` |
| Detailed | `$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\|()1{}[]?-_+~<>i!lI;:,"^`'. \` |
| Blocks | ` █▓▒░  ` |
| Digits | ` 8096532741  ` |
| Letters | ` MWNBHQEAKRXGDSZVUYOCPTFLJIi  ` |
| Binary | ` 10  ` |

**Quality upgrades (Phase 3):**

- **Color mode:** wrap each character in a span tinted with the cell's average RGB. Draw it on a canvas instead of thousands of DOM spans so it stays fast.
- **Edge detection:** a Sobel filter finds edges and picks `/ \ | _ -` by gradient angle, giving crisp outlines.
- **Dithering:** Floyd–Steinberg error diffusion keeps smooth gradients with short ramps such as binary.
- **Auto-calibrated ramp:** render each glyph once, measure its real ink coverage in the chosen font, and sort the ramp by it.

**Performance:** run the conversion in a Web Worker using `OffscreenCanvas`, and debounce slider input to about 16 ms so the UI never freezes on big images.

Prior art worth studying: [jp2a](https://github.com/cslarsen/jp2a), [ascii-image-converter](https://github.com/TheZoraiz/ascii-image-converter) and [aalib](https://aa-project.sourceforge.net/aalib/).

## Tech stack

Use Vite + vanilla TypeScript: the app is one screen, so a framework adds weight without benefit, and it keeps every line of the converter yours to explain in interviews.

| Layer | Choice | Why |
| --- | --- | --- |
| Build tool | Vite 6 | Instant dev server, tiny production build |
| Language | TypeScript | Typed pixel math, fewer bugs |
| Styling | Plain CSS with custom properties | Themes via variables, no runtime cost |
| Fonts | JetBrains Mono (output), Inter (UI) | Even glyph widths; clean UI text |
| Image work | Canvas 2D + OffscreenCanvas in a Web Worker | Runs fully in browser, off the main thread |
| PNG export | Canvas `toBlob()` | No extra library |
| Unit tests | Vitest | Same config as Vite |
| E2E tests | Playwright | Phone + desktop viewports in one suite |
| Hosting | Vercel | Same as your portfolio; free |

If you prefer React, swap in Vite + React; the converter module stays identical.

## Design system

The look is a quiet, near-monochrome page with one terminal window as the hero; every other element gets out of its way.

**Colors (dark default)**

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--bg` | #0B0B0C | #FAFAF9 | Page background |
| `--surface` | #141416 | #FFFFFF | Panels, terminal body |
| `--border` | #26262A | #E7E5E4 | 1 px hairlines |
| `--text` | #EDEDED | #1C1917 | Body text |
| `--muted` | #8A8A8E | #78716C | Labels, hints |
| `--accent` | #4ADE80 | #16A34A | Cursor, focus rings, one button |

**Type:** Inter 14–16 px for UI; JetBrains Mono for output, sized with `clamp()` so the art fits its container. Line-height 1.0 on the output so characters stack tightly.

**Terminal window:** 12 px radius, 1 px border, three small dots in the title bar, file name as the title (e.g. `~/asciify — cat.png`), blinking block cursor after the art, optional faint scan lines (off when `prefers-reduced-motion`).

**Spacing:** 4 px base scale (4, 8, 12, 16, 24, 32, 48). No shadows except a very soft one on the terminal.

**Responsive layout**

| Width | Layout |
| --- | --- |
| < 640 px | Single column; controls in a bottom sheet; sliders 44 px tall tap targets |
| 640–1024 px | Terminal on top, controls in a 2-column grid below |
| > 1024 px | Sidebar of controls (320 px) left, terminal fills the rest |

**Fit-to-screen trick:** measure the terminal width with a `ResizeObserver`, then set `font-size = containerWidth / (cols × 0.6)`; the art always fits without horizontal scroll. Offer pinch-zoom and a full-screen button for detail on phones.

## Architecture

The app is a single page with three modules: UI, a pure converter, and a worker that runs the converter off the main thread.

**Data flow:** Upload → decode to `ImageBitmap` → post to worker with settings → worker returns `{ text, colors? }` → renderer writes to terminal → export buttons read the same result.

**Folder structure**

```
asciify/
  index.html
  src/
    main.ts            // wires UI events
    state.ts           // settings store + localStorage
    converter/
      luminance.ts     // pure pixel math (unit tested)
      ramps.ts         // character sets
      dither.ts        // Floyd–Steinberg
      edges.ts         // Sobel
      convert.ts       // image data → string
    worker.ts          // OffscreenCanvas + convert
    ui/
      dropzone.ts
      controls.ts
      terminal.ts      // render + typing animation
      export.ts        // copy, .txt, .png
    styles/
      tokens.css  base.css  terminal.css  layout.css
  tests/  unit/  e2e/
```

**Controls panel:** width slider (40–300 cols), character set select + custom field, contrast, brightness, invert toggle, color toggle, edge toggle, dither toggle, reset. Settings persist in localStorage.

**Edge cases to handle:** files over 20 MB (reject politely), transparent PNGs (flatten onto the background color), EXIF-rotated phone photos (`createImageBitmap` with `imageOrientation: 'from-image'`), non-image files, and very tall images (cap rows at 300).

## Live webcam mode

Live mode reuses the same converter on camera frames, aiming for 24–30 fps at 100 columns on a mid-range laptop and 15+ fps on phones.

**How it works**

1. User clicks **Go live** (a second tab next to **Upload**). Request the camera with `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })`.
2. Attach the stream to a hidden, muted `<video playsinline>` element (`playsinline` is required on iOS).
3. Run a frame loop with `video.requestVideoFrameCallback` (fall back to `requestAnimationFrame`). Each frame: `createImageBitmap(video)` → transfer it to the worker → receive text → write it to the terminal.
4. **Back-pressure:** only send a new frame when the worker has returned the previous one (one frame in flight). This drops frames instead of piling up lag.
5. Render with a single `textContent` assignment per frame (plain mode) or one canvas draw (color mode); never rebuild DOM spans per frame.
6. On **Stop**, tab hide (`visibilitychange`) or leaving the page: call `track.stop()` on every track and cancel the loop so the camera light turns off.

**Live controls:** mirror toggle (on by default for the front camera), switch camera (front/back on phones), FPS cap (15 / 24 / 30), width slider capped at 160 columns in live mode, plus all normal settings (charset, contrast, invert, color). A small FPS counter sits in the terminal title bar.

**Capture:** **Snapshot** freezes the current frame into normal mode so it can be edited and exported. **Record** draws each ASCII frame onto a canvas, captures it with `canvas.captureStream(24)` and `MediaRecorder`, and downloads a .webm clip (max 15 s).

**Privacy and errors:** frames are processed only in the browser and never uploaded; say so under the button. Handle these cases with a clear message in the terminal: permission denied (`NotAllowedError`), no camera found (`NotFoundError`), camera busy in another app (`NotReadableError`), and pages not served over HTTPS (camera access requires a secure context; localhost is fine).

**Performance tips:** reuse one `OffscreenCanvas` in the worker rather than creating one per frame; skip dithering and edge mode above 120 columns; when FPS drops below 12 for 2 seconds, lower the width by 20% automatically and show a small notice.

## Build phases in Antigravity

Give the agent one phase at a time, review its plan and browser screenshots before approving, and commit after each phase. Antigravity's agent can work across the [editor, terminal and browser](https://antigravity.google/product/antigravity-ide), and you can comment on its plan artifacts to steer it, so use those comments instead of restarting.

**Setup:** create an empty folder, open it in Antigravity, set the review policy to "agent asks for review" so you approve each plan. Paste the overview and design system sections of this doc into a `PROJECT.md` file first so every prompt can say "follow PROJECT.md".

1. **Phase 0 — Scaffold (½ day)** Prompt: *"Follow PROJECT.md. Scaffold a Vite + vanilla TypeScript app named asciify with the folder structure listed. Add tokens.css with the dark and light color tokens, load Inter and JetBrains Mono, set up Vitest and Playwright. Run the dev server and show me a screenshot."*
2. **Phase 1 — Core converter (1 day)** Prompt: *"Implement src/converter as pure functions: luminance, contrast/brightness/invert, aspect-corrected downscale (0.5 factor), and ramp mapping with the six ramps in PROJECT.md. Write Vitest unit tests: an all-black image maps to the darkest char, all-white to space, a 2-pixel gradient to two different chars."*
3. **Phase 2 — Terminal UI (1 day)** Prompt: *"Build the dropzone (drag, click, paste) and the terminal window component per the design system: title bar with three dots and file name, monospace output with line-height 1, blinking accent cursor, line-by-line reveal animation that respects prefers-reduced-motion. Use ResizeObserver to scale font-size so the art never scrolls horizontally."*
4. **Phase 3 — Controls + worker (1 day)** Prompt: *"Add the controls panel (width, charset incl. custom, contrast, brightness, invert, reset) with live preview debounced to 16 ms. Move conversion into a Web Worker with OffscreenCanvas. Persist settings to localStorage. Verify a 4000 px image converts in under 200 ms."*
5. **Phase 4 — Responsive layout (½ day)** Prompt: *"Implement the three breakpoints from PROJECT.md: bottom-sheet controls under 640 px, stacked grid to 1024 px, 320 px sidebar above. Test in the browser at 375, 768 and 1440 px widths and show screenshots of each."*
6. **Phase 5 — Export + polish (½ day)** Prompt: *"Add Copy (with a toast), Download .txt and Download PNG (render the text onto a canvas in the terminal colors). Add the theme toggle, empty state with a sample image, focus rings, aria-labels and keyboard shortcuts (C copy, S save, I invert)."*
7. **Phase 6 — Advanced modes (1–2 days)** Prompt: *"Add color mode rendered on canvas, Sobel edge mode using / \\ | \_ -, and Floyd–Steinberg dithering, each as a toggle with unit tests."*

**Tips for working with the agent:** keep prompts to one phase; ask for tests in the same prompt as the code; when output looks off, attach a screenshot and describe the exact problem ("faces look stretched vertically") rather than "fix it".

## Antigravity master guide

Give the agent the whole project once as a spec file, make it plan before coding, then have it build phase by phase against that spec, checking its own work in the browser after each phase.

### Step-by-step workflow

1. **Install and open:** install Antigravity, sign in, create an empty folder `asciify`, and open it as the workspace.
2. **Set review policy:** in settings, choose that the agent asks for review of plans and terminal commands. You approve each phase; it cannot run ahead.
3. **Create `PROJECT.md`:** copy the master prompt below into a file named `PROJECT.md` at the root of the folder. This is the single source of truth the agent re-reads every phase.
4. **Start in planning mode:** open the agent panel, pick the strongest model available, choose the Planning mode (not Fast), and paste: *"Read PROJECT.md fully. Do not write code yet. Produce an implementation plan artifact covering every section, list any ambiguities as questions, and wait for my approval."*
5. **Review the plan:** read the plan artifact and comment directly on any line that is wrong. Answer its questions. Approve only when it matches PROJECT.md.
6. **Build one phase at a time:** say *"Implement Phase 0 from PROJECT.md only. When done, run the tests, open the app in the browser, take screenshots at 375, 768 and 1440 px, and stop for review."* Repeat for each phase.
7. **Commit after each approved phase:** `git commit -m "phase N: ..."`, so you can roll back if a later phase breaks something.
8. **When something is wrong:** comment on the screenshot or diff with the exact symptom and the PROJECT.md rule it breaks (e.g. "Art scrolls horizontally at 375 px; violates Responsive rule 3"). Never just say "fix it".
9. **Final check:** ask for *"Run every item in the Acceptance checklist of PROJECT.md and report pass/fail with evidence."*

### Master prompt (save as PROJECT.md)

```markdown
# PROJECT: ASCIIFY — Image & Webcam to Terminal ASCII Art

You are a senior front-end engineer. Build a production-quality, fully
client-side web app that converts an uploaded image OR a live webcam feed
into text art (characters only, no image graphics in the output) shown
inside a minimal terminal-style window. Read this whole file before
planning. Follow it exactly. If something is unclear, ASK; never guess.

## 1. Hard rules
- Stack: Vite + vanilla TypeScript (strict mode). NO React, NO UI
  frameworks, NO CSS frameworks, NO image-processing libraries.
- 100% client-side. No backend. Images/frames never leave the device.
- All pixel processing runs in a Web Worker using OffscreenCanvas.
- Output text uses ONLY characters from the selected character set.
- Plain CSS with custom properties. Mobile-first. No horizontal page
  scroll at any width from 320px up.
- Accessible: keyboard operable, visible focus, aria-labels, respects
  prefers-reduced-motion and prefers-color-scheme.
- Work in phases (section 9). Finish, test and stop after each phase.

## 2. Folder structure (create exactly this)
asciify/
  index.html
  PROJECT.md
  src/
    main.ts          // bootstraps app, wires events
    state.ts         // typed settings store, persisted to localStorage
    converter/
      luminance.ts   // pure functions
      ramps.ts       // character sets
      adjust.ts      // contrast, brightness, gamma, invert
      dither.ts      // Floyd-Steinberg
      edges.ts       // Sobel edge characters
      convert.ts     // ImageData + settings -> { text, colors? }
    worker.ts        // receives ImageBitmap + settings, returns result
    live/
      camera.ts      // getUserMedia, start/stop, switch camera
      loop.ts        // frame loop with back-pressure + FPS counter
      recorder.ts    // canvas.captureStream + MediaRecorder
    ui/
      dropzone.ts  controls.ts  terminal.ts  export.ts  toast.ts  tabs.ts
    styles/
      tokens.css  base.css  layout.css  terminal.css  controls.css
  tests/unit/  tests/e2e/  public/sample.jpg

## 3. Conversion algorithm (converter/)
1. Downscale source to cols x rows where
   rows = round(cols * (srcH / srcW) * 0.5)   // chars are ~2x tall
   Cap rows at 300.
2. Luminance per cell: L = 0.2126*R + 0.7152*G + 0.0722*B (0-255).
   Transparent pixels are composited onto the background color first.
3. Adjust: contrast (-100..100), brightness (-100..100), invert (bool).
4. Map: char = ramp[floor(L / 256 * ramp.length)], ramp ordered
   DARK -> LIGHT for light-on-dark terminal; reverse when invert=true.
5. Join rows with \n. Return { text, colors } where colors is a
   Uint8ClampedArray of per-cell RGB only when color mode is on.
Ramps (dark -> light):
- standard: "@%#*+=-:. "
- detailed: "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\|()1{}[]?-_+~<>i!lI;:,\"^`'. "
- blocks:   "█▓▒░ "
- digits:   "8096532741 "
- letters:  "MWNBHQEAKRXGDSZVUYOCPTFLJIi "
- binary:   "10 "
- custom:   user text, min 2 chars, deduplicated
Optional modes: color (tint each char with cell RGB, drawn on canvas),
edges (Sobel; choose / \ | _ - by gradient angle above a threshold),
dither (Floyd-Steinberg on luminance before mapping).

## 4. Image mode
- Input: drag-and-drop, click to browse, paste (Ctrl/Cmd+V).
- Accept image/jpeg, png, webp, gif (first frame). Max 20 MB.
- Decode with createImageBitmap(file, { imageOrientation: 'from-image' }).
- Reject non-images and >20 MB with a friendly message in the terminal.
- Live preview on every setting change, debounced 16 ms.
- Target: 4000px image at 120 cols converts in < 200 ms.

## 5. Live webcam mode
- Tabs at top of the panel: [Upload] [Go live].
- getUserMedia({ video: { facingMode: 'user', width:{ideal:640},
  height:{ideal:480} }, audio:false }) into a hidden muted
  <video playsinline autoplay>.
- Frame loop: requestVideoFrameCallback (fallback rAF). Only ONE frame
  in flight to the worker; drop frames otherwise. FPS cap 15/24/30.
- Render plain mode with ONE textContent write per frame; color mode
  with one canvas draw. Never create per-character DOM nodes per frame.
- Controls: Start/Stop, mirror (default on for front cam), switch
  camera, FPS cap, width capped at 160 cols, plus all normal settings.
- FPS counter in the terminal title bar.
- Auto-degrade: if FPS < 12 for 2 s, reduce cols by 20% and toast it.
- Snapshot: freeze current frame into Image mode for export.
- Record: draw ASCII frames to a canvas, captureStream(24) +
  MediaRecorder -> download .webm, max 15 s, visible timer.
- ALWAYS stop all tracks on Stop, tab switch, visibilitychange hidden,
  and pagehide. Camera light must turn off.
- Errors shown in-terminal: NotAllowedError, NotFoundError,
  NotReadableError, insecure context.
- Text under the button: "Processed on your device. Nothing is uploaded."

## 6. Design system (clean, minimal, terminal)
Tokens (dark default / light):
--bg #0B0B0C / #FAFAF9   --surface #141416 / #FFFFFF
--border #26262A / #E7E5E4   --text #EDEDED / #1C1917
--muted #8A8A8E / #78716C   --accent #4ADE80 / #16A34A
Fonts: Inter (UI, 14-16px), JetBrains Mono (output, line-height 1).
Spacing scale 4/8/12/16/24/32/48. Radius 12px. 1px hairline borders.
One soft shadow on the terminal only. Accent used sparingly: cursor,
focus ring, primary button.
Terminal window: title bar with three small muted dots, title like
"~/asciify — cat.png" (or "~/asciify — live · 24 fps"), blinking
block cursor after the art, line-by-line reveal on new image (disabled
under prefers-reduced-motion and in live mode). No neon, no gradients,
no glassmorphism, no emoji.
Empty state: terminal shows "$ drop an image or press Go live_".

## 7. Responsive rules
1. < 640px: single column, terminal first, controls in a bottom sheet
   (drag handle, 44px min tap targets).
2. 640-1024px: terminal on top, controls in a 2-column grid below.
3. > 1024px: 320px controls sidebar left, terminal fills the rest.
4. Output font-size = containerWidth / (cols * 0.6) via ResizeObserver,
   so the art never scrolls horizontally. Full-screen button on terminal.

## 8. Export & extras
Copy text (toast "Copied"), Download .txt, Download .png (render text
in current theme colors onto canvas), theme toggle, Reset settings.
Shortcuts: C copy, S save .txt, I invert, L toggle live, Esc stop live.

## 9. Phases (stop for review after each)
P0 Scaffold, tokens, fonts, Vitest + Playwright setup.
P1 Converter + unit tests.
P2 Dropzone + terminal UI + responsive layout.
P3 Controls, worker, localStorage, performance target.
P4 Live webcam mode (sections 5).
P5 Export, shortcuts, theme, accessibility polish.
P6 Color, edges, dither modes + tests.
After each phase: run tests, open the app in the browser, screenshot
at 375, 768, 1440px, list what was done and anything not done.

## 10. Acceptance checklist
- [ ] Black image -> darkest char everywhere; white -> spaces.
- [ ] Portrait and landscape photos keep correct proportions.
- [ ] No horizontal scroll at 320, 375, 768, 1440, 2560px.
- [ ] 4000px image converts < 200 ms at 120 cols.
- [ ] Live mode >= 24 fps at 100 cols on desktop Chrome.
- [ ] Camera light turns off on Stop and on tab switch.
- [ ] Permission denied shows a helpful message, no crash.
- [ ] Copy, .txt, .png, .webm exports all work.
- [ ] Keyboard-only use works; axe-core shows no serious issues.
- [ ] Lighthouse performance and accessibility >= 95.
- [ ] Works in Chrome, Firefox, Safari desktop and iOS Safari.

## 11. Do NOT
- Do not add features not listed here without asking.
- Do not change the stack, colors or folder structure.
- Do not use innerHTML with user input.
- Do not skip tests or mark a phase done with failing tests.
```

**Why this prompt avoids mistakes:** it fixes the stack and folder layout, gives exact formulas and character sets, states measurable acceptance tests, and lists explicit "do not" rules, which leaves the agent little room to improvise.

## Testing, deployment and stretch goals

Testing doubles as an SQA portfolio piece: write a short test plan and keep the reports in the repo.

**Testing checklist**

- [ ] Unit: luminance, ramp mapping, aspect ratio, dithering (Vitest, 90%+ coverage on `converter/`)
- [ ] E2E: upload → output appears → copy works, at 375, 768 and 1440 px (Playwright)
- [ ] Visual regression: Playwright screenshot comparisons of the terminal for a fixed sample image
- [ ] Edge cases: 0-byte file, 25 MB file, PDF renamed to .jpg, transparent PNG, rotated phone photo
- [ ] Accessibility: keyboard-only run, axe-core scan, reduced-motion check
- [ ] Performance: Lighthouse 95+; conversion timing logged for 1, 4 and 12 MP images
- [ ] Cross-browser: Chrome, Firefox, Safari (desktop and iOS)

**Deployment:** push to GitHub, import into Vercel (framework preset: Vite), add a GitHub Actions workflow that runs unit and E2E tests on every pull request. Add the live link and a GIF demo to your portfolio and README.

**Stretch goals**

- GIF and video to animated ASCII, exportable as .gif.
- Share link that encodes settings in the URL.
- Installable PWA that works offline.
- Braille mode (⠀–⣿) for 2×4 sub-pixel detail per character.

**Estimated total:** 5–7 days of focused work for v1 (Phases 0–5), plus 1–2 days for advanced modes.
