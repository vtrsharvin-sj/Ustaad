# Ustaad final report (Phase 8)

Ustaad is a guided Arduino course (5 modules, 50 topics, ids `l1`–`l50`) built on the Velxio simulator, with a Sarvam AI tutor in English, Hindi and Tamil. This report records the results of the final verification run. Nothing was deployed or pushed.

The [light edition notes](ustaad-light-release.md) contain the screen changes, setup, merge review and a 90-second demo. The local Vite build and learning flows are ready for a demo. A public release still needs the broader Velxio type and lint backlog addressed and live service validation. Full repository ESLint reported 42 errors and 1,487 warnings. The Ustaad scan had no errors.

## Test results

| Check | Pass | Fail | Skip / n/a | Blocked | Notes |
|---|---|---|---|---|---|
| Ustaad unit and property tests (vitest) | 1,321 tests in 131 files | 0 | 0 | 0 | `npx vitest run src/__tests__/ustaad` |
| Ustaad browser specs (Chromium) | 47 specs across the main run and targeted reruns | 0 | 0 | 0 | `node e2e-ustaad/run.mjs` |
| 50-topic matrix | 931 | 0 | 19 n/a | 0 | See `ustaad-topic-matrix.md`. Topic 48 (debugging) compiles with an error on purpose, so its simulation check is n/a. |
| End-to-end journeys | 10 | 0 | 0 | 0 | Zero page errors |
| Loading, empty, offline, error and recovery states | 39 | 0 | 0 | 0 | `states.spec.mjs` |
| Control audit | 254 controls, none dead | 0 | 0 | 0 | Disabled for a stated reason: Undo/Redo (empty history), Delete wire (no selection), Speak (AI unavailable), Send (empty input), Show Files and Show Console (Beginner mode) |
| Accessibility (axe, keyboard) | pass | 0 | 0 | 0 | `a11y.spec.mjs` |
| Responsive (6 viewports × 2 themes × 15 screens) | 180 screenshots | 0 | 0 | 0 | `e2e-ustaad/review/final/responsive/` |
| Backend Ustaad tests (pytest) | 49 | 0 | 0 | 0 | |
| Live Sarvam AI (chat, TTS, STT, translation) | – | – | – | blocked | The Sarvam account has used up its credit. The tests cover the credits-exhausted path (HTTP 402) and the service-unavailable path (HTTP 503). |
| Firefox and WebKit | 20 journeys | 0 | 0 | 0 | Ten core journeys per engine, plus the light theme and switch checks. |

### Static checks and build

| Check | Result |
|---|---|
| `npx vite build` | Succeeds. `npm run build` also runs `tsc -b`, which fails on Velxio's own type errors, so the build is run with Vite directly. |
| `tsc -b` | 345 errors, all in Velxio files (baseline 374). 0 in Ustaad files. |
| ESLint, Ustaad files | 0 errors, 49 warnings |
| Bundle scan (`scripts/check-ustaad-chunks.mjs`) | No `sk_` secrets in 129 JS files. No Teacher-mode unlock path. avr8js, rp2040js and ngspice are not in the initial load. |
| i18n keys (`scripts/check-ustaad-i18n-keys.mjs`) | 713 keys used, 0 missing in en, hi or ta |

### Repository checks after the light edition changes

- Vitest ran 11,177 passing tests and skipped 46. The previously failing I²C, solver path and Windows timing cases now pass.
- Pytest passed all 267 tests, including 49 Ustaad tests. The development dependencies now include pytest-asyncio.
- `tsc -b`: 345 Velxio errors, 29 fewer than the baseline.

## Bugs fixed in Phases 7 and 8

- A save failure showed two toasts. `saveNotices.ts` is now the only source.
- Opening a project rewrote it and changed its "edited" date. Autosave now skips unchanged content (`isUnchanged`).
- Damaged progress data crashed the app. `hasValidProgressShape` now detects it, never overwrites it, and keeps the raw data for recovery.
- Pressing Delete with a wire selected also deleted a part.
- Reset circuit did not restore parts that had been deleted.
- In Topic 2, the starting parts overlapped. They now use fixed starter positions; the lesson data is unchanged.
- The `/` route loaded the AVR and RP2040 emulators up front. `UstaadMount` is now lazy, and the initial JS went from 3,446 KB to about 2,130 KB.
- Axe issues: contrast of the primary-fill buttons, the XP colour, the profile menu name, the topic link names, the unlabelled view-mode buttons and board selector, and the canvas focus ring.
- The dashboard said "You have not started yet" while a topic was in progress.
- The topic tab title was replaced by Velxio's editor title once the lazy editor loaded. `useDocumentTitle` now re-applies the topic title.
- The browser tests used the wrong IndexedDB key for projects.
- Project `.vlx` import and the compile checks now poll `/api/compile/start` and then `/api/compile/status/<job_id>`.
- Hindi and Tamil wiring hints and solutions (task 22.6) are generated from the same circuit definitions as English. A test checks that the English output matches.

## Visual consistency audit (task 17.9)

I reviewed the 180 responsive screenshots and the journey screenshots against the design tokens. All items are resolved or explained:

| Item | Status |
|---|---|
| Dashboard "not started" text contradicted the in-progress topic | Fixed |
| Library and Add-component buttons used a lower-contrast blue than the other primary buttons | Fixed (`--u-primary-fill`) |
| SPICE summary pill appeared in Beginner mode | Fixed (hidden in Beginner) |
| Tutor input placeholder and board selector did not match the token colours in dark theme | Fixed |
| The quick-action chips under the tutor are cut off at 360 px | Explained: the row scrolls sideways on purpose, so the buttons keep their full labels |
| Playground template cards show a generic board icon | Explained: a template's circuit thumbnail is drawn when the template is first opened as a project. My Projects then shows the real thumbnail. |
| Velxio editor surfaces (canvas, Monaco) use Velxio's own type scale | Explained: Ustaad colours are applied through tokens. Velxio's layout is left unchanged to avoid regressions. |

## Performance and accessibility findings

- The initial load does not include avr8js, rp2040js or ngspice. These load only on topic or editor pages.
- The largest chunks are `index` (about 2.2 MB, 588 KB gzip) and `EditorPage` (1.8 MB, 514 KB gzip). Both are mostly Velxio code.
- Thumbnails are SVG, at most 60 KB each, and are redrawn at most once every 30 seconds.
- Axe found no serious or critical violations on the 11 audited screens in either theme. The keyboard focus ring shows only during keyboard use.

## Known limitations

- Live AI responses could not be checked because the Sarvam account is out of credit. The tutor shows one clear notice in that case. Authored hints, the bundled Hindi and Tamil text and the whole course still work without AI.
- The complete browser suite targets Chromium. Firefox and WebKit were checked on the ten journeys and the light edition smoke test.
- Velxio's ngspice wasm sometimes logs a "Failed to fetch" page error during simulation. This is a Velxio issue. The AI-unavailable spec ignores it.
- `npm run build` fails because of Velxio's existing type errors. Use `npx vite build`.
- Topics 11–20 depend on the runtime translation service only when their bundled Hindi or Tamil step text is missing. The bundles are complete now; the tests remove them on purpose to exercise that path.

## Running it

1. Put `SARVAM_API_KEY` in `velxio/backend/.env` (not committed). Optional: `FRONTEND_URL`, `VELXIO_LICENSE_KEY`.
2. In `velxio/`, run `start_backend.bat`. The backend serves on port 8001.
3. In `velxio/`, run `start_frontend.bat`, then open http://localhost:5173. Use the same browser profile to keep progress.

External dependencies: the Sarvam AI API (chat, Bulbul TTS, Saaras STT, Mayura translation), the Arduino CLI used by the Velxio backend to compile sketches, and the npm and pip packages in the lock files.

Related documents: `README.md`, `ustaad-architecture.md`, `ustaad-demo-guide.md`, `ustaad-production-checklist.md`, `ustaad-topic-matrix.md`.
