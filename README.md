[![Ustaad — Learn electronics by building. Five modules, 50 topics, three languages.](docs/ustaad/cover.svg)](https://sharvin.dev/)

<p align="center">
  <a href="https://sharvin.dev/"><strong>Start learning ↗</strong></a>　·　<a href="https://www.youtube.com/watch?v=BlTQeTb_OBc"><strong>Watch the demo · 3:38</strong></a>　·　<a href="docs/ustaad/course.md">All 50 topics</a>　·　<a href="#run-it-locally">Run locally</a>
</p>
<p align="center">
  <a href="docs/ustaad/hi.md" lang="hi">हिन्दी में शुरू करें</a>　·　<a href="docs/ustaad/ta.md" lang="ta">தமிழில் தொடங்குங்கள்</a>
</p>

# Ustaad

**Learn Arduino and electronics in English, हिन्दी or தமிழ்.** Wire a circuit, change the code and ask a tutor about the exact part that confused you. Start in a browser as a guest. Your first circuit needs no hardware.

Built by [Sharvin](https://github.com/vtrsharvin-sj) for the **Sarvam Year-End Hackathon 2026** · *Learn a New Skill*.

[![Topic 2 in action. A learner connects power, resistor, LED and ground as the wiring guide advances from zero to three correct wires.](docs/ustaad/screens/connect.gif)](https://youtu.be/BlTQeTb_OBc?t=109)

*Topic 2 · Wire LED to 5V.* Follow the highlighted pins. Each time you finish a wire, Ustaad checks which pins are electrically connected. [View a still frame](docs/ustaad/screens/wiring.png) · [Watch with narration](https://youtu.be/BlTQeTb_OBc?t=109)

| I want to… | Start here |
| --- | --- |
| **Try Ustaad** | [First two topics](#your-first-two-topics) · [The course](#five-modules-one-smart-home) · [Interactive experiments](#concept-lab) |
| **See how it teaches** | [Sarvam AI](#why-sarvam-ai-is-at-the-heart-of-ustaad) · [Voice and languages](#listen-in-your-language) · [Wiring and quizzes](#inside-a-topic) |
| **Build something** | [Starter projects](#circuit-playground) · [Arduino code](#try-the-code) · [Simulation and USB](#from-simulation-to-hardware) |
| **Keep learning** | [XP and certificates](#progress-and-certificates) · [Clerk and sync](#guest-mode-and-clerk-accounts) · [Settings and backups](#make-it-yours) |
| **Explore the codebase** | [Setup](#run-it-locally) · [Architecture](#how-ustaad-fits-together) · [Contributing](#contribute) |

## Your first two topics

| 1 · Choose the language you think in | 2 · Decide where to save your work |
| --- | --- |
| ![First screen offering English, Hindi and Tamil](docs/ustaad/screens/language-choice.png) | ![The next screen offers sign in, create account and continue as guest](docs/ustaad/screens/account-choice.png) |

1. [Open Ustaad](https://sharvin.dev/) and choose **Continue as guest** after picking your language. Select your experience and whether you prefer text, voice with text or hands-on practice. Adding a name is optional.
2. [**Topic 1 · What is an LED?**](https://sharvin.dev/learn/l1/) Inspect the circuit. Choose **Adjust resistor and observe current**. Predict what happens to the brightness, check the current and finish the quiz.
3. [**Topic 2 · Wire LED to 5V**](https://sharvin.dev/learn/l2/). Build the path yourself. Connect `5V → r1:1`, `r1:2 → led1:A` and `led1:C → GND`. Press **Run**. If the light stays off, choose **Check my circuit**.
4. **Ask a follow-up.** Try “I swapped the two legs. Why did the light go out?” The tutor can use the wires on your board to explain polarity.

[![Topic 2 before wiring. The Uno, resistor and LED sit beside the tutor’s circuit path and Listen controls.](docs/ustaad/screens/topic-two.png)](https://sharvin.dev/learn/l2/)

**Short on time?** Jump into the demo at [setup · 0:23](https://youtu.be/BlTQeTb_OBc?t=23), [Tamil tutor · 1:18](https://youtu.be/BlTQeTb_OBc?t=78), [quiz · 1:34](https://youtu.be/BlTQeTb_OBc?t=94), [Playground · 2:10](https://youtu.be/BlTQeTb_OBc?t=130) or [achievements · 2:50](https://youtu.be/BlTQeTb_OBc?t=170).

## Five modules, one smart home

The final build has to answer two questions. *Should the room light come on? How fast should the fan run?* Each module gives you one more part of the answer.

| Module | What you learn | What you build or demonstrate |
| --- | --- | --- |
| **01 · First Circuit**<br>Topics 1–10 · Uno | Polarity, resistance, `setup()`, `loop()`, variables, loops, functions, PWM and Serial | Wire and program a blinking light from scratch |
| **02 · Buttons & Input**<br>Topics 11–20 · Uno | Buttons, `INPUT_PULLUP`, edge detection, `millis()`, arrays, state machines and knobs | Sequence a traffic light |
| **03 · Sound, Light & Motion**<br>Topics 21–30 · Uno | Buzzer pitch, analog input, dimming, RGB colour and servo angles | Move a servo with a knob |
| **04 · Sensors**<br>Topics 31–40 · Nano | Temperature, light, motion, distance, night lights and parking sensors | Read a DHT22 weather station |
| **05 · Boards & Projects**<br>Topics 41–50 · Uno, Mega, ESP32 | Plan a doorbell, upload firmware, switch boards, debug faults and combine sensors | Build the smart home |

Each module has **nine topics and a final assessment**. Finish every required step in order, then score **5/5** on the assessment. Retry the questions you missed. XP, search results and direct links cannot unlock unfinished work.

[Browse all 50 topics and their boards](docs/ustaad/course.md) · [Open the Learning Path](https://sharvin.dev/learn/)

| Dashboard · resume your work | Learning Path · find your next topic |
| --- | --- |
| [![Dark dashboard with current module, study progress and recent work](docs/ustaad/screens/home.png)](https://sharvin.dev/) | [![Light Learning Path with modules, topic states and estimated durations](docs/ustaad/screens/path.png)](https://sharvin.dev/learn/) |
| Start or resume a topic, check XP, streak and skills, try the light preview or return to a recent project. | Expand a module for topics, time estimates and assessments. Search by number, title or an idea like “a light that comes on at night”. |

> **Returning after a break?** Open **Quick review** inside a module. Practise questions from completed topics while keeping your XP and saved place. [See a review question](docs/ustaad/screens/review.png)

## Why Sarvam AI is at the heart of Ustaad

<table>
<tr>
<td width="31%" valign="top">
<a href="https://youtu.be/BlTQeTb_OBc?t=78"><img src="docs/ustaad/screens/tamil-tutor.gif" width="100%" alt="A learner types a question in Tamil and the tutor replies in Tamil, referring to r1 and the LED terminals." /></a>
</td>
<td valign="top">
<h3>“LEDக்கு மின்தடை ஏன் தேவை?”</h3>
<p><em>Why does an LED need a resistor?</em></p>
<p>A learner can point to <code>r1</code> long before they know the phrase “current-limiting resistor”. They can ask in Tamil, get an explanation in Tamil and follow the same <code>r1</code>, <code>A</code> and <code>C</code> labels on the board.</p>
<p><strong>That connection is the point of using Sarvam.</strong> The learner can move between speaking, reading and building without translating the question into English or describing the whole circuit from memory.</p>
<p><strong>Try it three ways</strong></p>
<ul>
<li><strong>English</strong> · Why did the light get brighter?</li>
<li><strong>हिन्दी</strong> · रेज़िस्टेंस कम करने पर रोशनी क्यों बढ़ गई?</li>
<li><strong>தமிழ்</strong> · மின்தடையைக் குறைத்ததும் வெளிச்சம் ஏன் அதிகமானது?</li>
</ul>
<p><a href="https://youtu.be/BlTQeTb_OBc?t=78">Watch the Tamil exchange</a> · <a href="frontend/src/ustaad/core/tutorContext.ts">See what the tutor receives</a></p>
</td>
</tr>
</table>

### Six Sarvam integrations

Follow a question from the microphone to a spoken answer. Each route below is a `POST` under `/api/ustaad`.

| Learner action | Sarvam product | What happens |
| --- | --- | --- |
| **Say it** | **Saaras** · `/stt` | Turns a microphone recording into editable text. Check the transcript before sending it. |
| **Ask about this board** | **Sarvam 105B** · `/chat` | Explains a step, pin, selected code or compiler error using the current circuit and recent attempts. |
| **Hear the answer** | **Bulbul** · `/tts` | Turns narration and replies into playable audio in the selected language. |
| **Read missing text** | **Mayura** · `/translate` | Translates eligible lesson text when a Hindi or Tamil version is missing. Protected code, pin names and units survive the translation. |
| **Find a topic by meaning** | **Token Factory** · `/topic-search` | Compares the search phrase with topic descriptions and returns up to eight suggestions. Local word and number search remains available. |
| **Explain in your own words** | **Sarvam Prism** · `/score-quiz` | Evaluates eligible open responses. Local keyword checks provide a fallback. Structured questions and wiring have their own checks. |

**Who decides whether you passed?** Ustaad checks the step requirements, awards XP and unlocks topics. The tutor can explain a mistake and point to a pin. It cannot rewire the board, grant XP or skip an assessment.

<details>
<summary><strong>Inside a tutor request</strong> · context limits, models and source</summary>

When you send a question, the [context builder](frontend/src/ustaad/core/tutorContext.ts) takes a snapshot of the active module, topic, step, goal, board and running state. It can include up to 20 components, 24 connections, 1,500 sketch characters, 800 selected code characters, three compiler errors, five recent answers and eight mistakes.

The [local API](backend/app/api/routes/ustaad.py) and [deployment API](deploy/instabox/app/api/routes/ustaad.py) handle the provider calls. The model identifiers are `saaras:v4`, `sarvam-105b-conversations`, `bulbul:v4-flash`, `mayura:v1`, `embeddinggemma-2` and `sarvam-prism`.

A spoken question sends recorded audio for transcription. A chat request can share code and circuit details. Keep private data out of prompts and sketches. The provider key stays on the server.

[Translation protection](frontend/src/ustaad/core/translationProtect.ts) · [Translation cache](frontend/src/ustaad/services/translationService.ts) · [Quiz grading](frontend/src/ustaad/services/quizGrading.ts)

</details>

## Listen in your language

Choose **Voice and text** during setup, or turn on **Read each step aloud automatically** in **Settings → Voice and narration**. Prefer reading? Press **Listen** on just the step you want to hear.

<table>
<tr>
<td width="52%"><a href="docs/ustaad/screens/narration.png"><img src="docs/ustaad/screens/narration.png" alt="Voice settings showing automatic narration, speed, voice provider and Test voice" /></a></td>
<td>
<strong>Set the pace</strong>
<p>Use <strong>Test voice</strong> to hear a sample. Choose 0.75×, 1×, 1.25× or 1.5×. Pause, resume, replay, mute or stop as you build. Speed is saved. Mute applies to this session.</p>
<p><strong>Automatic</strong> tries Sarvam first. If it is unavailable, you can choose a browser voice. Offline speech depends on a matching voice installed on the device.</p>
</td>
</tr>
</table>

**Talking back works separately.** Hold the microphone or tap to start and stop. Cancel a recording, or edit the transcript in the message or answer box before sending. Recordings can run from half a second to one minute.

<details>
<summary><strong>See the same lesson in हिन्दी and தமிழ்</strong> · what works without live AI</summary>

| [हिन्दी में शुरू करें](docs/ustaad/hi.md) | [தமிழில் தொடங்குங்கள்](docs/ustaad/ta.md) |
| --- | --- |
| ![Hindi lesson instructions in light mode while the online tutor is unavailable](docs/ustaad/screens/hindi.png) | ![Tamil lesson instructions in dark mode while the online tutor is unavailable](docs/ustaad/screens/tamil.png) |

These captures show the online tutor unavailable. [Compare the English version](docs/ustaad/screens/topic.png). Once loaded, the bundled interface, topic text, quizzes, wiring explanations and hints remain readable. You can change the language during a topic. Advanced Velxio menus have their own language coverage.

When a translation is missing, Ustaad protects technical terms, requests a translation and caches the result by topic, step, language and content version. English remains available if the request fails. [Narration](frontend/src/ustaad/services/narration.ts) skips code-like lines and keeps recent audio ready for replay.

</details>

## Inside a topic

**Beginner** puts the current action first. **Advanced** opens the full editing tools. Switch layouts, fit the board to the screen, resize or focus a panel, use fullscreen, open help or follow the sketch in Serial Monitor.

| Step | What moves you forward |
| --- | --- |
| Read or inspect | Acknowledge the explanation with **Got it**, or inspect the prepared circuit and confirm. |
| Wire | Connect the required pins. Supporting wires stay in place so you can concentrate on the new connections. |
| Code and run | Compile the sketch for the code task and start the simulation for the run task. |
| Answer | Submit the correct response, read the reasoning and finish the topic. |

### Three ways to practise wiring

| Mode | What you see | Help |
| --- | --- | --- |
| **Guided** | The next pair of pins, labels and an animated path | Unlimited hints |
| **Practice** | A checklist without pin highlights | Up to three hints |
| **Challenge** | A count of correct connections | Check the circuit to reveal details and hints. Assessments use this mode. |

Drawing a wire backwards is fine. **Reversing the LED changes the circuit.** Ustaad checks connected electrical paths, including breadboard rows and shared ground pins. It can flag reversed polarity, a missing resistor, a wrong pin, a short or a disconnected part.

Use **Undo**, **Redo** or **Delete wire** to repair a connection. **Reset circuit** restores the starter components, wires and sketch while keeping learning progress.

<details>
<summary><strong>When you get stuck</strong> · tutor actions and seven quiz formats</summary>

- **Explain simply** or **Why is this happening?** for a different explanation.
- **Show me where** to locate the relevant pins or code. **Check my circuit** to investigate a wiring problem.
- **Explain this code** for a selected block or the sketch. After a failed compile, ask about the error.
- **Give me a hint** for a smaller next step. Where available, reveal the solution after three hints for reduced step XP.
- Copy a reply, stop a request or retry it. After finishing, try **Give me a practice task**. Assessment help is limited to explanations after submission.

Quizzes include **multiple choice**, **true or false**, **fill in missing code**, **predict the output**, **find the mistake**, **identify a component** and **check a practical circuit**. A wrong attempt leads to a hint and retry. The answer explanation connects the result to the underlying concept.

| Answer feedback | Topic complete |
| --- | --- |
| ![Quiz feedback explains the anode and cathode and shows 10 XP earned](docs/ustaad/screens/answer.png) | ![A finished first topic with 50 XP and the next topic ready](docs/ustaad/screens/finish.png) |

</details>

## Concept Lab

[Open Concept Lab](https://sharvin.dev/concept-lab/) to change one variable at a time. Each of the **15 experiments** has a control, a visible result and an explanation. Reset the model to compare it with the starting point.

| What if I increase resistance? | Does a capacitor charge at a steady rate? |
| --- | --- |
| [![Changing resistance from 330 to 780 ohms reduces current from 9.1 to 3.8 milliamps, then the light brightens again](docs/ustaad/screens/resistance.gif)](docs/ustaad/screens/resistor.png) | [![Advancing charging time from one second to four seconds raises capacitor voltage from 3.16 to 4.91 volts](docs/ustaad/screens/capacitor.gif)](docs/ustaad/screens/lab.png) |
| At 5 V with a modelled 2 V LED drop, `(5 − 2) / 330` gives **9.1 mA**. At 780 Ω it falls to **3.8 mA**. | With a one-second time constant, voltage reaches **3.16 V** after one second and **4.91 V** after four. The last part of the climb is slower. |

<details>
<summary><strong>All 15 experiments</strong> · questions to try before moving a control</summary>

| Model | Predict the result |
| --- | --- |
| 01 · Resistor | If resistance doubles, what happens to current at the same voltage? |
| 02 · Capacitor | When does the voltage rise fastest? |
| 03 · Transistor | Can a small control signal switch a load? |
| 04 · Diode | What changes at the model’s forward threshold? |
| 05 · LED | How does current change the brightness? |
| 06 · Potentiometer | What voltage should you read halfway around the knob? |
| 07 · Switch and push button | Where does the current stop when the path opens? |
| 08 · PWM | What average voltage does a 50% duty cycle produce? |
| 09 · Light sensor | How does the reading change in the shade? |
| 10 · Servo | Which command points the shaft halfway through its travel? |
| 11 · Buzzer | What happens to the period if you double the frequency? |
| 12 · Voltage supply | How does a fixed 10 Ω load respond when the voltage changes? |
| 13 · Ground | What happens when the return path is disconnected? |
| 14 · Breadboard | Which holes share an electrical connection? |
| 15 · Microcontroller | What does changing an output from LOW to HIGH control? |

The models simplify real components to isolate one idea. Use the topic workspace to check wiring and code. [Explore the equations in the source](frontend/src/ustaad/pages/ConceptExperiment.tsx).

</details>

## Circuit Playground

[Start with a blank Uno or pick a starter](https://sharvin.dev/playground/). Each example opens as an editable project, separate from your topic work. Try changing the timing of a traffic light before writing your own.

[![Traffic light project in the simulator with a sketch, three lights and the Ask Ustaad panel](docs/ustaad/screens/traffic.png)](https://youtu.be/BlTQeTb_OBc?t=140)

<details>
<summary><strong>All 15 starter projects</strong> · choose one by what you want to change</summary>

| Current and input | Light and motion | Sensors and timing |
| --- | --- | --- |
| What a resistor does | PWM LED dimmer | Light sensor |
| Follow the current | Mix RGB colours | Automatic night light |
| A button as a switch | Servo position | Temperature monitor |
| Turn a potentiometer | Blinking LED | Ultrasonic distance |
| Push-button LED | Traffic light | Buzzer alarm |

</details>

### Try the code

**Topic 4 · Blink an LED.** Run this on the simulated Uno with the topic’s pin 13 circuit. Change both delays from `500` to `250`. One complete on/off cycle drops from one second to half a second.

```cpp
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}
```

<details>
<summary><strong>Topic 20 · Traffic light</strong> — predict the length of a cycle</summary>

The [Module 2 sketch](frontend/src/ustaad/lessons/level2.ts) pairs each output pin with a duration. What changes if you double the yellow light’s time?

```cpp
int pins[]  = {11, 10, 9};         // Red, yellow, green
int times[] = {3000, 1000, 2000};  // Milliseconds

void setup() {
  for (int i = 0; i < 3; i++) pinMode(pins[i], OUTPUT);
}

void loop() {
  for (int i = 0; i < 3; i++) {
    digitalWrite(pins[i], HIGH);
    delay(times[i]);
    digitalWrite(pins[i], LOW);
  }
}
```

**Check your prediction.** The original sequence takes 3 + 1 + 2 = **6 seconds**. Changing `times[1]` to `2000` makes it **7 seconds**. The red and green durations stay the same.

</details>

<details>
<summary><strong>Topic 50 · Smart home</strong> — trace two decisions in the capstone</summary>

This excerpt from the [final sketch](frontend/src/ustaad/lessons/level5.ts) controls a room light and represents fan speed with a blue LED.

```cpp
digitalWrite(ROOM, (motion && light < 30) ? HIGH : LOW);
int fan = constrain(map((int)t, 25, 35, 0, 255), 0, 255);
analogWrite(FAN, fan);
```

| Motion | Light reading | Temperature | Room light | Fan PWM |
| --- | ---: | ---: | --- | ---: |
| No | 15 | 25 °C | Off | 0 |
| Yes | 15 | 30 °C | On | 127 |
| Yes | 30 | 35 °C | Off | 255 |
| No | 60 | 40 °C | Off | 255 |

**Spot the boundary.** At exactly 30 the light stays off because the comparison is strictly less than 30. The fan responds independently to temperature.

</details>

### My Projects

[My Projects](https://sharvin.dev/projects/) keeps a thumbnail of each build. Create, search, sort, filter by board, open, rename, duplicate or delete projects. Duplicate a working circuit before an experiment, or take a copy with you using Velxio’s `.vlx` import and export. Imports have a 10 MB limit.

[![My Projects showing a saved traffic light, its circuit thumbnail and project controls](docs/ustaad/screens/projects.png)](https://sharvin.dev/projects/)

## From simulation to hardware

[Open simulator](https://sharvin.dev/editor/) gives you the full Velxio editor for independent work. Choose a board, place components, draw wires, edit multiple files, manage libraries, compile and run. Ask the simulator assistant about your open project. Inspect signals with Serial Monitor, the oscilloscope or logic tools where supported.

| Board | Compile an edited sketch | Upload by USB from Ustaad Pages |
| --- | --- | --- |
| Arduino Uno | AVR backend | Yes · HEX firmware |
| Arduino Nano | AVR backend | No |
| Arduino Mega | AVR backend | No |
| ESP32 | ESP32 backend | Yes · firmware images |

An exact match for a bundled Uno starter can use precompiled firmware without a compiler request. Edited sketches need the backend. Browser upload requires a supported desktop browser such as Chrome or Edge, HTTPS or localhost, a USB data connection and your permission to open the serial port. Check the selected board before uploading.

<details>
<summary><strong>Two more tools</strong> · examples and image conversion</summary>

- **Examples.** In the [full editor](https://sharvin.dev/editor/), choose **Help → Examples**. Search the [gallery](frontend/src/pages/ExamplesPage.tsx), inspect the wiring and open a supported build in the simulator. Board capabilities vary across the Velxio catalogue.
- **Image to code.** [Run locally](#run-it-locally) and open `/tools/image-to-code` on the Vite server. Drop or paste PNG, JPG, GIF, BMP, WebP or SVG art into the [OLED tool](frontend/src/pages/ImageToCodePage.tsx). Scale, centre, set the background, adjust threshold and dithering, invert or flip. Preview the 128×64 display and copy the C array as horizontal or vertical bytes in Arduino `PROGMEM` or raw format.

[Browser upload implementation](frontend/src/ustaad/components/Workspace/WebUpload.tsx) · [Simulator architecture](docs/ARCHITECTURE.md) · [Component guide](docs/components.md)

</details>

## Progress and certificates

[Achievements](https://sharvin.dev/achievements/) shows your current and longest streaks, weekly goal, module progress, badges, skill meters and dated XP history. Finishing a topic triggers a confetti celebration when motion is enabled.

| Study history | Certificate design preview |
| --- | --- |
| [![Achievements in light mode showing XP, streak and weekly study progress](docs/ustaad/screens/progress.png)](https://sharvin.dev/achievements/) | [![Sample Electronics Basics certificate with placeholders for the learner’s name, completion date and XP](docs/ustaad/screens/certificate-preview.png)](docs/ustaad/screens/certificate-preview.png) |

**Five module certificates and one course certificate.** Complete each module and its assessment for a named certificate. Finish all 50 topics to earn **Electronics Basics**. Check your profile name, then print the certificate or choose **Save as PDF** in the browser.

| Independent step | Step after revealing the solution | Correct quiz | Finished topic |
| ---: | ---: | ---: | ---: |
| **+5 XP** | **+2 XP** | **+10 XP** | **+20 XP** |

For example, Topic 1 earns **50 XP** with four independent steps, one correct quiz and the topic bonus. Each award is recorded once. Reopening a topic, refreshing, repeating a quiz or practising in Quick review keeps the original score.

<details>
<summary><strong>Six badges, ten skills and a weekly goal</strong></summary>

| Badge | Earn it by |
| --- | --- |
| First Spark | Completing your first step |
| First Circuit | Completing a wiring step |
| LED Master | Finishing Module 1 |
| Debug Detective | Finishing Topic 48 |
| Sensor Explorer | Finishing Module 4 |
| Arduino Architect | Completing all 50 topics |

Skill meters reflect completed work tagged with **LEDs, digital output, digital input, analog input, PWM, sound, sensors, motors, debugging** and **project planning**. Streaks count consecutive local study days with completed steps. Pick a goal of one to seven topics for each Monday–Sunday week.

[How achievements are calculated](frontend/src/ustaad/core/gamification.ts)

</details>

## Guest mode and Clerk accounts

**Sign in when you’re ready.** Language comes first. When Clerk authentication is enabled, the next screen offers **Sign in**, **Create account** and **Continue as guest**. Later, use the account control beside **Settings** in the sidebar or open **Settings → Profile**. You can finish a lesson without an account prompt.

| When you… | What Ustaad does |
| --- | --- |
| **Start as a guest** | Saves progress, preferences, lesson workspaces and personal projects in this browser’s IndexedDB. |
| **Sign in after studying** | Saves pending edits first. Imports guest work into your account and keeps the local guest copy. Repeat sign-ins avoid importing the same work twice. |
| **Use an existing account** | Combines earned events and study days, reconciles projects and lesson circuits, and preserves existing account preferences. A fresh account inherits the guest profile, weekly goal and preferences. |
| **Open another device** | Sign in to the same Clerk account to load synced work. Check that the first device has finished syncing before switching. |
| **Edit your details** | Open **Edit account profile** to update the name or email managed by Clerk. Sign out to return to the separate guest workspace. |

<details>
<summary><strong>What happens if two devices change the same account?</strong></summary>

Clerk handles identity. Ustaad’s account service verifies the session token and uses its stable user ID to find the saved data. Changing an email address on the same account keeps that identity.

```mermaid
flowchart LR
    G["Guest saves"] -->|Import once| L["Local account copy"]
    C["Clerk session"] -->|Verified identity| A["Account API"]
    L <-->|Sync revisions| A
    A <--> D[("SQLite")]
    A <-->|Same account| B["Second device"]
```

The browser syncs changes through `GET /api/account` and `PUT /api/account`. If another device has saved a newer revision, Ustaad reads it and reconciles the original, local and remote copies before retrying. XP events keep their unique keys. Projects match by ID and edit time, and topic workspaces by topic and save time. The app retries when it comes online or returns to the foreground.

[Sign-in flow](frontend/src/ustaad/components/AuthRoot.tsx) · [Sync](frontend/src/ustaad/services/accountSync.ts) · [Merge rules](frontend/src/ustaad/services/accountMerge.ts) · [Account API](deploy/instabox/app/accounts.py)

</details>

## Make it yours

[Settings](https://sharvin.dev/settings/) lets you replay onboarding without resetting progress. Skipping setup uses English, beginner guidance and text. Experience sets the initial wiring help, which you can change later.

| Setting | Controls |
| --- | --- |
| **Appearance** | **Match device** is the default. Choose Light or Dark to override it across the learning app, simulator and code editor. |
| **Reading and speech** | English, Hindi or Tamil, automatic narration, voice provider, speed and a voice sample. |
| **Workspace** | Default wiring help, separate topic and project layouts, and a code font from 12 to 20 px. |
| **Accessibility** | Follow device motion preferences or always reduce motion, a high-contrast focus ring, page text at 100%, 115% or 130%, and a keyboard shortcut reference. Workspace panels keep their own sizing. |
| **Learning** | Change your weekly goal, name, experience or learning preference. Check the AI service status and retry a connection. |

<details>
<summary><strong>Keyboard navigation, autosave and recovery</strong></summary>

Use <kbd>Tab</kbd> and <kbd>Shift</kbd> + <kbd>Tab</kbd> to move through controls. On a focused pin, press <kbd>Enter</kbd> or <kbd>Space</kbd> to start or finish a wire. Use <kbd>Ctrl</kbd> + <kbd>Z</kbd> to undo and <kbd>Ctrl</kbd> + <kbd>Y</kbd> or <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> to redo.

The workspace autosaves after a short pause, verifies writes and offers recovery after an interrupted edit. Check the save indicator for a retry or storage warning. Temporary memory mode lasts only until the tab closes.

**Settings → Your data** shows storage use and capacity where the browser reports them.

- Export **progress** before moving browser profiles. Import replaces current progress after saving a copy.
- Use a **full backup** for progress, projects and topic workspaces. Use a **.vlx** file for a single project.
- Run a saved-data check or export raw recovery data if something looks wrong. Back up work before using the erase controls.

</details>

## Run it locally

[![Ustaad checks on main](https://github.com/vtrsharvin-sj/Ustaad/actions/workflows/ustaad.yml/badge.svg?branch=main)](https://github.com/vtrsharvin-sj/Ustaad/actions/workflows/ustaad.yml)

Use **Node.js 24**, npm and Git. The guest course opens without a Python environment, account or paid AI key.

```bash
git clone https://github.com/vtrsharvin-sj/Ustaad.git
cd Ustaad/frontend
npm ci
npx vite
```

Open [localhost:5173](http://localhost:5173/) or the URL Vite prints. Choose a language and start Topic 1. Keep the same browser profile and port to return to the same guest workspace.

| To enable | Add |
| --- | --- |
| Live tutor, voice, translation, semantic search and open-answer evaluation | [Python 3.11+ API](docs/ustaad/setup.md) with `SARVAM_API_KEY` in `backend/.env` and available provider credit |
| Edited sketch compilation | Arduino CLI on the backend with the matching AVR or ESP32 core |
| Sign-in | `VITE_CLERK_PUBLISHABLE_KEY` on the frontend |
| Cross-device sync | [Account API](deploy/instabox/README.md) with `CLERK_ISSUER` and `CLERK_AUTHORIZED_PARTIES` matching the Clerk application and origins |

> [!IMPORTANT]
> Keep secrets out of `VITE_*` variables. Vite exposes them to the browser. Local Vite forwards `/api` to `127.0.0.1:8001` by default. The local Velxio backend serves the tutor and compiler. Account sync needs the separate deployment API and a matching `VITE_API_BASE` ending in `/api`.

<details>
<summary><strong>Try the speech API</strong> · generate one Tamil sentence locally</summary>

After starting the [optional backend](docs/ustaad/setup.md), check configuration. The health route does not spend credits or verify a live provider call.

```bash
curl -fsS http://127.0.0.1:8001/api/ustaad/health
```

With the server key configured, the next request uses Sarvam credits and writes a WAV file. The sentence means “Let’s build our first circuit together.”

```bash
curl -fsS http://127.0.0.1:8001/api/ustaad/tts \
  -H 'Content-Type: application/json' \
  -d '{"lang":"ta-IN","text":"நம் முதல் மின்சுற்றைச் சேர்ந்து உருவாக்கலாம்."}' \
  -o ustaad-ta.wav
```

</details>

<details>
<summary><strong>Check a change and build for GitHub Pages</strong></summary>

From the repository root, verify the documentation, type-check the frontend, run the Ustaad suite and build the browser bundle.

```bash
node scripts/check-ustaad-docs.mjs
cd frontend
npm run tsc
npm run test:ustaad
npx vite build
```

For the project’s Pages layout, install Arduino CLI and the AVR core first. From `frontend/` run the following.

```bash
npm run prepare:pages
npm run build:pages
```

The [Pages build](frontend/scripts/build-pages.mjs) packages starter firmware and route entry points. Review the custom domain, Cloudflare Web Analytics and public configuration before publishing a fork. Publish `frontend/dist/` and host the FastAPI services separately over HTTPS.

[Setup and troubleshooting](docs/ustaad/setup.md) · [Deployment notes](deploy/instabox/README.md) · [CI workflow](.github/workflows/ustaad.yml)

</details>

## How Ustaad fits together

The browser owns the lesson flow. It checks a learner’s action against the current step, records earned progress locally and updates the workspace. Network services join that flow for specific requests.

| I want to change… | Start in |
| --- | --- |
| A topic, starter circuit or module assessment | [Lessons](frontend/src/ustaad/lessons/) · [Course map](docs/ustaad/course.md) |
| Step completion, wiring rules, quizzes or XP | [Course logic](frontend/src/ustaad/core/) · [Tests](frontend/src/__tests__/ustaad/) |
| A screen, tutor control or language string | [Pages](frontend/src/ustaad/pages/) · [Components](frontend/src/ustaad/components/) · [Languages](frontend/src/ustaad/i18n/) |
| Browser saves, project files, narration or account sync | [Services](frontend/src/ustaad/services/) · [Data flow](docs/ustaad-architecture.md) |
| An AI request, compiler service or account route | [Sarvam routes](backend/app/api/routes/ustaad.py) · [Deployment API](deploy/instabox/app/) |

## Contribute

Found a confusing explanation? Include the **module, topic, step and language** in an [issue](https://github.com/vtrsharvin-sj/Ustaad/issues). For wiring, add the two pins you connected and the feedback you expected. A small translation fix or a clearer diagram can help every learner who reaches that step.

[Contributing](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md) · [Documentation index](docs/README.md) · [Guided demo](docs/ustaad-demo-guide.md)

### Credits and licence

[Sharvin](https://github.com/vtrsharvin-sj) built Ustaad for the Sarvam Year-End Hackathon, using **Kiro** for planning and specifications and **Codex** for implementation, debugging and testing. **Sarvam AI** powers the language and tutor features.

The editor and simulator build on **[Velxio](README.velxio.md) by David Montero Crespo**, with open-source projects including [wokwi-elements](https://github.com/wokwi/wokwi-elements), [avr8js](https://github.com/wokwi/avr8js) and [rp2040js](https://github.com/wokwi/rp2040js).

[About & Credits](https://sharvin.dev/about/) · [Third-party notices](docs/THIRD_PARTY.md) · [GNU AGPL v3](LICENSE)

---

<p align="center"><strong>What would you build if you could ask for help in your own language?</strong><br><br>
<a href="https://sharvin.dev/">Start Topic 1</a>　·　<a href="https://sharvin.dev/playground/">Try a project</a>　·　<a href="#ustaad">Back to top ↑</a></p>

