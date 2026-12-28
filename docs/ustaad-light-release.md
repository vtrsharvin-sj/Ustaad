# Ustaad light edition

## Run the Desktop project

Use the single working folder `C:\Users\vtrsh\Desktop\Ustaad Sarvam AI Hackathon\velxio`. Keep the backend and frontend in separate terminals. If the servers are already running, open [Ustaad](http://localhost:5173/) directly. On a fresh setup install the project dependencies in the backend virtual environment from requirements.txt and requirements-dev.txt, then use npm ci in frontend. Use the existing Arduino CLI installation, board cores and libraries.

```powershell
# Terminal 1 from the velxio directory
Set-Location backend
.\.venv\Scripts\python.exe run_velxio.py
```

```powershell
# Terminal 2 from the velxio directory
Set-Location frontend
npm run dev -- --port 5173 --strictPort
```

Use a separate browser profile for judging. On first visit the learner gets Light. An explicit saved preference takes priority. Use the theme control if a returning profile is dark. Keep the same browser profile, hostname and port for local progress. Do not clear site data to restart a demo.

## What changed

| Area | Earlier behavior | Change and reason | Main source files under frontend |
| --- | --- | --- | --- |
| Appearance | The simulator's default could set a dark first impression | Set an early route-aware Light default, warm ivory base, navy text, mint feedback, periwinkle selection, orange actions with a pressed state and crisp outlines. Preserve saved preferences and standalone editor defaults. | index.html, src/lib/theme.ts, src/ustaad/design/{index.css,tokens.css,lab.css} |
| Setup | The introduction focused on choosing a language | Introduce the first circuit in the learner's language, retain all three choices and Skip. Highlight the selected option. | pages/Onboarding.tsx, i18n/{en,hi,ta}.json |
| Dashboard | A static supporting illustration and a generic course title | Show the actual topic goal, next action, board, duration and step count beside a hand-drawn electronics workbench. The lead connects, the signal travels and a little robot walks onto the board. The LED switch responds to tap, Space and Enter. The preview is local state, isolated from progress and the simulator. | components/Dashboard/{Hero.tsx,HeroScene.tsx,Workbench.css} |
| Current module | Dense rows and clipped labels | Show wrapped topic names, stronger current-topic styling and ten progress segments. The real progress store still drives completion. | design/lab.css |
| Learning path | Shared CSS with the completion card could shrink the expanded topic list | Give completion its own selectors. Use two equal columns on wide screens in reading order, one on narrow screens. Put the build label above the project description. | components/Celebration/{ModuleComplete.tsx,celebration.css}, design/lab.css |
| Learning workspace | Repeated activity information and a tall mobile toolbar | Trim repeated guidance. Compact the phone toolbar into labeled icon buttons with accessible names and 44 px targets. Preserve the chosen tab between instructions and open the tutor automatically for a quiz. | components/Workspace/{WorkspaceTopBar.tsx,WorkspaceLayout.tsx,BeginnerToolbar.tsx,BeginnerToolbar.css} |
| Tutor and quizzes | Narration and hints occupied the space before answer entry | Move the answer directly after the prompt, wrap fill-in code, increase input height, make navigation labels wrap and improve the reading area. Keep voice speed, hints, translation and fallback actions. | components/Tutor/{TutorPanel.tsx,StepCard.tsx}, design/lab.css |
| Canvas and editor | Editor colors could disagree with the app. Guided paths animated indefinitely. | Match Monaco to Light tokens. Limit pin pulses and path motion, respect reduced motion and animate a verified checklist item. Avoid preloading the optional analogue solver in short guided lessons to prevent an aborted worker during navigation. | editor/ustaadMonaco.ts, components/WiringGuide/WiringGuide.css, src/components/editor/EditorToolbar.tsx |
| Completion | Renders could extend a spark's timeout. Module art shared layout rules with the path. | Use a stable callback and one keyed burst per event. Give the milestone art a short entrance. | components/Celebration/CircuitCompleteView.tsx, design/lab.css |
| Projects, Settings, Playground and Achievements | Existing Desktop features had more coverage than the old copy | Retain the existing project repository, templates, import/export, recovery, thumbnails, settings and assessment logic. Apply the shared theme, dot-grid thumbnail backgrounds, larger fallback board icons, taller settings links, highlighted section icons and distinct reward colors. | Shared design files above |
| Verification | Some checks relied on fixed waits, stale language modules or Windows paths | Resolve the active translation instance after navigation and wait for the actual lesson sketch and language. Exercise light onboarding and the LED in three browsers. Correct Windows file URL handling for the Node solver. Supply four missing I²C sketches, add pytest-asyncio and test pulse duration with a controlled clock. Use high-resolution Windows timing for the code parser benchmark. | e2e-ustaad/{light-lab.spec.mjs,topic-matrix.mjs,code-console.spec.mjs}, src/simulation/spice/adapters/node/loadNgSpiceForNode.ts, src/__tests__/{code-pieces,circuit-simulation-service}.test.ts, ../test/test_custom_chips/sketches, ../backend/requirements-dev.txt |

Component paths in the table are relative to src/ustaad unless a longer path is given.

## Preservation

Both working copies were based on 25d646d. Separate source snapshots were saved outside the working tree before editing. The Desktop copy already held the combined project work. Its modular project service and page tests cover the older combined test. The older diagnostic script was left behind. The other repository, browser data, course mapping, starter sketches, assessment bank, scoring and unlock logic were left in place. Test firmware under test/test_custom_chips is separate from the curriculum. No commit, push, deployment or submission was made.

## Verification record

| Check | Outcome |
| --- | --- |
| Frontend Vitest | 11,177 passed, 46 skipped, zero failures. This includes all 1,321 Ustaad tests. |
| Backend pytest | 267 passed, including 49 Ustaad tests. |
| Browser specs | 47 passed across batches and targeted reruns. The original failures are described below. |
| Learner journeys | Ten scenarios in each of Chromium, Firefox and WebKit. All 30 executions passed without page errors. |
| Topic matrix | 931 passed, 19 inapplicable, zero failed or untested. Topic 48 deliberately teaches compiler diagnostics. |
| Interface | 254 controls audited with zero dead. 39 state checks passed. All 180 responsive cases passed across six viewport sizes and two themes. |
| Accessibility | Axe reported no serious or critical findings on 11 screens in each theme. Keyboard, zoom and reduced-motion checks passed. This is a scoped audit, not certification. |
| Translations | 713 referenced keys checked with none missing. Authored multilingual content and outage handling verified. Live Sarvam credit remains unverified. |
| Production bundle | Vite build and bundle checks passed. The initial route excludes Monaco, AVR, RP2040 and ngspice. No teacher unlock path or matching secret pattern appeared in the 129 JavaScript files. |
| Static checks | Ustaad ESLint had zero errors and 49 warnings. Across the frontend, ESLint reported 42 errors and 1,487 warnings. TypeScript reported the same 345 errors as the baseline after normalizing line numbers, with none in Ustaad. The standard npm build remains blocked at its type check. |

### What failed and how it was checked again

The browser runner uses fresh profiles. When the phone toolbar was compacted, switching tabs during instruction steps could hide the acknowledgement button. Only quiz entry now moves focus to the tutor tab. The celebration timer is stable across renders. The editor test checks the new ivory color. A development reload briefly served an empty wiring stylesheet. After refreshing the stylesheet, pin alignment passed through zoom, pan, rotation, resize and dragging within 0.03 px in the measured cases. The phone Fit check now accounts for the physical area limit of a wide circuit in a taller portrait canvas. It still requires edge margins and a near-full fit when the original area threshold is geometrically impossible.

The quiz journey now waits for the persisted +10 XP value before checking that exactly one event exists after reload. During lesson verification the runner now waits for the requested board, parts and sketch to load, and resolves the active translation instance after navigation. Topic 29 passed both independently and immediately after Topic 28. The Windows integration tests use four actual Arduino Wire sketches, the original timing bounds and controlled pulses. The 18 lesson files that already had local changes all match the pre-edit snapshot byte for byte.

The demo is ready locally. Public release is still pending the repository-wide static checks and live provider validation. Skipped tests are excluded from pass counts.

## Learn a New Skill in 90 seconds

| Time | Demonstration |
| --- | --- |
| 0–12 s | Start in Tamil. Say “I’m going to learn to wire an LED, in my own language.” Show Module 1 and the LED preview switch. |
| 12–25 s | Open Topic 2, Wire LED to 5V. Read the goal and acknowledge the first explanation. Show the actual board, resistor and LED. |
| 25–42 s | In the simulator only, choose the wrong supply pin for the resistor. Check the circuit. Point to the diagnostic naming the expected pin. |
| 42–57 s | If live service is verified, ask “இந்த இணைப்பில் என்ன தவறு?” and show the response. Otherwise use the authored Tamil hint and the guided pin markers. Explain that the circuit check works locally. |
| 57–73 s | Undo the wrong lead. Connect 5V to the resistor, the other end to LED A, and LED C to GND. Verify and run. Show the simulated LED and the actual status. |
| 73–90 s | Answer the topic quiz. Show the earned XP, then reload and show the saved step or completion. |

Rehearse the compile to warm the local toolchain. If compilation is slow, show the verified connection checklist while it runs. Keep the distinction between the illustrated switch and a compiled circuit clear.

## Sarvam during a demo

The backend takes SARVAM_API_KEY from its environment. Its health endpoint reports configuration and cannot establish remaining credit. Earlier project evidence recorded exhausted credit. Live chat, Bulbul speech, Saaras recognition and Mayura translation need a successful provider response before being presented as live. This review tested the fallback paths and authored content. No credits were purchased. Browser speech depends on the installed voices. Authored text and circuit validation can be shown independently.
