# Ustaad demo guide

A five-minute walk through the signature experience. Everything here was exercised by the automated journeys
(`e2e-ustaad/journeys.spec.mjs`) except the parts that need the AI service, which are marked.

## Before you start

1. Start the backend (`start_backend.bat`) and the frontend (`start_frontend.bat`). Open
   <http://localhost:5173> in a browser profile you will reuse; progress is stored in that profile.
2. For the AI parts, set `SARVAM_API_KEY` in `backend/.env`. Check `http://localhost:5173/api/ustaad/health`:
   `"ai_available": true` means the tutor, voice and translation will answer. Without a key, or with an account
   that is out of credits, the course still works and the tutor says the AI is unavailable. (When this guide was
   verified the key's account reported its usage limit, so the AI-dependent steps below were not run live.)
3. For a clean run, use a new browser profile or a private window.

## The walk

1. **Choose Tamil.** On first run the onboarding asks language, experience and how you like to learn. Pick
   தமிழ். The whole app switches at once, and every step of every topic is hand-written Tamil, so it works even
   when the translation service is down.
2. **Start Topic 2, "Wire LED to 5V".** The dashboard's Continue button opens the workspace: the Uno, a
   resistor and an LED on the canvas, the explanation in the tutor panel, and a checklist.
3. **Get visual wiring help.** In the wire step the tutor highlights the next pin to connect. Draw a wrong wire
   (pin 13 to the resistor) and the callout says which pin it is on and which it should be on. Ask for a hint:
   three hints, each in Tamil, then a confirmed "show solution".
4. **Build the circuit** (5V, resistor, LED anode, LED cathode, GND). The checklist turns green and the
   "Circuit complete" card explains why it works.
5. **Run it.** Press Run: the sketch compiles through the real backend and the LED lights in the simulator.
6. **Take the quiz.** A right answer shows +10 XP; the same quiz opened again never pays twice.
7. **Earn First Circuit.** The achievement appears as a notification and on the Achievements page.
8. **Reload.** The topic reopens at the same step with your wires in place. If the tab was killed mid-edit,
   "Restore unsaved changes" appears.
9. **My Projects and the Playground.** Open the Circuit Playground, start from the Traffic light template, press
   Run, then see it in My Projects with its thumbnail. Export it as `.vlx` and import it again.
10. **Settings.** Change text size and the theme, then download a full backup.

*Needs the AI service:* ask the tutor a question (typed or by voice), press Listen to hear a step read aloud,
and use "Explain simply" or "Explain error" on a compile error.

## If something looks wrong

| You see | Likely cause |
|---|---|
| "The AI service has reached its usage limit" | The Sarvam account is out of credits. The course is unaffected. |
| The mic button is disabled | The AI is unavailable. Its tooltip says so. |
| Progress is gone | A different browser profile, or the browser data was cleared. Restore a backup in Settings. |
| A compile fails on every topic | `arduino-cli` or the `arduino:avr` core is missing. See the README. |
