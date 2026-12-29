<!-- Ustaad — electronics learned through guided building. -->
[![Ustaad — Learn electronics by building. Five modules, 50 topics, three languages.](docs/ustaad/cover.svg)](https://sharvin.dev/)

<p align="center">
<strong><a href="https://sharvin.dev/">Open Ustaad</a></strong> · <a href="https://www.youtube.com/watch?v=BlTQeTb_OBc">Watch the 3:38 demo</a> · <a href="docs/ustaad-demo-guide.md">Follow the tour</a> · <a href="#run-it-locally">Run locally</a>
</p>

# Ustaad

**Learn electronics and Arduino by building in English, हिन्दी or தமிழ்.** Start as a guest. Explore a circuit, connect its wires yourself, and ask an AI tutor about the part you are learning.

Made by [Sharvin](https://github.com/vtrsharvin-sj) for the **Sarvam Year-End Hackathon 2026**, *Learn a New Skill*.

<p align="center">
<a href="#try-your-first-two-topics">Start learning</a> · <a href="#course-map">Explore the course</a> · <a href="#every-page-and-what-learners-can-do">See every feature</a> · <a href="#screenshots">View screenshots</a> · <a href="#run-it-locally">Run locally</a>
</p>

| Learn | Build | Get help | Keep going |
| --- | --- | --- | --- |
| **50 guided topics** across five modules, with step gating and assessments | **Arduino simulator**, wiring practice, 15 concept models and 15 starter projects | **Ustaad tutor**, speech, Hindi and Tamil support, circuit and code feedback | **Saved progress**, projects, XP, streaks, achievements and certificates |

[![A first lesson, the Arduino Uno simulator, and the tutor in one workspace](docs/ustaad/screens/topic.png)](https://sharvin.dev/learn/l1/)

## Try your first two topics

1. [Open Ustaad](https://sharvin.dev/), choose a language and continue as a guest. Start **Module 1 · Topic 1**.
2. Learn what an LED’s two pins do and why a resistor matters. Open **Adjust resistor and observe current**, compare resistor values, and watch the model change.
3. Complete the quiz to finish Topic 1. In **Topic 2 · Wire LED to 5V**, connect the Arduino, resistor and LED in the simulator. Try a wrong connection and use the circuit feedback to fix it.
4. Ask Ustaad to explain what you saw, or use the microphone for a spoken question.

The course runs in your browser without an electronics kit or paid AI key. [Watch the demo](https://www.youtube.com/watch?v=BlTQeTb_OBc) or [follow the guided tour](docs/ustaad-demo-guide.md).

## Course map

Each module has nine regular topics and one assessment. Lessons guide the learner through ordered explanations, wiring, code, simulation and quiz steps. Students complete required steps and score perfectly on each five-question module assessment to unlock the next module. Completed topics can be reviewed and do not award XP twice.

| Module | Topics | Skills and projects |
| --- | --- | --- |
| **1 · First Circuit** · Uno | 1–10 | LED polarity, current limiting, `setup()`, `loop()`, blinking, variables, loops, functions, PWM and Serial |
| **2 · Buttons & Input** · Uno | 11–20 | Buttons, `INPUT_PULLUP`, edge detection, `millis()`, arrays, state machines and potentiometers |
| **3 · Sound, Light & Motion** · Uno | 21–30 | Buzzers, melodies, `analogRead()`, dimming, theremin, RGB colour and servo |
| **4 · Sensors** · Nano | 31–40 | Thermistor, temperature alarm, light sensor, night light, ultrasonic parking sensor, PIR and DHT22 |
| **5 · Boards & Projects** · Uno, Mega and ESP32 | 41–50 | Doorbell, board uploads, Mega, ESP32, debugging and smart-home capstone |

Assessment topics are 10, 20, 30, 40 and 50. [Browse all 50 topics](docs/ustaad/course.md).

## Every page and what learners can do

### Dashboard

The dashboard shows the current module, next topic and progress at a glance. Resume the active topic, open the learning path, view skill totals, XP and streak, and return to recent projects. On the first visit, **Start Topic 1** opens the first lesson. The optional LED preview introduces current and brightness.

### Learning Path

See five expandable module cards, all 50 topics, completion states, time estimates, the next available topic, each assessment and what the module teaches. Topic search accepts topic titles or a description of what you want to build. **Quick review** is inside a module and draws questions from topics already completed there. It does not change XP or your saved lesson position.

### Topic workspace

Each topic opens with a board, code editor and docked Ustaad tutor. **Beginner** puts current task controls first. **Advanced** exposes the full editor. Switch layouts without losing your work. Fit the circuit, open Serial Monitor, undo or redo wiring, delete a wire, reset a circuit, switch boards, get help, fullscreen the workspace, focus a panel and resize the tutor, code and circuit panels.

A compact step checklist guides theory, practice and assessment. The topic’s required steps must be completed before moving on. Topic state and circuit autosave in the browser, show save status, and offer recovery after an interrupted edit. Reopen completed topics from their module to review them.

### Wiring help

The deterministic circuit checker compares actual connected electrical nets with the circuit for the current topic. It checks connection direction, pin names, resistor paths and ground. It can explain a reversed LED, a missing resistor, a wrong pin, a short or a disconnected component. Correct wiring can pass even when a connection was drawn from its opposite endpoint.

- **Guided** highlights the next pins and shows the wire path, with unlimited hints.
- **Practice** shows a checklist without pin highlights, with up to three hints.
- **Challenge** initially shows only the number of correct connections. Check your circuit to reveal detailed feedback and hint access.
- Module assessment wiring stays in Challenge mode.

Wiring checks do not depend on the AI tutor.

![Wiring guidance with a live Arduino circuit and the next required connection](docs/ustaad/screens/wiring.png)

### Quizzes and module assessments

Topic quizzes cover seven authored kinds: multiple choice, true or false, fill in missing code, predict the output, check a practical circuit, find a mistake, and identify a component. A correct answer receives feedback and an explanation. A wrong answer receives a hint and retry. Open responses can use Sarvam Prism and fall back to local keyword grading. Exact answers and circuit questions can be checked in the browser.

Each module assessment contains five questions and requires all five correct. Students can retry missed questions. The module unlocks when its full sequence and assessment are complete.

### Ustaad AI tutor and voice

The tutor uses the current module, topic, step, board, circuit parts, connections, sketch, compile errors and earlier answers as context. Depending on the current task, its actions include **Explain simply**, **Show me where**, **Check my circuit**, **Explain this code**, **Explain my compile error** and **Give me a hint**. Assessment help is limited to explaining an answer after submission. A separate tutor panel in the full simulator can discuss the open free-form circuit.

Ask by typing or recording speech. Ask the tutor to read instructions aloud. Set narration to automatic, choose a voice, adjust speed, mute, pause, stop or replay. A browser voice is available where installed. Voice, live chat, online grading and translation require a reachable API.

Ustaad ships English, Hindi and Tamil interface and topic content. Hindi and Tamil lesson text, quiz wording and circuit explanations work offline. Mayura translates eligible text where a bundle is absent. Pin names, source code, units and protected technical terms stay intact.

### Concept Lab · 15 interactive models

[Explore Concept Lab](https://sharvin.dev/concept-lab/) for a short explanation, control and visible output for each electronics concept.

| Concept | Interactive model |
| --- | --- |
| Resistor and LED | Change resistance, calculate current and compare brightness |
| Capacitor | Advance charging time and see voltage approach its limit |
| Transistor and microcontroller | Toggle digital LOW and HIGH |
| Diode | Change applied voltage and observe current direction |
| Potentiometer | Move the knob and read output voltage |
| Switch and ground | Change an open, closed or ground state |
| PWM | Adjust duty cycle and average voltage |
| Light sensor | Change light level and see the example output |
| Servo | Move to an angle from 0° to 180° |
| Buzzer | Change frequency and period |
| Breadboard | Explore a board row |
| Voltage supply | Change the example voltage and current |

Models use simple explanatory equations. They help make a concept visible. The topic workspace is where lesson wiring and code get validated.

### Circuit Playground · 15 starters

[Open Circuit Playground](https://sharvin.dev/playground/) to create an empty Uno project or choose an editable example. Fifteen starter projects cover current paths and resistors, a button, potentiometer, PWM, RGB, servo, sensor and night-light circuits, blinking, traffic lights, temperature, ultrasonic distance and a buzzer alarm. Each opens in the same simulator and can be saved as a personal project.

### My Projects

[My Projects](https://sharvin.dev/projects/) lists independently saved projects. Create, search, filter by board, sort, open, rename, duplicate, export or delete. Starter circuits create their own project. Project thumbnails and autosave make a circuit easy to revisit. Import or export a project using Velxio’s `.vlx` format, with a 10 MB import limit. Personal projects remain distinct from lesson circuits.

### Achievements, XP and streaks

Achievements combines XP, current and longest daily study streaks, a Monday-to-Sunday weekly topic goal, badges, per-skill mastery, module progress and dated XP history.

| Award | XP |
| --- | ---: |
| Complete a step independently | 5 |
| Complete a step after revealing its solution | 2 |
| Correctly answer a quiz | 10 |
| Complete a topic | 20 |

Each qualifying event awards XP once. Six badges cover a first step, first circuit, Module 1, debugging, Module 4 and completing all 50 topics. Ten skill meters track work across LEDs, digital and analog input, output, sound, PWM, sensors, motors, debugging and project planning.

### Module and course certificates

Complete a module’s topics and pass its assessment to open its certificate. Complete the entire five-module course for **Electronics Basics**. Set a display name in the profile or use the signed-in name, then print or save as PDF from the browser.

### First-run setup

Setup asks for a language, existing electronics experience, learning preference and optional name. These help choose the initial voice preference and wiring guidance. Skip setup to use beginner defaults. Replay setup later while keeping progress. The English, Hindi or Tamil selector is also available after setup.

### Settings and saved data

Settings includes these controls.

- Name and account profile.
- English, Hindi or Tamil.
- Dark, light or system theme for the learning app, editor and simulator.
- Automatic speech, voice choice, speed and mute.
- Default wiring help, topic workspace mode and project workspace mode.
- Code font size from 12 to 20 pixels.
- Reduced motion, interface text scale and high-contrast focus outline.
- Keyboard shortcut reference and weekly topic target.
- Storage status, export and import progress, full backup and restore, saved-data checks, raw recovery data and erase.

### Sign in after starting as a guest

**Sign in is beside Settings in the sidebar and in Settings → Profile.** There is no sign-in step in a topic. When a guest chooses to sign in or create an account, Ustaad saves pending work first and merges guest progress, XP, streak study days, module unlocks, projects, lesson circuits and preferences into their account. It preserves the original guest copy in the browser and avoids importing the same work twice.

Once signed in, progress can sync across devices through the Clerk-backed account API. This needs the configured Clerk service and reachable sync API. A static copy without those configured services remains a guest-only, local-save experience.

### Full Velxio editor, simulator and examples

The public site also includes the separate Velxio editor at [Open simulator](https://sharvin.dev/editor/) and [Examples](https://sharvin.dev/examples/). This is a larger, general-purpose circuit design tool, beyond Ustaad’s guided 50 topics.

Use the editor’s board, component and wire canvas, file explorer, code editor, project menu, compile and run tools, Serial Monitor, oscilloscope or logic tools where supported, undo/redo and simulator controls. Import and export projects, create boards, search examples, and open or run supported examples in the simulator. Its own AI assistant can discuss a free-form circuit and sketch. The Ustaad link can reopen a saved learning simulator step.

Velxio’s simulator includes a broader catalogue of boards and component libraries. Each board has its own capabilities. Simulator support does not imply that a board can be uploaded through a browser.

### OLED image-to-code

[Image to code](https://sharvin.dev/tools/image-to-code/) turns PNG, JPG, GIF, BMP, WebP or SVG art into a C byte array for a 128×64 OLED display. Choose image size, scale, centre position, background, threshold, dithering, invert and flip options. Choose horizontal or vertical byte layout and Arduino PROGMEM or plain bytes. Preview the OLED and copy the generated code.

## Sarvam AI products

| Product | Role in Ustaad |
| --- | --- |
| **Sarvam 105B** | Contextual tutor, explanation and debugging replies |
| **Bulbul** | Text-to-speech narration and replies |
| **Saaras** | Speech-to-text for a recorded learner question |
| **Mayura** | Translation fallback |
| **Token Factory** | Semantic ranking for topic search |
| **Sarvam Prism** | Evaluation of open quiz answers |

The API key lives on the server. Online tutor requests can include lesson context, code and circuit details. Voice transcription sends recorded audio for processing.

## What needs an internet service or hardware

| Feature | What it needs |
| --- | --- |
| Course, local step checks, saved guest work, bundled Hindi/Tamil and simulator | A browser. Guest data stays in that browser profile and origin. |
| Sarvam tutor, voice, translation and open-answer scoring | A reachable Ustaad API, server-side key and available provider service |
| Cross-device account sync | Clerk and the matching account API |
| Compile edited AVR and ESP32 sketches | A reachable backend with the configured compiler |
| Physical Web Serial upload on Ustaad Pages | Desktop Chrome or Edge, HTTPS, USB port permission, target board and backend |
| Simulator feature for a specific board | That board’s supported simulator implementation |

The Ustaad Pages upload dialog currently offers **Uno and ESP32**. The Pages compiler handles Uno, Nano and Mega through AVR and ESP32 through its compiler endpoint. Only exact bundled Uno starters can use precompiled firmware offline; edited sketches require the backend. Physical browser upload requires the correct target firmware and a compatible USB and board setup. Generic Velxio catalogue boards and board capabilities vary.

Simulation and teaching models do not replace electrical safety guidance for physical circuits.

## Screenshots

| Dashboard · dark | Learning path · light |
| --- | --- |
| ![Dashboard with the next topic, module cards and current progress](docs/ustaad/screens/home.png) | ![The module path and topic completion states](docs/ustaad/screens/path.png) |

| Topic workspace · English | हिन्दी | தமிழ் |
| --- | --- | --- |
| ![Lesson text with Arduino circuit and Ustaad tutor](docs/ustaad/screens/topic.png) | ![Hindi lesson beside the circuit](docs/ustaad/screens/hindi.png) | ![Tamil lesson in dark mode](docs/ustaad/screens/tamil.png) |

| Resistor model | Wiring guide | Quick review |
| --- | --- | --- |
| ![Change an LED resistor and see the current update](docs/ustaad/screens/resistor.png) | ![Wire checklist and pin guidance](docs/ustaad/screens/wiring.png) | ![Quiz pulled from the completed topics in a module](docs/ustaad/screens/review.png) |

## Run it locally

Use Node.js 24 and npm. The browser course runs as a static frontend.

```bash
git clone https://github.com/vtrsharvin-sj/Ustaad.git
cd Ustaad/frontend
npm ci
npx vite
```

Open [http://localhost:5173](http://localhost:5173/). Use the same browser profile and port for local guest progress.

For optional tutor, voice and backend compilation services, use the [setup guide](docs/ustaad/setup.md). Keep `SARVAM_API_KEY` on the server. Never publish API keys in browser code or a `VITE_*` variable.

From `frontend/`, run the frontend checks.

```bash
npm run tsc
npm run test:ustaad
npx vite build
```

## Where things live

| Path | Purpose |
| --- | --- |
| `frontend/src/ustaad/lessons/` | Topic definitions, modules, circuits, quizzes and language bundles |
| `frontend/src/ustaad/core/` | Lesson state, progression, grading, guidance and circuit rules |
| `frontend/src/ustaad/components/` | Course shell, workspaces, tutor, projects and celebrations |
| `frontend/src/ustaad/services/` | Browser saves, account sync, voice, backups and projects |
| `frontend/src/ustaad/pages/` | Dashboard, learning path, Concept Lab, Playground, settings and certificates |
| `backend/app/api/routes/ustaad.py` | Local proxy for Sarvam services |
| `deploy/instabox/` | Account and compiler API implementation |
| `docs/ustaad/course.md` | All 50 topics |
| `docs/ustaad/setup.md` | Local and Pages setup |
| `docs/ustaad-architecture.md` | Architecture and data flow |

## Contribute

Open an [issue](https://github.com/vtrsharvin-sj/Ustaad/issues) with the module, topic and step when you find confusing content or an unexpected circuit. See [contribution guidance](CONTRIBUTING.md), the [security policy](SECURITY.md) and the [documentation index](docs/README.md).

## Credits and licence

Ustaad builds its learning system on [Velxio](README.velxio.md). Circuit rendering and simulation use open-source projects including [wokwi-elements](https://github.com/wokwi/wokwi-elements), [avr8js](https://github.com/wokwi/avr8js) and other dependencies. Sarvam AI provides the listed AI products. See the in-app credits, [third-party notices](docs/THIRD_PARTY.md) and [GNU AGPL v3](LICENSE).

