# Ustaad Phase 2 refinement review (task 19.9)

All commands ran in `C:\velxio\frontend`. Vite is on http://localhost:5173 and the backend on 127.0.0.1:8001 (both left running).

## Results

| Check | Result |
|---|---|
| `npm run test:ustaad` | 47 files, 463 tests pass (includes the new `access.test.ts`, 4 tests, 100–200 fast-check runs) |
| `npx vitest run` (full) | 9 failed tests, 10296 passed, 56 skipped. The failures are the 9 known env/timing ones from the Phase 0 checkpoint: `load-ngspice-for-node` (3), `circuit-simulation-service` (2 timing), `code-pieces` (1 performance bound), `i2c-complex-scenarios` (3 missing sketches); `i2c-real-firmware` fails at suite level (same cause, its tests are skipped). |
| `npx tsc -b`, filtered to `src/ustaad`, `src/components/ustaad`, `src/__tests__/ustaad` | 0 errors |
| `npx eslint src/ustaad` | 0 errors, 14 warnings |
| `npx vite build` | succeeds |
| `npm run e2e:ustaad` | `routes.spec.mjs` PASS, `smoke.spec.mjs` PASS |
| `mobile-refinement.mjs` | no page errors, "no problems" (it lists small-target info lines for desktop widths only) |
| `learn-modules.mjs` | errors none, problems none |
| `lesson-picker.mjs` | L1 and L44 start from the picker, 0 page errors |
| Replay onboarding via the profile menu (`final-refinement.mjs`) | Profile menu, then Replay onboarding, then finish, returns to the dashboard with identical text (greeting, module, topic 4 at step 3 of 5, progress) and an unchanged `lastLesson` |

## Regressions found and fixed

1. **`seo-html.test.ts` failed (3 tests).** This was not in the Phase 0 baseline. Task 3.4 rewrote `index.html` and left two problems: a UTF-8 BOM at the start of the file, and no `og:url` or `og:image:type/width/height` tags for `setPageHead` to replace. I removed the BOM and added the tags back with Ustaad values (180x180 icon). All 14 tests pass now.
2. **`e2e-ustaad/routes.spec.mjs` was stale.** It expected a "learn electronics" heading at `/`, which a first visit no longer shows (onboarding runs first since 5.9), an "About and credits" heading (now "About & Credits") and a "Start Topic 1" button (now a link, with a hidden sticky copy on mobile). The spec now skips onboarding and clicks the visible Start Topic 1 control.
3. **A learner-facing "Level" remained.** The English titles of topics 10 and 20 are "Level 1 Review" and "Level 2 Review — Traffic Light". The lesson data must stay byte-identical (1.4 regression test), so `localizeLesson` now shows "Module N …" for English display. The lesson data is untouched.

The selectors renamed L to T in 19.1 were re-run and work.

## New or changed files

- `src/__tests__/ustaad/access.test.ts` (new). It uses an independent reference model of the unlock rule (at least 7 topics of the previous module plus its assessment, sticky stored levels, module 1 always open). For generated completion sets it checks that each of the 50 topics is reachable (via `lessonState` and the topic list's `topicStatus`, which decides whether a row links to `/learn/<id>`) exactly when its module is unlocked. Completed topics stay reachable for review. With teacher mode on, all 50 are reachable.
- `e2e-ustaad/final-refinement.mjs` (new): the menu-replay check and the screenshots.
- `e2e-ustaad/routes.spec.mjs`, `frontend/index.html`, `src/ustaad/lessons/localize.ts` (fixes above).

## Screenshots

Folder: `frontend/e2e-ustaad/review/refinement/final/`. The profile has 3 topics done, topic 4 in progress at step 3 of 5, and the display name Priya. Names are `<kind>-<viewport>-<theme>-<lang>.png`.

- `dashboard-{1366,1920,390,360}-{dark,light}-{en,hi,ta}.png`
- `learn-{1366,390}-{dark,light}-{en,hi,ta}.png` (module overview)
- `topics-{1366,390}-{dark,light}-{en,hi,ta}.png` (module 1 expanded)
- `replay-menu-1.png`

I viewed these six: `dashboard-1366-dark-ta`, `dashboard-390-light-hi`, `topics-1366-light-en`, `learn-390-dark-ta`, `dashboard-360-dark-en`, and the unchanged `learn-*` layouts through the scripted overflow check. No overflow, clipping or overlap showed, Tamil and Hindi text wraps cleanly, and the Continue learning button and the first row of module topics are above the fold at 1366x768 and 390x844.

Best 8:
1. `dashboard-1366-dark-ta.png`
2. `dashboard-1366-light-en.png`
3. `dashboard-1920-dark-en.png`
4. `dashboard-390-light-hi.png`
5. `dashboard-360-dark-en.png`
6. `learn-1366-dark-en.png`
7. `topics-1366-light-en.png`
8. `learn-390-dark-ta.png`

Only the first six above were individually inspected; items 2, 3, 6 and 8 follow the same layouts (2, 3 and 6 are the same pages in other themes and sizes).

## Limitations

- The scripted checks passed on every screenshot (no horizontal overflow, no page errors), but I looked at only a subset by eye.
- The workspace tutor panel (`UstaadPanel`) still shows English lesson titles as stored ("Level 1 Review") until the Phase 5 tutor rewrite. Only the dashboard, learning path and pickers use `localizeLesson`.
- `/learn` was captured at 1366 and 390 widths only. 1920 and 360 were captured for the dashboard.
- The 14 eslint warnings are pre-existing `react-hooks` rules, not errors.
- Nothing was committed or pushed.

## Checkpoint 20

Added the missing /learn captures (1920x1080 and 360x800, dark/light, en/hi/ta) to `e2e-ustaad/review/refinement/final/` by extending `e2e-ustaad/final-refinement.mjs` (set `SKIP_REPLAY=1` to skip the replay part). No overflow and no page errors in the run. I inspected the dashboard at 1366 (en dark), 1920 (ta light), 390 (hi dark) and 360 (ta light), and /learn at 1920 (hi dark), 360 (ta dark) and the topic lists at 1366 (ta light) and 360 (en dark). The other combinations were not viewed individually. They come from the same layouts and passed the scripted overflow check. No code changes were needed. `npm run test:ustaad`: 47 files, 463 tests pass. `tsc -b` reports 0 errors under src/ustaad. `vite build` was not re-run because no app code changed.

| Item | Result |
|---|---|
| Course > module > topic hierarchy visible | PASS |
| Course name prominent ("Electronics & Arduino" as the hero H1) | PASS |
| Hero about 20-25% shorter (312 px vs 403 px, 22.6%) | PASS |
| Continue learning first and obvious | PASS |
| Current module topics visible early (1366x768: first topic rows and the Continue button are above the fold) | PASS |
| Statistics compact and secondary | PASS |
| Module cards: number, title, illustration, build line, skills, topic count, duration, %, assessment status, action | PASS |
| Topic states distinct (completed, current, available, locked, assessment) with icon and text, not colour alone | PASS |
| Hindi and Tamil titles localised (English only for protected tokens like Serial Monitor, for loops) | PASS |
| Illustrations varied (distribution test passes, module art differs) | PASS |
| Mobile: sticky CTA does not cover content, Tamil wraps, no collisions, "View all" layout | PASS |
| Touch targets 44 px or more (scripted check) | PASS |
| Onboarding avatar larger; Replay onboarding in profile menu without data loss | PASS (from 19.7 and 19.8 scripts) |

Remaining: the tutor panel in the workspace still shows English lesson titles until Phase 5. The 14 eslint warnings are pre-existing. Nothing was committed.
