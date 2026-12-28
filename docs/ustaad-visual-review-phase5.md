# Ustaad Phase 5 visual review (checkpoint 12): AI tutor

Script: `frontend/e2e-ustaad/review-tutor-phase5.mjs`. Screenshots (144) and `results.json`: `frontend/e2e-ustaad/review/final/tutor-review/`.

## Real vs mocked AI

The Sarvam account has no credits (real 402 on chat, tts, translate and stt).

| Matrix | Backend | Coverage |
|---|---|---|
| A | Mocked (`page.route`): health true, chat reply, translate 503, others 503 | l1 explain, l1 quiz, l2 wire, l4 code, l41 theory, l10 assessment at 1920x1080, 1366x768, 1280x720, 1024x768, 768x1024, 390x844, 360x800 (en, dark) |
| B | Mocked (same) | The same 6 topic/steps at 1366 and 390, light and dark, en/ta/hi |
| C | **Real backend**, real 402 | l1 explain, l1 quiz, l2 wire at 1366 and 390, en/ta, dark/light. The unavailable notice was present on every case. |
| Extras | Mocked | l15 in Hindi (translation fallback notice), l1 in Hindi (bundled Devanagari text), suggestion card on l4 (mocked chat), mic states with Chromium's fake media device (mocked STT returns "what is an led") |

No real AI success was exercised. Sarvam replies, voice quality and real translation quality are unverified.

## Results

| Area | Result |
|---|---|
| Avatar, status pill, objective line, structured text, step card, quick actions, composer, mic, narration controls present in all 6 topic/steps and 7 viewports | PASS |
| No page or panel horizontal overflow; footer actions in view; no toast over the composer (all 144 shots) | PASS |
| Tutor text area at 390x844 (mock matrices): 373–425px (target ≥320) | PASS |
| Tutor text area at 390x844 with the real unavailable state: 373–425px | PASS |
| Unavailable notice: collapsed one-line expandable banner on phones, real backend | PASS |
| Hints and relevant quick actions per step type (wire: "Check my circuit", "Show me where"; code: "Explain this code") | PASS |
| Bundled Hindi/Tamil for l1–l10 (Devanagari text found on l1 hi, with translate API 503) | PASS |
| Translation fallback notice on l15 (hi), at 1366 and 390 | PASS |
| Suggestion card on l4 from a mocked chat reply | PASS |
| Mic states (recording, transcribing, transcript in the composer) with a fake device | PASS |
| Hindi/Tamil text not clipped in the phone header, tutor header or buttons (checked in screenshots) | PASS |
| Page errors during the review | 0 |

Tutor text area at 390x844 was ~170–200px before the fix. The fix is a one-row mobile header and status, a single-row horizontally scrolling footer chip strip, a collapsed one-line AI-unavailable banner, and toasts placed left of the Run button at the top. The remaining tutor body height is 373–425px.

## Changes in this checkpoint

- Keep the existing uncommitted edits from the cancelled attempt after review: CSS that wraps long Tamil/Hindi labels, tablet quick-action strip, phone header save-status icon, toast width, an eslint comment in `useVoiceInput.ts`, and e2e spec updates (new tutor selectors, bundled Tamil on l1, back to English after a language switch, framing check allows a fully filled limiting axis). I removed a stray BOM from two spec files.
- `/health` backend change was already in place. The backend caches the last upstream 402 for 5 minutes and reports `{ai_available:false, reason:"insufficient_credits"}`; the frontend `aiStatus` uses `reason`. I restarted the backend and confirmed it live: health was `ai_available:true`, one real tts call returned 503 (mapped from the upstream 402), and health then returned `ai_available:false, reason:"insufficient_credits"`.

## Checks

- `npm run test:ustaad`: 99 files, 974 tests pass.
- `npx tsc -b`: no errors under `src/ustaad`, `src/components/ustaad` or `src/__tests__/ustaad`.
- `npx eslint src/ustaad`: 0 errors, 38 warnings (react-refresh and similar).
- `npm run e2e:ustaad`: 28 PASS, 0 FAIL.
- `pytest backend/tests/ustaad`: 49 pass.

## Limitations

- Real Sarvam chat, TTS, STT and translation could not be run (no credits).
- The mic was tested with a Chromium fake device; real microphone hardware and real transcription were not.
- At 1366x768 the "Previous step" label sits close to the "Preview next step" button (readable, not clipped).
- Firefox and WebKit were not run; Chromium only.
- The health 402 memory lasts 5 minutes and is per backend process. After a restart it reports available until the next real call fails.
