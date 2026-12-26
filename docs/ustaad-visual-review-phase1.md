# Ustaad Phase 1 visual review (checkpoint 4)

Date: reviewed against `design.md` tokens and wireframes, with Vite on http://localhost:5173.

## Screenshots

All files are in `frontend/e2e-ustaad/review/phase1/` (77 files). Generator: `frontend/e2e-ustaad/review-phase1.mjs`.

| Pattern | Coverage |
|---|---|
| `gallery-<vp>-<theme>-<lang>.png` | `/ustaad-dev/components`, full page |
| `home-…`, `about-…`, `notfound-…` | Home in the shell, About, 404 inside the shell |
| `drawer-390-<theme>-<lang>.png` | Mobile drawer open |
| `rail-focus-768-<theme>-<lang>.png` | 768px icon rail with keyboard focus |
| `editor-1366-dark-en-IN.png` | `/editor` regression check |
| `sheet.png`, `small.png` | Logo and favicon review sheet (`scripts/render-ustaad-brand.mjs`) |
| `illustrations.png` | 12 illustrations plus avatar states, dark and light (re-rendered, `concerned` fix is visible) |

- `<vp>` is 1920, 1366, 768 or 390. English covers all four. Hindi (`hi-IN`) and Tamil (`ta-IN`) cover 1366 and 390. Both themes are captured everywhere.
- Language was set through the `ustaad-prefs-v1` preference and the theme through `velxio-theme`.

## Checks run

- Console and page errors on every visited page: none (`review-phase1.mjs`).
- Horizontal overflow on every Ustaad page at every viewport: none.
- `npm run test:ustaad`: 26 files, 342 tests, all pass.
- `npx tsc -b`: no errors in `src/ustaad` or `src/__tests__/ustaad`.
- `/editor` still renders as Velxio. The Velxio starter picker opens and the legacy Ustaad panel is on the right, as expected until Phase 5.

## Findings

1. **Dark primary buttons.** Navy text (#0B1020) on #3B82F6 passed 4.5:1 but looked flat next to the white text on light-theme buttons. I judged it not premium enough.
2. **Typography and spacing.** The hierarchy matches the design table. The gallery, shell and About sit on the 8px rhythm with 12 to 16px radii. Lucide is the only icon set, and I found no emoji used as an icon.
3. **Indic scripts.** Hindi and Tamil headings, nav, buttons and credit cards are not clipped. Long Tamil nav labels wrap to two lines inside the sidebar and drawer without overflow.
4. **Logo and favicon.** The mark stays legible at 16px and 32px in both themes.
5. **Illustrations and avatar.** They are consistent in stroke and palette. The `concerned` avatar now reads as concerned, in both themes.
6. **Drawer.** It opens and focus is contained. The light drawer is clean, and the scrim keeps the page behind it readable.
7. **Test noise.** `routes.test.tsx` had an unused `React` import.

## Fixes made

- Added the `--u-primary-fill` token. It is #2563EB in dark (white text, about 5.2:1) and #1D5FD6 in light. `--u-primary` stays as the text, border and accent colour (passes 4.5:1 on the backgrounds).
  - `--u-on-primary` is now #FFFFFF in both themes.
  - Primary buttons and the skip link use `--u-primary-fill`. Hover darkens the fill with black rather than lightening it, which keeps white text above 4.5:1.
  - Files: `src/ustaad/design/tokens.css`, `design/components/components.css`, `components/AppShell/AppShell.css`.
- `contrast.test.ts` now checks `--u-on-primary` on `--u-primary-fill`. `tokens-parity.test.ts` lists the new token.
- Removed the unused `React` import in `routes.test.tsx`.

## Remaining limitations

- The Home page is deliberately minimal (heading, two buttons). The real Dashboard, hero, stat tiles and roadmap come in Phase 2, so the large empty area in the home screenshots is expected.
- The theme toggle is Velxio's `lib/theme.ts`. The shell toggle was exercised in `shell.mjs`, and these screenshots set the theme through localStorage.
- Hindi and Tamil strings are my hand translations. A native-speaker review has not happened.
- The axe-core and keyboard-only audits are scheduled for task 17.1. This review only checked focus rings visually (`rail-focus-*`).
- The `/editor` page still shows the legacy Ustaad panel with an emoji greeting. It is replaced in Phase 5.
- The `.env` and the Sarvam key were not read or printed.
