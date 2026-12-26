# Ustaad baseline (task 1.1)

Recorded 2026-12-26 on commit `182596e` (working tree also has untracked upstream folders: `.github/`, `scripts/`, `test/`, `vscode-extension/` and others). Every failure below existed **before** any Ustaad learning-platform change. Later phases must not add new failures to these lists.

All commands were run in `C:\velxio\frontend`. Raw logs are in `C:\velxio\.baseline\` (not committed).

## Summary

| Check | Command | Result |
|---|---|---|
| Type check | `npx tsc -b` | **374 errors in 111 files** (exit non-zero) |
| Lint | `npm run lint` | **43 errors, 1445 warnings** in 13 files with errors |
| Unit tests | `npx vitest run` | **10 files failed / 726 passed / 12 skipped; 21 tests failed / 9820 passed / 64 skipped** |
| Production bundle | `npx vite build` | **Succeeds** (built in about 9 s) |
| Browser | Playwright, Chromium, `/editor` at 1366x768, 25 s wait | **0 page errors, 0 console errors, 0 failed requests** |

Note: `npm run build` runs `tsc -b` first, so it fails today because of the type errors. `vite build` alone succeeds.

### Windows path-casing gotcha (vitest)

Running vitest from a shell whose working directory is spelled `c:\velxio\frontend` (lowercase drive) makes **every** file fail at collection with `Cannot read properties of undefined (reading 'config')` or `Vitest failed to find the runner`. Vitest loads two module instances because of the drive-letter casing. Always start vitest from `C:\velxio\frontend` (uppercase `C:`). The numbers above come from a run with the uppercase path.

## Vitest: pre-existing failures by file

| File | Failed tests | Cause |
|---|---|---|
| `src/__tests__/new-project-starter-sections.test.ts` | 6 | `buildStarterSections` was removed when the Ustaad lesson picker replaced `NewProjectDialog.tsx` (fixed by task 1.5) |
| `src/__tests__/stm32-overlay-seams.test.ts` | 2 | Same as above (task 1.5) |
| `src/__tests__/new-project-request.test.ts` | 2 | Expects Velxio's starter dialog to open; the Ustaad picker replaces it (expected to pass after 1.5) |
| `src/__tests__/example-lands-late.test.ts` | 5 | Expects Velxio starter cards (`reading 'click'` of undefined); same cause (expected to pass after 1.5) |
| `src/__tests__/i2c-complex-scenarios.test.ts` | 3 | Sketch sources missing under `C:\velxio\test\test_custom_chips\sketches\` (environment) |
| `src/__tests__/i2c-real-firmware.test.ts` | 1 | Same missing sketch folder (environment) |
| `src/__tests__/load-ngspice-for-node.test.ts` | 3 | Windows path bug in the test: `C:\C:\velxio\...ngspice-lib.js` (environment) |
| `src/__tests__/esp32c3-blink.test.ts` | file (hook) | `beforeAll` hook timed out at 30 s (slow machine / parallel load) |
| `src/__tests__/circuit-simulation-service.test.ts` | 2 | Timing assertions (63 ms > 60, 43 ms > 12) under parallel load; likely flaky |
| `src/__tests__/code-pieces.test.ts` | 1 | Performance bound (`expected 31 to be less than 20`); likely flaky |

## Lint: files with errors

| File | Errors |
|---|---|
| `src/__tests__/board-seat-store.test.ts` | 5 |
| `src/__tests__/buzzer-metronome.test.ts` | 1 |
| `src/components/ComponentInfoPanel.tsx` | 2 |
| `src/components/editor/EditorToolbar.tsx` | 9 |
| `src/components/editor/FileExplorer.tsx` | 1 |
| `src/components/layout/ShareModal.tsx` | 1 |
| `src/components/simulator/FlashModal.tsx` | 1 |
| `src/components/simulator/PartInspectorDialog.tsx` | 1 |
| `src/components/simulator/SimulatorCanvas.tsx` | 16 |
| `src/components/ustaad/UstaadPanel.tsx` | 1 |
| `src/components/velxio-components/Stm32Board.tsx` | 1 |
| `src/hooks/useButtonKeyBindings.ts` | 1 |
| `src/simulation/buses/registry.ts` | 3 |

The main rule groups are `react-hooks` (refs read during render: 29; rules-of-hooks: 5; value modified: 3) and `@typescript-eslint/no-unused-expressions` (4).

## Type check: errors by file

Ustaad-related entries: `new-project-starter-sections.test.ts` and `stm32-overlay-seams.test.ts` (missing `buildStarterSections`), and `src/pages/EditorPage.tsx` (7 unused declarations: `GitHubStarBanner`, `NewsAnnouncer`, `CompilationLog`, `activeBoardId`, `showStarBanner`, `handleDismissStarBanner`, `handleStarClick`) from removing the star banner and news announcer. The rest are upstream Velxio errors.

| File | Errors |
|---|---|
| `src/__tests__/attiny85-simulation.test.ts` | 2 |
| `src/__tests__/AVRSimulator.test.ts` | 1 |
| `src/__tests__/bjt-common-emitter-behaviour.test.ts` | 4 |
| `src/__tests__/board-buses/board-buses-repro-chips-other.test.ts` | 1 |
| `src/__tests__/board-buses/perf/bus-perf-oss.test.ts` | 2 |
| `src/__tests__/board-buses/spi-three-wire-answer.test.ts` | 1 |
| `src/__tests__/board-kinds-coverage.test.ts` | 2 |
| `src/__tests__/buzzer-metronome.test.ts` | 1 |
| `src/__tests__/chip-framebuffer-transport.test.ts` | 1 |
| `src/__tests__/dual-pico-serial-passthrough.test.ts` | 1 |
| `src/__tests__/epaper-part-integration.test.ts` | 1 |
| `src/__tests__/esp32c3-blink.test.ts` | 1 |
| `src/__tests__/esp32c3-simulation.test.ts` | 1 |
| `src/__tests__/esp32-dht22-flow.test.ts` | 2 |
| `src/__tests__/esp32-integration.test.ts` | 1 |
| `src/__tests__/esp32-micropython-image-seam.test.ts` | 1 |
| `src/__tests__/esp32-servo-pot.test.ts` | 1 |
| `src/__tests__/esp32-wifi-webserver-integration.test.ts` | 2 |
| `src/__tests__/example-pages.test.ts` | 1 |
| `src/__tests__/examples-all-buckets-smoke.test.ts` | 1 |
| `src/__tests__/examples-gallery-smoke.test.ts` | 1 |
| `src/__tests__/examples-part-pin-names.test.ts` | 2 |
| `src/__tests__/firmware-loader.test.ts` | 1 |
| `src/__tests__/helpers/avrTestHarness.ts` | 1 |
| `src/__tests__/helpers/testSolver.ts` | 1 |
| `src/__tests__/install-libraries.test.ts` | 1 |
| `src/__tests__/instant-engine-wait.test.ts` | 1 |
| `src/__tests__/interactive-parts.test.ts` | 18 |
| `src/__tests__/interconnect-uart-off-route.test.ts` | 1 |
| `src/__tests__/logic-gate-parts.test.ts` | 34 |
| `src/__tests__/mega-emulation.test.ts` | 1 |
| `src/__tests__/motor-parts.test.ts` | 12 |
| `src/__tests__/multi-board-integration.test.ts` | 1 |
| `src/__tests__/neopixel-ring-matrix-colours.test.ts` | 1 |
| `src/__tests__/new-project-starter-sections.test.ts` | 13 |
| `src/__tests__/overlay-seams.test.ts` | 2 |
| `src/__tests__/part-pin-ownership.test.ts` | 2 |
| `src/__tests__/phase-2-device-models.test.ts` | 1 |
| `src/__tests__/pi-line-sensor-channel.test.ts` | 3 |
| `src/__tests__/pi-linux-mode-restart.test.ts` | 2 |
| `src/__tests__/pin-trace-precedence.test.ts` | 1 |
| `src/__tests__/pin-trace-two-sockets.test.ts` | 1 |
| `src/__tests__/protocol-parts.test.ts` | 1 |
| `src/__tests__/rp2040-pio-servo.test.ts` | 5 |
| `src/__tests__/rp2040-realtime.test.ts` | 1 |
| `src/__tests__/sensor-parts.test.ts` | 33 |
| `src/__tests__/seo-html.test.ts` | 2 |
| `src/__tests__/simulation-parts.test.ts` | 47 |
| `src/__tests__/spice-rectifier-integration.test.ts` | 8 |
| `src/__tests__/spice-rectifier-live-repro.test.ts` | 4 |
| `src/__tests__/spice-signal-generator-tran.test.ts` | 1 |
| `src/__tests__/stm32-engine-seam.test.ts` | 2 |
| `src/__tests__/stm32-overlay-seams.test.ts` | 9 |
| `src/__tests__/virtual-i2c-devices.test.ts` | 4 |
| `src/__tests__/voltmeter-waveform.test.ts` | 2 |
| `src/__tests__/wire-route-endpoint-parts.test.ts` | 1 |
| `src/components/DynamicComponent.tsx` | 1 |
| `src/components/editor/EditorToolbar.tsx` | 5 |
| `src/components/editor/FileExplorer.tsx` | 2 |
| `src/components/raspberry-pi/VirtualFileSystem.tsx` | 3 |
| `src/components/simulator/BoardPickerModal.tsx` | 3 |
| `src/components/simulator/FlashModal.tsx` | 2 |
| `src/components/simulator/Oscilloscope.tsx` | 1 |
| `src/components/simulator/SerialMonitor.tsx` | 1 |
| `src/components/simulator/SimulatorCanvas.tsx` | 7 |
| `src/components/velxio-components/ArduinoMega.tsx` | 1 |
| `src/components/velxio-components/ArduinoNano.tsx` | 1 |
| `src/components/velxio-components/ArduinoUno.tsx` | 1 |
| `src/components/velxio-components/Attiny85.tsx` | 1 |
| `src/components/velxio-components/EPaper.tsx` | 1 |
| `src/components/velxio-components/EPaperElement.ts` | 1 |
| `src/components/velxio-components/Esp32.tsx` | 1 |
| `src/components/velxio-components/LED.tsx` | 1 |
| `src/components/velxio-components/PiPicoW.tsx` | 2 |
| `src/components/velxio-components/Potentiometer.tsx` | 1 |
| `src/components/velxio-components/Pushbutton.tsx` | 1 |
| `src/components/velxio-components/RaspberryPi4.tsx` | 1 |
| `src/components/velxio-components/RaspberryPi5.tsx` | 1 |
| `src/components/velxio-components/Resistor.tsx` | 1 |
| `src/data/examples.ts` | 1 |
| `src/data/examples-analog.ts` | 1 |
| `src/data/examples-retro-intel.ts` | 1 |
| `src/entry-server.tsx` | 2 |
| `src/i18n/useLocalizedNavigate.ts` | 1 |
| `src/main.tsx` | 2 |
| `src/pages/EditorPage.tsx` | 7 |
| `src/seoRoutes.ts` | 2 |
| `src/services/flashService.ts` | 1 |
| `src/simulation/buses/__tests__/spi-wiring-matrix.test.ts` | 4 |
| `src/simulation/customChips/busLogic.ts` | 1 |
| `src/simulation/digital/digitalGateEngine.ts` | 5 |
| `src/simulation/displays/Uc8179Decoder.ts` | 1 |
| `src/simulation/Esp32Bridge.ts` | 1 |
| `src/simulation/HD44780Decoder.ts` | 3 |
| `src/simulation/I2CBusManager.ts` | 2 |
| `src/simulation/Interconnect.ts` | 1 |
| `src/simulation/parts/ComplexParts.ts` | 1 |
| `src/simulation/parts/LogicGateParts.ts` | 4 |
| `src/simulation/parts/MotorDriverParts.ts` | 1 |
| `src/simulation/PinTrace.ts` | 2 |
| `src/simulation/RP2040Simulator.ts` | 6 |
| `src/simulation/spice/adapters/FakeSolverAdapter.ts` | 1 |
| `src/simulation/spice/adapters/NgSpiceNodeAdapter.ts` | 9 |
| `src/simulation/spice/CircuitSimulationService.ts` | 5 |
| `src/simulation/spice/componentToSpice.ts` | 1 |
| `src/simulation/spice/runNetlist.ts` | 2 |
| `src/simulation/verify/verifyFromStore.ts` | 2 |
| `src/store/useSimulatorStore.ts` | 12 |
| `src/utils/exampleToBuildNetlistInput.ts` | 1 |
| `src/utils/vlxFile.ts` | 1 |
| `vite.config.ts` | 1 |

## Browser baseline (`/editor`)

Script: `C:\velxio\e2e_out\baseline-editor.mjs`. Vite dev server on `http://localhost:5173`; backend health (`/api/ustaad/health`) answered OK.

- Title: "Online Editor for Arduino, ESP32 and Raspberry Pi Pico | Velxio".
- The Velxio editor rendered with "No board", and the Ustaad panel rendered its welcome text ("Namaste! I'm Ustaad").
- `pageerror`: 0. Console errors: 0. Failed requests: 0.
- The reported `createPortal is not a function` error did not reproduce on this load.

## Lesson data snapshot

- Fixture: `frontend/src/__tests__/ustaad/fixtures/lessons-v1.json`. It was generated by importing `LESSONS` from `src/components/editor/NewProjectDialog.tsx` inside vitest and writing each lesson's `id, num, level, board, title, tagline, steps, code, components, wires`. It was not hand-copied.
- It holds 50 lessons, `l1` to `l50`, sorted by `num`.
- Check: `src/__tests__/ustaad/lessons-fixture.test.ts` asserts 50 unique ids `l1`–`l50` and nums 1–50 (passes).


## `createPortal is not a function` root cause (task 1.14)
- Cause: commit `62e7f50` (Ustaad v1) wrote `import React, { ..., createPortal } from 'react'` in `UstaadPanel.tsx`. `createPortal` is exported by `react-dom`, so the binding was `undefined` and the first render that called it threw `TypeError: createPortal is not a function`. Commit `182596e` already imports it from `react-dom`.
- Reproduced in `src/__tests__/ustaad/createPortal-rootcause.test.tsx`: `React.createPortal` is `undefined`, `ReactDOM.createPortal` is a function, and rendering a component that calls the `react` one throws that exact message.
- Stale Vite module: possible but not the primary cause. Vite re-transforms a changed file on the next request, so a tab that was open before the fix, or a browser-cached `UstaadPanel.tsx` module from a dev server started on `62e7f50`, would keep throwing until a hard reload. The baseline run on the current tree (and `e2e-ustaad/lesson-session.mjs`) shows no such error.
- Guard: `eslint.config.js` now has `no-restricted-imports` (error) for `createPortal` from `react` in `src/ustaad/**` and `src/components/ustaad/**`.
- Related fixes in the same task: the tutor is rendered inside the main App tree (second React root `#ustaad-root` removed from `main.tsx`), and the active lesson and step live in `src/ustaad/services/lessonSession.ts` (outside React), so a panel that mounts after `ustaad:lesson-loaded` no longer falls back to the welcome screen.

## Phase 0 checkpoint (task 2)

All commands run in `C:\velxio\frontend` (uppercase `C:`).

| Check | Baseline (1.1) | Now | Verdict |
|---|---|---|---|
| `npx tsc -b` | 374 errors, 111 files | 347 errors, 109 files | Improved. `new-project-starter-sections.test.ts` and `stm32-overlay-seams.test.ts` are clean. `EditorPage.tsx` went from 7 errors to 2 (unused `CompilationLog`, `activeBoardId`). `main.tsx` has the same 2 missing `@pro/*` modules as before. No error in any `src/ustaad` file. |
| `npm run lint` | 43 errors, 1445 warnings | 42 errors, 1442 warnings | Improved. The `UstaadPanel.tsx` error is gone. Every remaining error is in a file from the baseline list. |
| `npx vitest run` | 21 failed tests, 10 failed files, 9820 passed | 9 failed tests, 10086 passed, 56 skipped | No new failures. The 4 starter-dialog files (`new-project-starter-sections`, `stm32-overlay-seams`, `new-project-request`, `example-lands-late`) now pass. |
| `npm run test:ustaad` | n/a | 14 files, 245 tests passed | Pass |
| `npx vite build` | succeeds | succeeds (6.5 s) | Pass |
| `npm run e2e:ustaad` | n/a | `smoke.spec.mjs` PASS | Pass |

Remaining vitest failures, all in the baseline list: `i2c-complex-scenarios` (3, missing sketches), `i2c-real-firmware` (1, same), `load-ngspice-for-node` (3, `C:\C:\` path bug), `circuit-simulation-service` (1, timing), `code-pieces` (1, performance bound). The baseline's `esp32c3-blink` hook timeout and one extra `circuit-simulation-service` timing failure did not recur (both were load-dependent).

Browser check (`e2e-ustaad/checkpoint-phase0.mjs`, Chromium 1366x768, backend 127.0.0.1:8001):

- Velxio example `/example/blink-led`: Run starts the simulation (Stop becomes enabled) and `/api/compile` ends in `done` with `success: true`.
- Lesson 1 (Uno) from the interim picker: Run compiles and starts.
- Lesson 44 (Mega) from the interim picker: Run compiles (job went through `preparing` polls, then `done`, `hex_content` returned) and starts.
- Page errors across all three runs: 0.
- Note: `/api/compile` is asynchronous. The submit response and the "running" polls carry no `success: true`, so the script checks that the last poll is `done` and successful.
- Screenshots: `frontend/e2e-ustaad/out-cp-example.png`, `out-cp-lesson1.png`, `out-cp-lesson44.png`.

Conclusion: nothing that passed in the baseline fails now. No regressions were found, so no fixes were needed.
