# उस्ताद Ustaad: learn electronics with a voice teacher

Ustaad teaches electronics and Arduino from zero in **English, हिंदी and தமிழ்**. It runs inside the
[Velxio](https://github.com/davidmonterocrespo24/velxio) circuit simulator, with an AI teacher built on
Sarvam AI docked next to the canvas.

Built for the Sarvam Year-End Hackathon 2026 (track: *Learn a New Skill*).

## What a lesson looks like

1. Pick one of **50 lessons** in 5 levels. Lesson 1 starts at "What is an LED?".
2. The simulator loads the board, parts and sketch for that lesson.
3. The Ustaad panel walks through the steps in order: **Learn → Wire → Code → Run → Quiz**.
   Each step can be read aloud, translated to Hindi or Tamil, or explained again in simpler words.
4. The quiz answer is graded. A wrong answer gets a hint that does not give the answer away.
5. If the code does not compile, **Explain error** describes the compiler message in your language.
6. You can ask anything at any time by typing, or by holding the mic button and speaking.

Each completed lesson gives 10 points. Level 2 unlocks at 70 points, Level 3 at 140, Level 4 at 210 and
Level 5 at 280. A "teacher / demo mode" checkbox unlocks every level.

| Level | Board | Topics |
|---|---|---|
| 1 | Arduino Uno | LED, resistor, setup/loop, blink, variables, loops, functions, PWM, Serial |
| 2 | Arduino Uno | Push buttons, pull-ups, edge detection, state machines, millis() |
| 3 | Arduino Uno | Buzzer, melodies, potentiometer, analogRead, PWM dimmer, RGB LED, servo |
| 4 | Arduino Nano | Thermistor, temperature alarm, light sensor, ultrasonic distance, PIR, DHT22 |
| 5 | Uno, Mega, ESP32 | Doorbell project, uploading to a real Arduino, Mega, ESP32, debugging, smart-home capstone |

## Sarvam AI products used

| Product | Model / API | Used for |
|---|---|---|
| Sarvam 105B | `sarvam-105b-conversations`, `/v2/chat/completions` | Tutor chat, step explanations, compile-error help, quiz hints |
| Bulbul | `bulbul:v4-flash`, `/text-to-speech` | Reading lessons and replies aloud |
| Saaras | `saaras:v4`, `/speech-to-text` | Voice questions and spoken quiz answers |
| Mayura | `mayura:v1`, `/translate` | Translating lesson steps to Hindi and Tamil |
| Sarvam Prism | `sarvam-prism`, `/v2/systemone` (Decisions API) | Grading quiz answers (yes/no probability) |

The browser never sees the API key. All calls go through the backend routes in
`backend/app/api/routes/ustaad.py` (`/api/ustaad/chat`, `/tts`, `/stt`, `/translate`, `/score-quiz`).

## Run it locally

Requirements: Python 3.11+, Node 20+, and [arduino-cli](https://arduino.github.io/arduino-cli/) with the
`arduino:avr` core (add `esp32:esp32` for the ESP32 lessons).

```bash
# backend
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # Windows; use .venv/bin/pip on Linux/macOS
cp .env.example .env                                # then set SARVAM_API_KEY in .env
.venv/Scripts/python -m uvicorn app.main:app --port 8001

# frontend (second terminal)
cd frontend
npm install
npx vite                                            # http://localhost:5173/editor
```

Vite proxies `/api` to the backend on port 8001. Never commit `backend/.env`.

## Where the Ustaad code lives

| File | Purpose |
|---|---|
| `frontend/src/components/editor/NewProjectDialog.tsx` | Lesson picker (replaces Velxio's starter dialog), lessons 1–23, 31–33, 41–43 |
| `frontend/src/components/ustaad/lessonsExtra.ts` | Lessons 24–30, 34–40, 44–50 |
| `frontend/src/components/ustaad/UstaadPanel.tsx` | AI teacher panel docked on the right |
| `frontend/src/components/ustaad/progress.ts` | Points and level unlocks (localStorage) |
| `backend/app/api/routes/ustaad.py` | Sarvam API routes |

## Credits and licence

- **[Velxio](https://github.com/davidmonterocrespo24/velxio)** by David Montero Crespo: the simulator, editor
  and compiler backend. Licensed under **AGPLv3** (see `LICENSE`; commercial terms in
  `COMMERCIAL_LICENSE.md`). The original Velxio README is kept as `README.velxio.md`.
- **[@wokwi/elements](https://github.com/wokwi/wokwi-elements)**: the board and component graphics (MIT).
- **[avr8js](https://github.com/wokwi/avr8js)**: the AVR CPU emulator that runs the Arduino sketches (MIT).
- **[Sarvam AI](https://www.sarvam.ai)**: speech, language and decision models.

Because Velxio is AGPLv3, this modified version is published under AGPLv3 too, with full source.
