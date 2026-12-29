[![Ustaad — Learn electronics by building. Five modules, 50 topics, three languages.](docs/ustaad/cover.svg)](https://sharvin.dev/)

<p align="center">
  <strong><a href="https://sharvin.dev/">Open Ustaad</a></strong> &nbsp; · &nbsp;
  <strong><a href="https://www.youtube.com/watch?v=BlTQeTb_OBc">Watch the demo (3 min 38 s)</a></strong> &nbsp; · &nbsp;
  <a href="docs/ustaad-demo-guide.md">Take the tour</a> &nbsp; · &nbsp;
  <a href="#run-it-locally">Run locally</a>
</p>

# Ustaad

**Learn electronics and Arduino in English, हिन्दी or தமிழ்.** Start with a circuit in your browser, wire it yourself and ask a voice tutor about the part you’re stuck on. You can start as a guest without buying a board.

Built by [Sharvin](https://github.com/vtrsharvin-sj) for the **Sarvam Year-End Hackathon 2026** · *Learn a New Skill*

[![Ustaad dashboard with the first ten topics, an Arduino circuit preview and the Start Topic 1 button](docs/ustaad/screens/home.png)](https://sharvin.dev/)

## Try the first two topics

1. [Open Ustaad](https://sharvin.dev/), choose a language and select **Continue as guest**. Start **What is an LED?** in Module 1.
2. Find the pins marked **A** and **C**. Ask the tutor *“What would happen if I flipped this part around?”* Answer the quiz to finish the topic.
3. Open **Wire LED to 5V**. Try the wrong pin in the simulator. Follow the wiring feedback, fix the connection and check the circuit again.

The interesting part is what happens when a wire is wrong. Ustaad checks which pins are electrically connected, even if you drew the wire in reverse. The tutor can explain the mistake in your language. The circuit checker decides when the connection is right.

| हिन्दी · Topic 1 | தமிழ் · Topic 1 |
| --- | --- |
| [![Hindi instructions beside the Arduino Uno in light mode](docs/ustaad/screens/hindi.png)](docs/ustaad/screens/hindi.png) | [![Tamil instructions for the same topic in dark mode](docs/ustaad/screens/tamil.png)](docs/ustaad/screens/tamil.png) |
| अगर मैं LED उलटी लगा दूँ तो क्या होगा? | LED-ஐத் திருப்பி இணைத்தால் என்ன ஆகும்? |

## From a first circuit to a smart home

Each module has nine topics and one assessment. Finish the required steps in order and correct every assessment answer to earn a certificate and unlock the next module. Revisit finished topics inside their module without earning the same XP twice.

| Module | Topics | What you build |
| --- | --- | --- |
| 01 · First Circuit | 01–10 | A blinking and fading light, using loops and pulse-width modulation |
| 02 · Buttons & Input | 11–20 | A traffic light that changes state on a timer |
| 03 · Sound, Light & Motion | 21–30 | A knob-controlled instrument and a servo you can steer |
| 04 · Sensors | 31–40 | A night light, a parking sensor and a temperature alarm |
| 05 · Boards & Projects | 41–50 | A doorbell and a smart-home capstone, with introductions to Mega and ESP32 |

[Browse the learning path](https://sharvin.dev/learn/) · [See all 50 topics](docs/ustaad/course.md)

### Try your own idea

In [Concept Lab](https://sharvin.dev/concept-lab/), explore 15 interactive models. Move the time slider on a capacitor and watch its voltage rise. In [Circuit Playground](https://sharvin.dev/playground/), open one of 15 starter projects or begin with an empty Uno. Try changing the traffic light so yellow lasts twice as long.

[![Traffic light project with Arduino code, three wired lights and the tutor beside the simulator](docs/ustaad/screens/traffic.png)](https://sharvin.dev/playground/)

Guest work stays in this browser. Sign in from the sidebar or **Settings → Profile** to merge your progress, streak, workspaces and projects into your account. You can also export a project as `.vlx` or download a backup under **Settings → Your data**.

## How the tutor works

| When a learner… | Ustaad uses… |
| --- | --- |
| Asks about a circuit or a compiler error | **Sarvam 105B** for an explanation in context |
| Speaks a question or listens to a step | **Saaras** for speech recognition and **Bulbul** for narration |
| Needs text beyond the bundled translations | **Mayura** with code and pin names protected |
| Searches for an idea in their own words | **Token Factory** embeddings to rank topics by meaning |
| Gives an open-ended quiz answer | **Sarvam Prism** to evaluate the response |

The browser handles wiring checks, exact-answer grading and progress. Hindi and Tamil topic text, quizzes and wiring hints ship with the course. Those features still work when the AI service is unavailable.

[Architecture and data flow](docs/ustaad-architecture.md) · [Tutor routes](deploy/instabox/app/api/routes/ustaad.py) · [Course engine](frontend/src/ustaad/core)

## Run it locally

Use **Node.js 24** and npm. For a guest preview you only need the frontend.

```bash
git clone https://github.com/vtrsharvin-sj/Ustaad.git
cd Ustaad/frontend
npm ci
npx vite
```

Open [localhost:5173](http://localhost:5173/). Live AI, account sync and compiling edited sketches need additional services. See the [setup guide](docs/ustaad/setup.md) for the backend, configuration and Pages build.

From `frontend/`, run the checks separately from the dev server.

```bash
npm run tsc
npm run test:ustaad
npx vite build
```

## Contribute

Found a confusing explanation, a translation that sounds unnatural or a circuit that behaves differently from the instructions? [Open an issue](https://github.com/vtrsharvin-sj/Ustaad/issues/new/choose) with the topic number and what you tried.

[Contributor guide](CONTRIBUTING.md) · [Documentation](docs/README.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md)

## Credits and licence

Ustaad adds the course, guided practice, multilingual tutor and progress system to [Velxio](README.velxio.md), the simulator and editor. Thanks to the Velxio contributors, [wokwi-elements](https://github.com/wokwi/wokwi-elements), [avr8js](https://github.com/wokwi/avr8js) and [Sarvam AI](https://www.sarvam.ai/).

[GNU AGPL v3](LICENSE) · [Third-party notices](docs/THIRD_PARTY.md) · [About Ustaad](https://sharvin.dev/about/)
