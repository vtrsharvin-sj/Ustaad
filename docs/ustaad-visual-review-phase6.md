# Ustaad Phase 6 visual and functional review (task 14)

Result: **PASS**, with one known limitation (quiz content is English only, see "Open issues").

## Automated checks

| Check | Result |
|---|---|
| `npm run test:ustaad` (run 3 times) | 112 files, 1096 tests pass each time. No flaky unit test seen. |
| `tsc -b` filtered to `src/ustaad`, `src/components/ustaad`, `src/__tests__/ustaad`, `EditorPage.tsx` | clean |
| `eslint src/ustaad` | 0 errors, 42 pre-existing warnings |
| `npm run e2e:ustaad` | 32 of 32 specs pass |
| backend `pytest backend/tests/ustaad` | 49 pass |

## Defects found and fixed

1. **Partial XP toast.** The toast showed only the last award batch (for example "+35 XP") while the topic-complete screen showed 50. `ProgressNotifier` now dismisses the pending "+N XP" toast and posts none when an award completes a topic, so the topic screen is the single XP summary. Unit test added in `progressUi.test.tsx`. Browser check: no stray `+N XP` toast remains on the topic-complete screen in all six viewport/theme/language combinations.
2. **`ai-unavailable.spec.mjs` was stale.** It typed into an open-answer textarea on Topic 1, but Topic 1's quiz is now multiple choice. The spec now answers the multiple-choice question and asserts it is graded without AI.
3. **`celebrations.spec.mjs` failed in the full run** (its first page load of the workspace exceeded one 45 s wait on a cold dev server; it passed alone). The spec now waits 60 s and reloads once. I did not find a product bug behind this. The full run passed afterwards.

## Real-browser journeys (`e2e-ustaad/review-phase6.mjs journeys`, fresh contexts)

| Journey | Result |
|---|---|
| (a) Open topic gives 0 XP; "Got it" gives 5 XP once; refresh, language switch and navigation change nothing | PASS (`xp-correctness.spec.mjs`) |
| (b) Wrong quiz answer shows feedback and a retry hint, then retry; right answer gives +10 once; review shows "Already earned" | PASS (`quiz-flow.spec.mjs`) |
| (c) Topic completion screen: +50 XP (4 steps x 5, quiz 10, topic bonus 20) equals the document's gain; module progress and next topic shown | PASS (`celebrations.spec.mjs`, plus 6 combos in the shots run) |
| (d) Module path: Topics 1-6 seeded, Topic 7 finished for real (explain, a real `/api/compile`, quiz): +45 XP. Module 2 stays locked and the learning path says "Complete the Module 1 assessment (Topic 10)". Topic 10 then finished for real (wires added through the simulator store and validated, real compile, 5 of 5 on the assessment including the practical question) | PASS. The "Module 2 unlocked" dialog opens. 8 topics, 245 XP, matching the independent arithmetic. |
| (d2) 800 XP from quiz events with no topics: Module 2 stays locked, with "Complete 7 more Module 1 topics and the Module 1 assessment (Topic 10)", and no links into Module 2 | PASS |
| (e) Achievements: fresh profile shows 0 earned badges and 0 history rows. After two real topics the earned badges equal the rules applied to the document, and history rows come from real events | PASS |
| (e2) Seeded `ustaad-progress-v1` (8 topics, 80 points): migrated to 8 topics with levels `[1,2]`, every event flagged imported, Module 2 open, "Imported from an earlier version" labels shown, no invented dates | PASS |
| (f) Topics 1-49 seeded, Topic 50 finished for real (run step compiled, assessment 5 of 5): the final dialog links to the certificate and the link opens `/certificate` with the certificate | PASS |

AI-success flows were not needed: all graded paths are deterministic. Open-answer grading uses the keyword fallback because Sarvam has no credits.

## Screenshots

Folder: `frontend/e2e-ustaad/review/final/phase6/` (170 files). Combinations: 1366x768 dark/en, 1366x768 light/ta, 1366x768 dark/hi, 390x844 dark/ta, 390x844 light/hi, 390x844 light/en. For each: question, incorrect and correct states of mcq, truefalse, predict, fillCode and identify. Assessment screens for findMistake, practical and open (question and result), assessment fail and pass, topic complete, and the module-unlock dialog. All 12 checks per combination assert no horizontal overflow, and all pass.

Journey screenshots are in the same folder as `journey-*` and `achievements-*`. Earlier specs also produced certificate and achievements shots for en/ta/hi, both themes, in `review/final/` (`certificate-*.png`, `achievements-*.png`).

Inspected by me: module unlocked dialog (1366 dark en; 390 light hi), locked learning-path card, topic complete (390 dark ta), fillCode incorrect (1366 light ta), assessment fail (390 light en). Layout, contrast and wrapping were fine, with Tamil and Hindi text not clipped. The topic-complete screen no longer conflicts with any toast.

## Open issues (honest notes)

- **Quiz content is English only.** In Tamil and Hindi the quiz prompt, explanation and concept text stay in English (seen in `quiz-fillCode-incorrect-1366-light-ta.png`). The surrounding UI is localised. Translating the quiz bank (about 50 topics, 2 languages) is a content task outside this checkpoint and not in the task list.
- On mobile, the assessment result sits above a fixed bottom bar and needs a small scroll to read all of it. Nothing is clipped permanently.
- Two runs of the journeys script launched through `cmd /c` ended with "browser has been closed"; the same script run directly passed every time. I treated it as a wrapper artifact, not a product issue.
- Compile-dependent steps use the real backend, so the journeys take about 2 minutes.

Nothing was committed or pushed. Vite (5173) and the backend (8001) are still running.
