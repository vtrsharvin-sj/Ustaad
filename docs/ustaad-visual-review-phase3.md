# Ustaad Phase 3 visual review (checkpoint 8)

Screenshots: `frontend/e2e-ustaad/review/phase3/final/` (about 100 files, produced by `node e2e-ustaad/review-phase3.mjs`; two Run captures `run-l4-en.png` and `run-l44-en.png` come from an ad-hoc script).

Matrix covered: topics l1, l2, l4, l21, l44, l41 (theory), l10 (assessment); Beginner and Advanced; 1920x1080, 1366x768, 1280x720, 768x1024, 390x844 (plus 360x800 for the header); dark and light; English, Tamil and Hindi at the header-critical viewports. The automated header check (overlap, clipping, page overflow, bar overflow) reports no problems across the matrix.

## Eight screenshots to look at first
1. Theory, desktop: `l41-beginner-1366x768-dark-en.png`
2. Practical: `l2-beginner-1366x768-dark-en.png`
3. Programming (code and simulation split, running, compile output): `run-l44-en.png`
4. Assessment: `l10-beginner-1366x768-dark-en.png`
5. Advanced mode with the full Velxio toolbar (menu, Libraries, Serial, Scope, Add, board selector): `l4-advanced-1366x768-dark-en.png`
6. Mobile tabs: `l4-beginner-390x844-dark-en.png`
7. Tamil: `l41-beginner-1366x768-dark-ta.png` (also `l2-beginner-1920x1080-dark-ta.png`)
8. Light theme: `l10-beginner-1366x768-light-en.png`

## Findings and fixes
| Issue | Status |
|---|---|
| 1. Header clipping, "Module 2 of 5 · Topic 4" overlapping Saved, progress line through breadcrumb | Already resolved by the earlier Phase 3 work. The breadcrumb has priority, the title truncates with the full text in a tooltip, and the controls wrap onto a second row instead of overlapping. Verified at 1280/1366/1920 in en/hi/ta. The old `topbar.spec` assumed a fixed 56px row; I changed it to accept one or two rows (56–110px). |
| 2. Duplicate "OUTPUT" header in the console dock | Fixed. The dock tab "Output" stays; Velxio's inner title is hidden inside the dock (`data-console-title` on `CompilationConsole.tsx`, rule in `ConsoleDock.css`). `/editor` is unaffected. |
| 3. `EditorPage.tsx` unused `CompilationLog` / `activeBoardId` | Already gone; `tsc` is clean for that file. |
| 4. `LessonWorkspace.tsx` `react-hooks/refs` | Already fixed (step param kept in a ref updated in an effect). ESLint: 0 errors. |
| 5. Tutor shows English topic title | Fixed. The tutor language used a separate `ustaad-lang` key that ignored the app language. It now starts from the app preference, follows app language changes, and its own EN/हि/த buttons update the app language too. The header title uses `localizeLesson`. |
| Test regression: `board-selection-look.test.ts` | Caused by the beginner-mode `!beginner &&` added to `showEdit` in `SimulatorCanvas`. I updated the source-pattern regex in the test; behaviour is unchanged. |

Functional checks done: Run on l4 (Uno) and l44 (Mega): compile succeeded, `running: true`, zero page errors. Advanced shows the Velxio menu, Libraries, Serial, Scope, Add and board selector. Mode switch keeping code, wires and running state, reload resuming topic and step, Back to Dashboard, Help, Settings, Reset topic, and `/editor` as plain Velxio are covered by the Playwright specs (`mode-switch`, `lesson-workspace`, `panels`, `routes`, `smoke`), which pass. Import/export sits in Velxio's File menu in Advanced mode.

Layout by topic type (measured in `responsive-workspace`): theory and assessment have the wide tutor (520px) and no editor; practical has the canvas at 985px with a 380px tutor; programming has the editor and canvas side by side.

## Test results
- `npm run test:ustaad`: 59 files, 571 tests pass.
- Full `npx vitest run`: 7 failures in 6 files, all in the allowed set (ngspice x3, circuit-simulation-service x2, code-pieces x1, i2c-complex-scenarios x3 in that file's counts, i2c-real-firmware). `board-selection-look` failed once and is fixed (8/8 now pass).
- `tsc -b` filtered to `src/ustaad`, `src/components/ustaad`, `src/__tests__/ustaad`, `src/pages/EditorPage.tsx`: no errors (the remaining errors are in unrelated Velxio tests).
- `eslint src/ustaad`: 0 errors, 28 warnings (mostly `set-state-in-effect`).
- `vite build`: succeeds.
- `npm run e2e:ustaad`: all specs pass.

## Limitations
- Sarvam TTS currently returns HTTP 402 (the account has no credit), so `/api/ustaad/tts` gives 503 and Chromium logs one failed resource per lesson load. Narration cannot be heard until credit is added. Chat, translation and other routes were not exercised for quality here.
- Tutor panel strings ("Listen", "Next step", "Explain simpler", the quick chips) and step bodies are still English in Tamil/Hindi. The tutor redesign and runtime step translation are Phase 5. The title now follows the app language.
- English lesson data still says "Level 1 Review" / "Level 1 complete" in some titles and body text. The lesson-regression test pins that text byte for byte, so I did not change it. Hindi and Tamil titles use the localised terms.
- The "+5 XP" toast appears bottom centre and can cover the tutor composer for a few seconds.
- Guided wiring and circuit validation are Phase 4. Quizzes and assessments are Phase 6; the l10 assessment currently opens as an explain step.
- Not tested: real microphone, real fullscreen on a physical device, browsers other than Chromium.
- Nothing was committed or pushed. The Vite dev server (5173) and the backend (8001) are left running.
