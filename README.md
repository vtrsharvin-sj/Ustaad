# उस्ताद Ustaad: learn electronics with a voice teacher

Ustaad teaches electronics and Arduino from zero in **English, हिन्दी and தமிழ்**. It runs inside the
[Velxio](https://github.com/davidmonterocrespo24/velxio) circuit simulator, with an AI teacher built on
Sarvam AI beside the canvas. Built for the Sarvam Year-End Hackathon 2026 (track: *Learn a New Skill*).

[Open Ustaad](https://sharvin.dev/) · [Explore all 50 topics](https://sharvin.dev/learn/) · [Try a circuit](https://sharvin.dev/playground/)

## Two-minute walkthrough

1. Choose English, Hindi or Tamil and continue as a guest. Open Topic 1 and try the LED lab. Change the resistor from 680 to 330 ohms to see the LED brighten and reach 9.1 mA. Close the lab and answer the polarity question.
2. Finish the topic and open Module 1 on the Learning Path. Try Quick review, then continue where you left off.
3. In Topic 2, wire the LED and resistor. Try reversing the LED to see the circuit feedback, then correct it.
4. Ask the tutor why the resistor matters. Switch languages to revisit the explanation.
5. On the learning path, search for “make a light blink”. Open the matching lesson or use the Playground to save an experiment.

## What learners get

- **A course of 5 modules and 50 topics.** Each topic has steps in order: Learn, Wire, Code, Run, Quiz.
  Topic 1 starts at "What is an LED?". Every module ends with an assessment.
- **Guided wiring.** The tutor highlights the next wire, checks the circuit, names the mistake (reversed LED,
  missing resistor, wrong pin, short circuit) and gives three hints before it offers the solution.
- **Voice and language.** The tutor reads steps aloud, takes spoken questions, and answers in the learner's
  language. Step text, quizzes and wiring hints for every topic are bundled in Hindi and Tamil, so they work
  even when the translation service is unreachable.
- **Quizzes and progress.** Five question kinds, graded on the device where the answer is exact and by Sarvam
  Prism for open answers. XP: 5 per step (2 with the solution), 10 per quiz, 20 per topic, each earned once.
  Complete all nine topics in order and correct every assessment question to earn a module certificate and unlock the next module. Achievements, a weekly goal, a streak and a
  printable certificate.
- **My Projects and the Circuit Playground.** Build your own circuits with the full simulator. Projects have
  thumbnails, autosave with crash recovery, import and export in Velxio's `.vlx` format, and six starter
  templates (Blinking LED, Traffic light, Push-button LED, Temperature monitor, Ultrasonic distance, Buzzer
  alarm).
- **Settings.** Language, theme, text size, reduced motion, strong focus outline, narration, wiring help,
  workspace modes, display name, weekly goal, data export and import, full backup and restore, and erase.

| Module | Board | Topics |
|---|---|---|
| 1 | Arduino Uno | LED, resistor, setup/loop, blink, variables, loops, functions, PWM, Serial |
| 2 | Arduino Uno | Push buttons, pull-ups, edge detection, state machines, millis(), potentiometer |
| 3 | Arduino Uno | Buzzer, melodies, analogRead, PWM dimmer, RGB LED, servo |
| 4 | Arduino Nano | Thermistor, temperature alarm, light sensor, ultrasonic distance, PIR, DHT22 |
| 5 | Uno, Mega, ESP32 | Doorbell project, uploading to a real Arduino, Mega, ESP32, debugging, smart-home capstone |

## Sarvam AI products used

| Product | Model / API | Used for |
|---|---|---|
| Sarvam 105B | `sarvam-105b-conversations`, `/v2/chat/completions` | Tutor chat, step explanations, compile-error help |
| Bulbul | `bulbul:v4-flash`, `/text-to-speech` | Reading steps and replies aloud |
| Saaras | `saaras:v4`, `/speech-to-text` | Voice questions and spoken quiz answers |
| Mayura | `mayura:v1`, `/translate` | Translating text that has no bundled Hindi or Tamil |
| Token Factory | `embeddinggemma-2`, `/v2/embeddings` | Ranking topics by the meaning of a search query |
| Sarvam Prism | `sarvam-prism`, `/v2/systemone` (Decisions API) | Grading open quiz answers |

The browser never sees the API key. Every call goes through the backend routes in
`backend/app/api/routes/ustaad.py` (`/api/ustaad/chat`, `/tts`, `/stt`, `/translate`, `/score-quiz`, `/topic-search`, `/health`).
Without a key the course still works in text: lessons, wiring checks, quizzes with exact answers, progress
and projects need no AI.

## Run it locally

Requirements: Python 3.11+, Node 20+ (24 recommended), and [arduino-cli](https://arduino.github.io/arduino-cli/)
with the `arduino:avr` core (add `esp32:esp32` for the ESP32 topics).

```bash
# backend (port 8001)
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # Windows; use .venv/bin/pip on Linux/macOS
cp .env.example .env                                # then set SARVAM_API_KEY in .env
python run_velxio.py

# frontend (second terminal, port 5173)
cd frontend
npm install
npx vite                                            # http://localhost:5173
```

On Windows, `start_backend.bat` and `start_frontend.bat` in this folder do the same. Open
<http://localhost:5173> in the same browser profile each time, because progress lives in that profile.

### Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | `backend/.env` | Enables the AI teacher, voice and translation. Optional. |
| `FRONTEND_URL` | `backend/.env` | CORS origin when the frontend runs on its own dev server. |
| `VELXIO_LICENSE_KEY` | Docker build only | Velxio's QEMU downloads. Not needed for Uno, Nano, Mega or ESP32 topics in the browser. |

`.env` files are ignored by Git. Never commit a key, and never put one in frontend code or `VITE_*` variables:
the browser bundle is public.

## Where your data lives

Guest work is stored in this browser. Use **Settings > Your data** to export a backup before clearing browser data.
Signed-in learners can sync their work across devices. If browser storage is unavailable, changes held in memory may be lost on reload.

Online tutor requests can include code, circuit details and lesson context. Speech and translation requests
send the relevant audio or text through the backend to Sarvam. Cloud compilation sends sketch files to the
compiler backend. Keep credentials out of sketches and chat messages.

## Tests

```bash
cd frontend
npx tsc -b                      # type check
npx eslint src/ustaad src/components/ustaad src/__tests__/ustaad
npx vitest run                  # unit, property and component tests
npx vite build && node scripts/check-ustaad-chunks.mjs
node e2e-ustaad/run.mjs         # browser specs (dev server and backend running); one spec: node e2e-ustaad/run.mjs a11y
node e2e-ustaad/topic-matrix.mjs   # all 50 topics in the browser
cd ../backend && pytest
```

The browser specs use the locally installed Chromium from Playwright's cache. Results of the last full run are
in `docs/ustaad-final-report.md`, and the per-topic matrix is `docs/ustaad-topic-matrix.md`.

## Where the Ustaad code lives

| Path | Purpose |
|---|---|
| `frontend/src/ustaad/` | The learning platform: pages, components, `core/` (pure logic), `services/`, `lessons/`, `i18n/` |
| `frontend/src/components/ustaad/UstaadPanel.tsx` | The docked tutor for the plain `/editor` page |
| `frontend/e2e-ustaad/` | Browser specs, journeys and review screenshots |
| `backend/app/api/routes/ustaad.py` | Sarvam proxy with validation and rate limiting |
| `docs/ustaad-architecture.md` | Notes for contributors |
| `.kiro/specs/ustaad-learning-platform/` (workspace root) | Requirements, design and task list |

## Credits and licences

- **Velxio** (AGPL-3.0, copyright its authors) is the simulator, editor and component library. Ustaad changes
  Velxio only at a few small seams listed in `docs/ustaad-architecture.md`. See `LICENSE`,
  `COMMERCIAL_LICENSE.md` and `README.velxio.md`. Source for this project is public in its repository, as the
  AGPL requires for network use.
- **wokwi-elements** and **avr8js** (MIT) draw the parts and run AVR code.
- **Sarvam AI** provides the language, voice and translation models listed above.
- The Inter font is used under the SIL Open Font License.
- The About page in the app lists every credit and links to the licences.
