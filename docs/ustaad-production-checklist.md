# Ustaad production checklist

Run these before handing a build to learners. Nothing here deploys anything; deployment is a separate decision.

## Build and verify

- [ ] `cd frontend && npx tsc -b`: no errors in `src/ustaad`, `src/components/ustaad` or `src/__tests__/ustaad`
      (Velxio has pre-existing errors; the count must not rise: 374 at the start of the project, 345 now).
- [ ] `npx eslint src/ustaad src/components/ustaad src/__tests__/ustaad`: 0 errors.
- [ ] `npx vitest run`: no failures. Check skipped cases for environment-specific dependencies.
- [ ] `cd backend && pytest`: all Ustaad tests (`tests/ustaad`) pass.
- [ ] `npx vite build` succeeds, then `node scripts/check-ustaad-chunks.mjs` passes: `/` loads no Monaco, avr8js,
      rp2040js or ngspice, the bundle has no `sk_` secret and no Teacher-mode unlock path.
      (`npm run build` runs `tsc -b` first and stops on Velxio's own type errors; use `npx vite build`.)
- [ ] With the dev server and backend running: `node e2e-ustaad/run.mjs` passes, and `node e2e-ustaad/topic-matrix.mjs`
      then `node e2e-ustaad/write-topic-matrix.mjs` report 0 failures for all 50 topics.

## Configuration

- [ ] `SARVAM_API_KEY` is set only in `backend/.env` (never in `VITE_*`, never committed). `git status` shows no `.env`.
- [ ] `/api/ustaad/health` answers, and says `ai_available: true` if the AI is expected.
- [ ] `arduino-cli` has the `arduino:avr` core (and `esp32:esp32` for the ESP32 topics). One compile per board kind works.
- [ ] The backend is behind HTTPS in production; the rate limiter's per-client limits suit the expected traffic.
- [ ] CORS (`FRONTEND_URL`) names the real origin.

## Content and structure

- [ ] 5 modules, 50 topics, ids `l1` to `l50` in order; `lessons-regression.test.ts` passes (the original text,
      code, parts and wires are unchanged).
- [ ] No learner-facing "Level", "Lesson", "Challenge" or "Points" text in English, Hindi or Tamil
      (`terminology-source-scan.test.ts`, `i18n-terminology.test.ts`).
- [ ] `node scripts/check-ustaad-i18n-keys.mjs` reports no missing key in any language.

## Accessibility and layout

- [ ] `node e2e-ustaad/run.mjs a11y`: no serious or critical axe violation on any page in either theme; the
      keyboard walk passes.
- [ ] `node e2e-ustaad/run.mjs responsive`: no horizontal overflow at 1920x1080, 1366x768, 1280x720, 768x1024,
      390x844 and 360x800.

## Data safety

- [ ] Open a profile with real progress, update, and confirm progress, projects and preferences are intact.
- [ ] Settings > Your data: export progress and a full backup, import each into a clean profile.
- [ ] A saved progress document that is damaged opens the app with a notice and a "Download raw data" button, and
      is not overwritten.

## Licences

- [ ] `LICENSE`, `COMMERCIAL_LICENSE.md` and `README.velxio.md` are present. The About page lists Velxio (AGPL-3.0),
      wokwi-elements and avr8js (MIT), the Sarvam products and the font licences.
- [ ] The source of the deployed build is public, as the AGPL requires for network use.
