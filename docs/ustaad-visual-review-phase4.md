# Ustaad Phase 4 visual review: guided wiring (checkpoint 10)

Date: run against the local dev stack (Vite 127.0.0.1:5173, backend 127.0.0.1:8001), headless Chromium.
Scripts: `frontend/e2e-ustaad/review/{_gw,l2-guided,l2-alt,topics,shots}.mjs`.
Screenshots and JSON results: `frontend/e2e-ustaad/review/final/guided-wiring/` (about 110 PNGs).

## 1. Automated suites

| Check | Result |
|---|---|
| `npm run test:ustaad` | PASS, 82 files, 747 tests |
| `npx tsc -b`, filtered to src/ustaad, src/components/ustaad, src/__tests__/ustaad | PASS, no errors |
| `npx eslint src/ustaad` | PASS, 0 errors, 36 warnings (existing react-refresh and set-state-in-effect warnings) |
| `npm run e2e:ustaad` (all 22 specs) | PASS. `responsive-workspace` failed once after the CSS changes and passed on immediate re-run (cold dev-server timing) |
| Terminology scan ("light level") | Not failing. The phrase exists only in lesson data (`lessons/level4.ts`, topic text), not in `circuitExplain.ts` |

## 2. Topic 2 (/learn/l2), real mouse clicks on Velxio pin overlays

Wires were drawn by hovering a part and clicking its pin overlay, then the target pin overlay. Wires were selected by clicking the wire and deleted with the Delete key. Undo/redo/reset used the toolbar buttons and the keyboard.

| Scenario | Guided | Practice | Challenge |
|---|---|---|---|
| Starts with no learner wires | PASS | PASS | PASS |
| Wrong pin (13 to r1:1) draws a wire, explained in callout | PASS | PASS | PASS (no detail before Check my circuit, by design) |
| Three wires on the wrong pins do NOT complete the step | PASS | PASS | PASS |
| Delete a wire (click, Delete key) | PASS | PASS | PASS |
| Reversed LED shows "reversed" callout | PASS | PASS | PASS after Check my circuit (callout shows once checked, per `guidanceFor`) |
| 5V to GND short shows callout, step not complete | PASS | PASS | PASS |
| Undo / redo (toolbar and Ctrl+Z / Ctrl+Y) | PASS | PASS | PASS |
| Reset circuit (confirm dialog) clears learner wires | PASS | PASS | PASS |
| Correct circuit shows celebration with +5 XP | PASS | PASS | PASS |
| Run: LED lit, "LED is lit" agrees with LED brightness (0.72) | PASS | PASS | PASS |

The one "FAIL" printed by the Challenge run was a wrong expectation in my script. I had pressed Check my circuit earlier in the same run, and Challenge then shows mistake detail by design.

### Electrically valid alternatives (Guided, real clicks)

| Scenario | Result |
|---|---|
| Resistor terminals swapped (5V to r1:2, r1:1 to LED A) | PASS, all three rows Connected |
| Different GND pin (GND.2, GND.3) | PASS |
| Wires drawn in a different order | PASS |
| Breadboard path (mini breadboard added; 5V to 4t.a, 4t.c to r1:1, r1:2 to LED A, LED C to 9t.a, 9t.c to GND) | PASS, all rows Connected |
| No resistor (5V to LED to GND) | Not complete, as expected. The callout explains the missing resistor |

## 3. Other topics (Guided, real clicks where wiring is required, then Run)

| Topic | Board and parts | Framing | Validation | Run |
|---|---|---|---|---|
| l4 Blink (code) | Uno, r1, led1 | PASS, all parts inside the canvas | PASS, 3 of 3 wires drawn by real clicks | PASS, compiles and runs |
| l21 Buzzer | Uno, buz1 | PASS | PASS, 2 of 2 by real clicks | PASS |
| l28 RGB | Uno, rr/rg/rb, rgb1, 7 pre-wired | PASS | Trace-only step (circuit supplied) | PASS |
| l36 Nano fan controller | Nano, NTC, r1, led1 | PASS | Trace-only | PASS |
| l37 Nano ultrasonic | Nano, hc-sr04 | PASS | Trace-only | PASS |
| l44 Mega | Mega, 6 LEDs and resistors | PASS | Trace-only | PASS |
| l46 ESP32 | esp32, r1, led1 | PASS | Trace-only | **BLOCKED**. Compile succeeds, but the simulator needs `qemu-system-xtensa`, which is not installed ("qemu-system-xtensa not found in PATH"), so the board does not run |
| l24, l32, l34 (extra) | Uno or Nano with pot, NTC, LDR | PASS | Trace-only | PASS |
| l29 servo (extra) | Uno, sv1 | PASS | Trace-only | Not run. The first load of this topic on a cold dev server shows "Loading topic…" for more than 3.5 s, and my script read the empty canvas too early. A second probe showed the circuit after loading |

"Trace-only" means the lesson supplies the wiring and the learner traces it. There is no build step to validate.

## 4. Screenshot matrix

l2 step 1 with a wrong-pin wire on screen, at 1366x768, 1920x1080, 1280x720, 768x1024 and 390x844, dark and light, en/ta/hi (30 canvas shots plus tutor-tab shots on mobile). Automated checks per shot: horizontal page overflow, clipped or off-screen controls, and toast overlap with the checklist, mistake callouts and composer.

I viewed these myself: 1920 dark en, 1366 dark ta (before and after fix), 1366 light en, 768 dark en and ta (before and after fix), 390 dark ta.

## 5. Findings and fixes

| # | Finding | Status |
|---|---|---|
| 1 | Tamil, 1366x768: top-bar and toolbar clipped. "Reset circuit" cut off on the right, "Back to Dashboard" truncated, "You are learning" line squeezed to "நீங்…" | FIXED. The Beginner toolbar now wraps (`BeginnerToolbar.css`). In Tamil and Hindi the Back label and the "You are learning" line drop at narrow header widths (`Workspace.css`) |
| 2 | 768x1024, all languages: header action group overflowed to the left, so Run and Beginner were cut off and unreachable | FIXED. `.u-ws__actions` wraps and is right-aligned |
| 3 | 768x1024: toolbar buttons clipped inside the 448 px canvas column | FIXED. Buttons get `max-width: 100%`, row uses `overflow-x: clip` |
| 4 | 768x1024 Tamil/Hindi: the third wiring-mode label ("சுயமுயற்சி") cut off in the 320 px tutor column | FIXED in `DifficultySelect.css` |
| 5 | Deleting a wire by pressing Delete after clicking where a wire crosses a part can select the part as well. Velxio's keydown handler then deletes the wire and the part. In my run this removed the LED, and Reset circuit does not bring a deleted part back | NOT FIXED. This is Velxio's own behaviour. It is a learner risk, because a deleted part breaks the topic until it is reloaded. Suggest a follow-up: restore missing lesson parts on Reset circuit |
| 6 | "Voice unavailable" toast on every topic load (no Sarvam voice credit). It covers the first lines of the tutor step text and, on 390 px, the toolbar buttons until dismissed or timed out. It never overlapped the wiring checklist, mistake callouts or composer (checked at all 30 combinations) | Left as instructed (task 11.15) |
| 7 | At 1920x1080 the l2 starter layout puts the resistor over the board edge and the LED about 240 px away at 200% zoom. Framing keeps all parts inside the view, but the scene is loose | Not changed. It is a lesson layout choice |
| 8 | A `404` resource console error appears on every topic load (a `503` comes from the AI/voice route). I did not trace the 404 | Open, no page errors (`pageerror`) were raised |
| 9 | Cold dev server: the first load of some topics (l29, once l37) takes over 45 s before the workspace appears | Dev-server transform cost. Not a product bug, but my review script needed a reload retry |

## 6. Limitations

- Headless Chromium only. No real touch device. Mobile used `hasTouch` emulation, and wiring was drawn by mouse on desktop only. Keyboard and touch pin buttons of the guide overlay were covered by the existing `wiring-guide.spec.mjs`, not re-driven here.
- The mobile and 768 shots add a wrong-pin wire through the store (the click flow is verified at 1366 only).
- ESP32 Run is blocked by the missing QEMU binary.
- Sensor topics were only checked for initialisation, framing, compile and run state. I did not change sensor values or confirm behaviour such as the NTC reading or servo movement.
- Nothing was committed or pushed.
