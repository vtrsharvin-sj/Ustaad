# Ustaad fifty-topic verification matrix

Task 17.10. Each cell is the result of an automated check. `n/a` means the check does not apply to that topic (reason in the notes); `not run` means no result was recorded.

- Unit checks: `src/__tests__/ustaad/topic-matrix.test.ts` (module mapping, titles in en/hi/ta, routing, step sequence, board, registered components, initial circuit, starter code, layout kind, objectives, wiring validation, quiz availability, completion XP and idempotence, bundled Hindi and Tamil).
- Browser checks: `e2e-ustaad/topic-matrix.mjs` (workspace load with board, parts and code; the real build through `/api/compile/start` and its job result; the simulator running; resume at the saved step after a reload; switching to Hindi and Tamil mid-topic).

## Unit checks

| Topic | Title | module | title | routing | steps | board | components | initialCircuit | starterCode | layoutKind | objectives | wiring | quiz | completionXp | languages |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| l1 | What is an LED? | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l2 | Wire LED to 5V | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l3 | Arduino: setup() and loop() | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l4 | Blink an LED | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l5 | Variables and Data Types | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l6 | for Loops | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l7 | Functions | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l8 | analogWrite — Fade LED | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l9 | Serial Monitor | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l10 | Module 1 Review | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l11 | Push Button Basics | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l12 | digitalRead + INPUT_PULLUP | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l13 | Edge Detection | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l14 | Toggle — Press Once On, Again Off | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l15 | millis() — Non-Blocking Timing | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l16 | Arrays — Multiple LEDs | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l17 | while Loops | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l18 | State Machines | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l19 | Potentiometer | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l20 | Module 2 Review — Traffic Light | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l21 | Passive Buzzer + tone() | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l22 | Play a Melody | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l23 | Button + Buzzer | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l24 | Potentiometer + analogRead() | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l25 | Fade an LED with PWM | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l26 | Knob-controlled Dimmer | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l27 | Theremin: Knob Sets the Pitch | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l28 | RGB LED Colour Mixing | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l29 | Servo Motor Sweep | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l30 | Knob-controlled Servo | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l31 | Arduino Nano Intro | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l32 | Temperature Sensor (NTC Thermistor) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l33 | Temperature Alarm | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l34 | Light Sensor (LDR) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l35 | Automatic Night Light | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l36 | Fan Controller (Temperature → PWM) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l37 | Ultrasonic Distance (HC-SR04) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l38 | Parking Sensor | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l39 | Motion Alarm (PIR) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l40 | Weather Station (DHT22) | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l41 | Plan the Doorbell | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l42 | Build the Doorbell | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l43 | Upload to Real Arduino | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l44 | Meet the Arduino Mega | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l45 | Traffic Light Controller | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l46 | Meet the ESP32 | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l47 | ESP32 Touch-free Button | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l48 | Learn from Mistakes: Debugging | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |
| l49 | Capstone Part 1: Smart Home Plan | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| l50 | Capstone Part 2: Smart Home Build | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | n/a | pass | pass | pass |

## Browser checks

| Topic | load | compile | simulate | resume | language | Notes |
|---|---|---|---|---|---|---|
| l1 | pass | pass | pass | pass | pass |  |
| l2 | pass | pass | pass | pass | pass |  |
| l3 | pass | pass | pass | pass | pass |  |
| l4 | pass | pass | pass | pass | pass |  |
| l5 | pass | pass | pass | pass | pass |  |
| l6 | pass | pass | pass | pass | pass |  |
| l7 | pass | pass | pass | pass | pass |  |
| l8 | pass | pass | pass | pass | pass |  |
| l9 | pass | pass | pass | pass | pass |  |
| l10 | pass | pass | pass | pass | pass |  |
| l11 | pass | pass | pass | pass | pass |  |
| l12 | pass | pass | pass | pass | pass |  |
| l13 | pass | pass | pass | pass | pass |  |
| l14 | pass | pass | pass | pass | pass |  |
| l15 | pass | pass | pass | pass | pass |  |
| l16 | pass | pass | pass | pass | pass |  |
| l17 | pass | pass | pass | pass | pass |  |
| l18 | pass | pass | pass | pass | pass |  |
| l19 | pass | pass | pass | pass | pass |  |
| l20 | pass | pass | pass | pass | pass |  |
| l21 | pass | pass | pass | pass | pass |  |
| l22 | pass | pass | pass | pass | pass |  |
| l23 | pass | pass | pass | pass | pass |  |
| l24 | pass | pass | pass | pass | pass |  |
| l25 | pass | pass | pass | pass | pass |  |
| l26 | pass | pass | pass | pass | pass |  |
| l27 | pass | pass | pass | pass | pass |  |
| l28 | pass | pass | pass | pass | pass |  |
| l29 | pass | pass | pass | pass | pass |  |
| l30 | pass | pass | pass | pass | pass |  |
| l31 | pass | pass | pass | pass | pass |  |
| l32 | pass | pass | pass | pass | pass |  |
| l33 | pass | pass | pass | pass | pass |  |
| l34 | pass | pass | pass | pass | pass |  |
| l35 | pass | pass | pass | pass | pass |  |
| l36 | pass | pass | pass | pass | pass |  |
| l37 | pass | pass | pass | pass | pass |  |
| l38 | pass | pass | pass | pass | pass |  |
| l39 | pass | pass | pass | pass | pass |  |
| l40 | pass | pass | pass | pass | pass |  |
| l41 | pass | pass | pass | pass | pass |  |
| l42 | pass | pass | pass | pass | pass |  |
| l43 | pass | pass | pass | pass | pass |  |
| l44 | pass | pass | pass | pass | pass |  |
| l45 | pass | pass | pass | pass | pass |  |
| l46 | pass | pass | pass | pass | pass |  |
| l47 | pass | pass | pass | pass | pass |  |
| l48 | pass | pass | n/a | pass | pass | starter sketch has deliberate bugs: the compile error is the expected result; simulation not applicable |
| l49 | pass | pass | pass | pass | pass |  |
| l50 | pass | pass | pass | pass | pass |  |

## Not applicable, with reasons

- l1 wiring: no wire step with required connections
- l3 wiring: no wire step with required connections
- l5 wiring: no wire step with required connections
- l6 wiring: no wire step with required connections
- l7 wiring: no wire step with required connections
- l9 wiring: no wire step with required connections
- l13 wiring: no wire step with required connections
- l14 wiring: no wire step with required connections
- l15 wiring: no wire step with required connections
- l16 wiring: no wire step with required connections
- l17 wiring: no wire step with required connections
- l18 wiring: no wire step with required connections
- l22 wiring: no wire step with required connections
- l31 wiring: no wire step with required connections
- l41 wiring: no wire step with required connections
- l43 wiring: no wire step with required connections
- l48 wiring: no wire step with required connections
- l50 wiring: no wire step with required connections

## Totals

pass 931, fail 0, n/a 19, not run 0 (cells across both tables)
