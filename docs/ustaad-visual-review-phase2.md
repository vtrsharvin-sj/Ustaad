# Ustaad Phase 2 visual review (checkpoint 6)

Scope: onboarding, dashboard, `/learn` (Learning Path) and `/about`, plus the shell around them. Reviewed in headless Chromium against the Vite dev server (http://localhost:5173) with the backend on 127.0.0.1:8001.

## Screenshots

All files are in `frontend/e2e-ustaad/review/phase2/final/` (108 captures from the matrix plus focus and editor shots). Naming: `<page>-<new|active>-<viewport>-<theme>-<lang>.png`. Files ending `-full.png` are full-page captures at 390 px. In full-page captures the fixed mobile CTA appears mid-page, which is a capture artifact.

- Dashboard, empty progress (`new`) and populated progress (`active`): 1920x1080, 1366x768, 1280x720, 768x1024, 390x844, 360x800, dark and light, English. Tamil and Hindi at 1366x768 and 390x844, dark and light.
- `/learn` and `/about`: 1920x1080, 1366x768, 768x1024, 390x844, 360x800 in English, plus Tamil and Hindi at 1366x768 and 390x844, dark and light.
- Keyboard focus: `focus-skip-*.png`, `focus-tab-*.png`.
- Lesson 1 starting in `/editor`: `editor-lesson1-*.png`.
- Onboarding step screenshots (Tamil and English, 1366 and 390, both themes) are in the parent folder `review/phase2/onboarding-*.png`.

Populated progress was seeded through the real `progressStore.recordEvents` (lessons 1 and 2 complete, lesson 3 at step 3), not by editing storage by hand.

### Best screenshots to open first

1. `dashboard-active-1366x768-dark-en.png`: desktop dark, populated.
2. `dashboard-new-1366x768-light-en.png`: desktop light, first-run.
3. `dashboard-active-390x844-dark-en.png`: mobile dark with the sticky CTA.
4. `dashboard-new-390x844-light-en-full.png`: mobile light, whole page.
5. `dashboard-active-390x844-dark-ta.png`: Tamil mobile.
6. `learn-active-1366x768-dark-hi.png`: Hindi learning path with the locked-level cards.
7. `../onboarding-ta-1366-dark-1-language.png`: onboarding.
8. `about-active-360x800-light-en.png`: About at the narrowest viewport.

## Fixes made in this checkpoint

1. `i18n/ta.json` `dashboard.recent.*` held literal `?????`. Rewrote the four strings in Tamil (UTF-8, no BOM). A scan of en/hi/ta found no other `??` or mojibake. `i18n-parity.test.ts` now fails if any hi/ta value contains `??`, `Ã`, `â€` or U+FFFD.
2. Dashboard section order confirmed: hero, stats, compact roadmap, recent projects.
3. The all-done link only renders for routes that exist (`isShellPath`). It points to `/learn`. `/certificate` does not exist yet, so no dead link.
4. Interim picker stat label "Points" is now "XP".
5. Mobile: the roadmap's "Recommended next" tag (z-index 2) painted over the fixed Continue/Start button. The hero now has its own stacking level on mobile, and the tag is `nowrap` so the long Tamil label no longer wraps over the card's status chip.
6. Lint errors (not requested but they blocked a clean run): `About.tsx` created a component during render (moved `ExtLink` to module level); `Drawer.tsx` and `Dialog.tsx` wrote a ref during render (moved into an effect).
7. Type errors: removed an unused import in `invariance.property.test.ts`; `TeacherBadge.tsx` used the global `JSX` namespace (now `React.ReactElement`).

## Checks

- First run: `/` redirects to `/onboarding`. Finishing in Tamil and in English, at 1366 and 390, in both themes, lands on `/editor` with lesson 1 (`onboarding.mjs`: no problems; language, narration and wiring-difficulty defaults match the chosen answers; html `lang` follows the language; arrow-key selection and reduced motion work).
- Overflow: `scrollWidth <= clientWidth` on every captured page and viewport. No clipped buttons, badges or headings detected, including Tamil and Hindi.
- Controls: `controls-phase2.mjs` clicked every visible link and button on `/` (1366 and 390), `/learn` (1366 and 390), `/about` and `/onboarding`. Each one navigated, opened a menu, changed the theme or language, expanded or collapsed a level, scrolled the lesson row, or opened an external page. Items that showed no change are links to the page you are already on, the "1 First Circuit" in-page jump chip on the current level, and the "Skip to content" link (visible only on focus, 137x40 at top-left).
- Keyboard: Skip link is the first tab stop; the focus ring is visible in dark and light.
- Console: zero page errors and zero console errors across all scripts. `/editor` loads and lesson 1 starts from the dashboard, `/learn` and `/learn/l1`.
- `npm run test:ustaad`: 41 files, 422 tests pass.
- `npx tsc -b`: no errors in `src/ustaad` or `src/__tests__/ustaad`.
- `npx eslint src/ustaad`: 0 errors, 12 warnings (react-refresh "only export components" and set-state-in-effect in small hooks). Not changed because they are behaviour-neutral.
- `npx vite build`: succeeds. It warns about the large `index` and `EditorPage` chunks, which existed before Phase 2.

## Remaining limitations

- Lesson titles, taglines and step text are English only on cards (Tamil and Hindi UI around them). Translation of lesson text arrives with Phase 5 (Mayura and the cache).
- The panel inside `/editor` is still the interim tutor and picker (its header shows "5" points). The new workspace arrives in Phase 3 and the new tutor in Phase 5.
- My Projects does not exist until Phase 7. The dashboard "Recent projects" shows an empty state with an Open simulator button; the sidebar lists only Dashboard and Learning Path. Achievements, Settings and Certificate are not built yet.
- Tamil and Hindi strings are hand-written by the development team and have not been reviewed by native speakers.
- The review ran in headless Chromium on Windows. Safari and Firefox, a real phone and a screen reader were not tested.
- The 12 ESLint warnings listed above remain.
