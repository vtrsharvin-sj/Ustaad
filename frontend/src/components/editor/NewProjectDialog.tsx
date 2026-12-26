/**
 * NewProjectDialog — starter-template picker.
 *
 * Shown (a) on a pristine `/editor` visit (over an emptied canvas), and
 * (b) from the "New workspace" button / File menu entry. Offers a blank
 * workspace plus a ready-to-run Blink starter per board family — Arduino,
 * ESP32 (one card per chip generation, XIAO variant preferred), M5Stack
 * (overlay-registered all-in-ones, listed ahead of STM32), STM32, Raspberry
 * Pi — each card carrying the same circuit thumbnail the examples gallery
 * uses (/examples-thumbs/<id>.webp, CircuitPreview fallback).
 *
 * Selecting a board loads its gallery Blink example when one exists (full
 * wiring: 220Ω resistor + LED); boards without one get a fresh board whose
 * default sketch blinks the on-board LED. Pro-gated boards (STM32 + QEMU
 * Raspberry Pi) carry the same PRO pill as the component picker and go
 * through the same board-gate seam ('add' action) before anything is created.
 */
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { BoardKind } from '../../types/board';
import { BOARD_KIND_LABELS, isStm32BoardKind } from '../../types/board';
import { blockedByBoardGate, isProBoardKind } from '../../lib/proBoardGate';
import {
  listProBoards,
  subscribeProBoards,
  getProBoardsVersion,
  type ProBoardDef,
} from '../../lib/proBoardRegistry';
import { useSimulatorStore, DEFAULT_BOARD_POSITION } from '../../store/useSimulatorStore';
import { useProjectStore } from '../../store/useProjectStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useOscilloscopeStore } from '../../store/useOscilloscopeStore';
import { showEditorAddress } from '../../utils/editorAddress';
import { loadExample } from '../../utils/loadExample';
import type { ExampleProject } from '../../data/examples';
import { ExampleThumbnail } from '../examples/ExampleThumbnail';
import { trackSelectBoard } from '../../utils/analytics';
import './NewProjectDialog.css';

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Card blurbs (same voice as the component picker's board descriptions). */
const BOARD_BLURBS: Record<string, string> = {
  'arduino-uno': '8-bit AVR, 32KB flash, 14 digital I/O',
  'arduino-mega': '8-bit AVR, 256KB flash, 54 digital I/O',
  'arduino-nano': '8-bit AVR, 32KB flash, breadboard-size Uno',
  'arduino-nano-esp32': 'ESP32-S3 in the Nano footprint, WiFi+BT (QEMU)',
  esp32: 'Xtensa LX6 dual-core, WiFi+BT, 34 GPIO (QEMU)',
  'esp32-cam': 'ESP32 + OV2640 camera, streams to LCD (QEMU)',
  'xiao-esp32-s3': 'Seeed XIAO tiny form, 8MB flash+PSRAM (QEMU)',
  'xiao-esp32-c3': 'Seeed XIAO ESP32-C3 mini board (QEMU)',
  'stm32-bluepill': 'STM32F103C8 Cortex-M3, 64KB flash, 37 GPIO',
  'stm32-blackpill': 'STM32F411CE Cortex-M4, 512KB flash, 36 GPIO',
  'stm32-bluepill-f103cb': 'STM32F103CB Cortex-M3, 128KB flash, 37 GPIO',
  'stm32-blackpill-f401': 'STM32F401CE Cortex-M4, 512KB flash, 36 GPIO',
  'stm32-f4-discovery': 'STM32F407VG Cortex-M4, 1MB flash, 4 onboard LEDs',
  'stm32-olimex-h405': 'Olimex STM32-H405, F405RG Cortex-M4, 1MB flash',
  'stm32-netduino-plus2': 'Netduino Plus 2, STM32F405 Cortex-M4, 1MB flash',
  'stm32-netduino2': 'Netduino 2, STM32F205 Cortex-M3, 1MB flash',
  'raspberry-pi-pico': 'RP2040 dual-core Cortex-M0+',
  'raspberry-pi-3': 'ARM64 Cortex-A53 quad-core, Linux/Python (QEMU)',
  'raspberry-pi-4': 'ARM64 Cortex-A72 quad-core, Linux/Python (QEMU)',
  'raspberry-pi-5': 'ARM64 Cortex-A76 quad-core + RP1 I/O, Linux/Python (QEMU)',
};

const STM32_BOARDS: BoardKind[] = [
  'stm32-bluepill',
  'stm32-blackpill',
  'stm32-bluepill-f103cb',
  'stm32-blackpill-f401',
  'stm32-f4-discovery',
  'stm32-olimex-h405',
  'stm32-netduino-plus2',
  'stm32-netduino2',
];

/**
 * Starter-card thumbnail: reuse the gallery's convention-based thumbs
 * (/examples-thumbs/<id>.webp, CircuitPreview SVG fallback). Kinds with a
 * Blink example use that example's thumb; the rest use a captured
 * `starter-<kind>` shot living in the same folder.
 */
function thumbStubFor(kind: string, label: string): ExampleProject {
  return {
    id: PREFERRED_BLINK_EXAMPLE[kind] ?? `starter-${kind}`,
    title: label,
    description: '',
    category: 'basics',
    difficulty: 'beginner',
    boardType: kind,
    code: '',
    components: [],
    wires: [],
  };
}

/**
 * Empty the whole workspace: boards, components, wires, current project and
 * every editor file group. Removing the LAST board leaves the editor's
 * files/activeFileId mirror pointing at the deleted group (removeBoard only
 * re-points when another board remains), so Monaco kept showing the dead
 * sketch — pointing the editor at a nonexistent group blanks it.
 */
export function clearWorkspaceForStarter(): void {
  // currentProject FIRST — same auto-save hazard loadExample documents:
  // mutating the stores while a saved project is still "current" lets the
  // debounced PUT overwrite that project with the emptied content.
  useProjectStore.getState().clearCurrentProject();
  const sim = useSimulatorStore.getState();
  sim.boards.forEach((b) => sim.stopBoard(b.id));
  sim.boards.map((b) => b.id).forEach((id) => sim.removeBoard(id));
  sim.setComponents([]);
  sim.setWires([]);
  // An empty canvas has nothing for the old scope channels to watch
  // (velxio/velxio-prod#119).
  useOscilloscopeStore.getState().resetChannels();
  const editor = useEditorStore.getState();
  Object.keys(editor.fileGroups).forEach((g) => editor.deleteFileGroup(g));
  editor.setActiveGroup('');
}

// =============================================================================
// USTAAD — 50-lesson sequential learning platform
// Each lesson has numbered steps the learner walks through one by one.
// The lesson picker replaces Velxio's board picker entirely.
// clearWorkspaceForStarter() above preserved for EditorPage compatibility.
// =============================================================================

// ── Lesson data model ─────────────────────────────────────────────────────

export interface LessonStep {
  type: 'explain' | 'wire' | 'code' | 'run' | 'quiz';
  heading: string;    // step title shown in the AI panel
  content: string;    // text the AI reads aloud and shows
}

export interface UstaadLesson {
  id: string;
  num: number;
  title: string;
  tagline: string;    // one-line description shown in the picker
  level: 1 | 2 | 3 | 4 | 5;
  steps: LessonStep[];
  code: string;       // starter sketch loaded into Monaco
  components: Array<{ type: string; id: string; x: number; y: number; properties: Record<string, unknown> }>;
  wires: Array<{ id: string; start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string }; color: string; waypoints: { x: number; y: number }[] }>;
}

// ── Parts ─────────────────────────────────────────────────────────────────
const UNO  = { type:'wokwi-arduino-uno', id:'arduino-uno', x:0,   y:0,   properties:{} };
const R220 = { type:'wokwi-resistor',    id:'r1',          x:320, y:100, properties:{value:'220'} };
const LED  = { type:'wokwi-led',         id:'led1',        x:430, y:80,  properties:{color:'red'} };
const BTN  = { type:'wokwi-pushbutton',  id:'btn1',        x:290, y:70,  properties:{} };
const BUZ  = { type:'wokwi-buzzer',      id:'buz1',        x:300, y:80,  properties:{} };

// ── 50 lessons ────────────────────────────────────────────────────────────
export const LESSONS: UstaadLesson[] = [

// ═══════ LEVEL 1: First Circuit ═══════════════════════════════════════════

{
  id:'l1', num:1, level:1,
  title:'What is an LED?',
  tagline:'Learn what an LED is, how it works, and place one on the canvas.',
  steps:[
    { type:'explain', heading:'What is an LED?',
      content:'An LED stands for Light Emitting Diode. It is a small electronic component that glows when electricity flows through it.\n\nAn LED has two legs:\n• The ANODE (A) — longer leg, positive (+). Connect this toward power.\n• The CATHODE (C) — shorter leg, negative (−). Connect this toward GND.\n\nCurrent must flow from A to C. If you reverse it, the LED will NOT light up.' },
    { type:'explain', heading:'Why do you need a resistor?',
      content:'Without a resistor, too much current flows through the LED and it burns out instantly — sometimes in less than a second!\n\nA 220-ohm resistor limits the current to a safe amount (about 14 milliamps at 5V). The resistor can go on either side of the LED — before the anode or after the cathode — both work.' },
    { type:'wire', heading:'Place the parts on the canvas',
      content:'Look at the Velxio canvas on the left. You can see three parts already placed:\n• Arduino Uno — the brain\n• 220Ω Resistor — protects the LED\n• Red LED — will light up when wired correctly\n\nNotice the LED pins A (anode) and C (cathode). Your job next is to wire them.' },
    { type:'quiz', heading:'Quick check',
      content:'Before we wire: which leg of the LED is the anode?\nA) The shorter leg\nB) The longer leg\n\nType your answer below.' },
  ],
  code:'// Lesson 1 — no code yet, just explore the parts\nvoid setup() {}\nvoid loop() {}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l2', num:2, level:1,
  title:'Wire an LED to 5V',
  tagline:'Connect the full circuit: 5V → resistor → LED → GND. Watch it light up.',
  steps:[
    { type:'explain', heading:'The circuit path',
      content:'Every circuit needs a complete loop for electricity to flow. For our LED:\n\n5V (power) → 220Ω Resistor → LED Anode (A) → LED Cathode (C) → GND\n\nIn Velxio, pins are labelled. Click a pin to start a wire, then click the destination pin to finish it.' },
    { type:'wire', heading:'Wire the circuit now',
      content:'Wire these connections in order:\n1. Arduino 5V → Resistor leg 1 (r1:1)\n2. Resistor leg 2 (r1:2) → LED Anode (led1:A)\n3. LED Cathode (led1:C) → Arduino GND\n\nThen press ▶ Run at the top. The LED should light up!' },
    { type:'run', heading:'Press Run and observe',
      content:'Press the ▶ Run button in the Velxio toolbar.\n\nIf the LED lights up — perfect! You built your first circuit.\n\nIf the LED does NOT light up:\n• Check you wired A not C toward power\n• Check all three wires are connected\n• Click a wire to delete it and try again' },
    { type:'quiz', heading:'What did you observe?',
      content:'Answer: What would happen if you removed the resistor and connected the LED directly between 5V and GND?' },
  ],
  code:'// No code — the LED lights from 5V power alone\nvoid setup() {}\nvoid loop() {}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l3', num:3, level:1,
  title:'What is Arduino? setup() and loop()',
  tagline:'Learn the two functions every Arduino sketch must have.',
  steps:[
    { type:'explain', heading:'What is Arduino?',
      content:'Arduino is a small computer on a circuit board. It runs programs written in C++. You write code in the editor on the left, then press ▶ Run to compile and simulate it.\n\nThe Arduino Uno has:\n• 14 digital pins (0–13) — can be HIGH (5V) or LOW (0V)\n• Analog pins A0–A5 — read voltages\n• 5V and GND power pins' },
    { type:'explain', heading:'setup() and loop()',
      content:'Every Arduino sketch has EXACTLY two functions:\n\nvoid setup() {\n  // Runs ONCE when the board powers on\n  // Use it to configure pins\n}\n\nvoid loop() {\n  // Runs FOREVER, over and over\n  // Put your main logic here\n}' },
    { type:'code', heading:'Try it — open the Serial Monitor',
      content:'Look at the code on the left. It has Serial.begin(9600) in setup() and Serial.println("hello") in loop().\n\nPress ▶ Run, then open the Serial Monitor (bottom of the screen). You should see "hello" printing every 500ms.' },
    { type:'quiz', heading:'Quick check',
      content:'What is the difference between setup() and loop()? Type your answer.' },
  ],
  code:'void setup() {\n  Serial.begin(9600);\n  Serial.println("setup done");\n}\nvoid loop() {\n  Serial.println("hello");\n  delay(500);\n}',
  components:[UNO],
  wires:[],
},

{
  id:'l4', num:4, level:1,
  title:'Blink an LED with Arduino',
  tagline:'Write your first sketch: make the LED blink using digitalWrite and delay.',
  steps:[
    { type:'explain', heading:'Three new functions',
      content:'To blink an LED from code, you need three functions:\n\n• pinMode(pin, OUTPUT) — tells Arduino that pin 13 will SEND a signal\n• digitalWrite(pin, HIGH) — sets pin 13 to 5V (LED on)\n• digitalWrite(pin, LOW) — sets pin 13 to 0V (LED off)\n• delay(milliseconds) — pauses the program (1000ms = 1 second)' },
    { type:'wire', heading:'Wire pin 13 to the LED',
      content:'First, wire the circuit:\n1. Arduino pin 13 → Resistor leg 1 (r1:1)\n2. Resistor leg 2 (r1:2) → LED Anode (led1:A)\n3. LED Cathode (led1:C) → Arduino GND\n\nPin 13 is on the right side of the Arduino board.' },
    { type:'code', heading:'Read and run the code',
      content:'Look at the code — it blinks the LED every 500ms.\n\nPress ▶ Run. You should see the LED blinking.\n\nNow change both delay(500) values to delay(250). Press Run again. The LED blinks TWICE as fast!' },
    { type:'run', heading:'Experiment',
      content:'Try these changes and press Run each time:\n• delay(100) — fast flicker\n• delay(2000) — slow pulse\n• delay(50) — very fast\n\nNotice: the number is milliseconds. 1000 = 1 second.' },
    { type:'quiz', heading:'What happens when you make delay smaller?',
      content:'Answer: What happens to the blinking speed if you make the delay value smaller?' },
  ],
  code:'// Blink LED on pin 13\n// Task: change both delay values from 500 to 250\nconst int LED_PIN = 13;\nvoid setup() {\n  pinMode(LED_PIN, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(LED_PIN, HIGH);  // LED on\n  delay(500);                   // change this\n  digitalWrite(LED_PIN, LOW);   // LED off\n  delay(500);                   // and this\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l5', num:5, level:1,
  title:'Variables and if/else',
  tagline:'Store values in variables. Make decisions with if and else.',
  steps:[
    { type:'explain', heading:'Variables',
      content:'A variable stores a value with a name.\n\nint count = 0;     // whole number\nfloat pi = 3.14;   // decimal number\nbool isOn = false; // true or false\n\nYou can change the value: count = count + 1; (or count++;)' },
    { type:'explain', heading:'if / else',
      content:'if lets the sketch choose what to do:\n\nif (count > 5) {\n  // runs when count is more than 5\n} else {\n  // runs when count is 5 or less\n}\n\nComparison operators: == (equal), != (not equal), > < >= <=' },
    { type:'code', heading:'Run the code',
      content:'The sketch counts loop iterations. When count > 5, the LED blinks fast. Otherwise it blinks slow.\n\nPress Run and watch the LED change speed after 5 blinks.' },
    { type:'quiz', heading:'What does == mean?',
      content:'Answer: What is the difference between = and == in C++?' },
  ],
  code:'int count = 0;\nconst int LED = 13;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  count++;\n  Serial.println(count);\n  if (count > 5) {\n    digitalWrite(LED, HIGH); delay(100);\n    digitalWrite(LED, LOW);  delay(100);\n  } else {\n    digitalWrite(LED, HIGH); delay(500);\n    digitalWrite(LED, LOW);  delay(500);\n  }\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l6', num:6, level:1,
  title:'for Loops',
  tagline:'Repeat code a fixed number of times with a for loop.',
  steps:[
    { type:'explain', heading:'for loops',
      content:'A for loop repeats a block of code a set number of times:\n\nfor (int i = 0; i < 5; i++) {\n  // runs 5 times: i = 0, 1, 2, 3, 4\n}\n\nThree parts:\n1. int i = 0 — start value\n2. i < 5 — keep going while this is true\n3. i++ — add 1 each time' },
    { type:'code', heading:'Flash 5 times fast then pause',
      content:'The code flashes the LED 5 times quickly, then pauses 1 second.\n\nPress Run. Watch the pattern.\n\nTry changing 5 to 3, or the delays to 50ms.' },
    { type:'quiz', heading:'How many times does it run?',
      content:'Answer: How many times does the loop body run if the condition is i < 10?' },
  ],
  code:'const int LED = 13;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  for (int i = 0; i < 5; i++) {\n    digitalWrite(LED, HIGH); delay(100);\n    digitalWrite(LED, LOW);  delay(100);\n  }\n  delay(1000); // pause before next burst\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l7', num:7, level:1,
  title:'Functions — Write Your Own',
  tagline:'Avoid repeating code by writing a reusable flash() function.',
  steps:[
    { type:'explain', heading:'What is a function?',
      content:'A function is a named block of code you can call by name as many times as you want.\n\nvoid flash(int times) {\n  for (int i = 0; i < times; i++) {\n    digitalWrite(13, HIGH); delay(100);\n    digitalWrite(13, LOW);  delay(100);\n  }\n}\n\nCall it: flash(3);  // flashes 3 times\n         flash(7);  // flashes 7 times' },
    { type:'code', heading:'Call flash() with different numbers',
      content:'The code calls flash(2), then flash(5), then flash(1).\n\nPress Run. Watch the different patterns.\n\nTry adding flash(10); and see what happens.' },
    { type:'quiz', heading:'Why use functions?',
      content:'Answer: What is one advantage of putting code inside a function instead of copying it each time?' },
  ],
  code:'const int LED = 13;\nvoid flash(int n) {\n  for (int i = 0; i < n; i++) {\n    digitalWrite(LED, HIGH); delay(150);\n    digitalWrite(LED, LOW);  delay(150);\n  }\n}\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  flash(2); delay(500);\n  flash(5); delay(500);\n  flash(1); delay(500);\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l8', num:8, level:1,
  title:'analogWrite — Fade the LED',
  tagline:'Use PWM to fade the LED from off to full brightness.',
  steps:[
    { type:'explain', heading:'analogWrite and PWM',
      content:'analogWrite() generates a PWM signal — it switches the pin on and off very fast to simulate different brightness levels.\n\n• Only works on PWM pins: 3, 5, 6, 9, 10, 11\n• Value range: 0 (off) to 255 (full brightness)\n\nanalogWrite(9, 0);    // off\nanalogWrite(9, 128);  // 50% brightness\nanalogWrite(9, 255);  // full brightness' },
    { type:'wire', heading:'Move LED to pin 9',
      content:'For this lesson, wire pin 9 (not 13) to the LED:\n1. Arduino pin 9 → Resistor leg 1\n2. Resistor leg 2 → LED Anode (A)\n3. LED Cathode (C) → Arduino GND\n\nPin 9 is a PWM pin (marked with ~ on the board).' },
    { type:'code', heading:'Watch the fade',
      content:'Press Run. The LED fades from off → full → off in a smooth loop.\n\nThe for loops go 0→255 and 255→0, calling analogWrite each step.' },
    { type:'quiz', heading:'What is the max analogWrite value?',
      content:'Answer: What is the maximum value you can pass to analogWrite()?' },
  ],
  code:'const int LED = 9; // must use a PWM pin\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  for (int i = 0; i <= 255; i++) { analogWrite(LED, i); delay(8); }\n  for (int i = 255; i >= 0; i--) { analogWrite(LED, i); delay(8); }\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l9', num:9, level:1,
  title:'Serial Monitor',
  tagline:'Print messages to your computer while the sketch runs.',
  steps:[
    { type:'explain', heading:'Serial communication',
      content:'Serial lets the Arduino send messages to your computer while the sketch runs.\n\nSetup:  Serial.begin(9600)  // in setup() — 9600 baud\nSend:   Serial.println(value)  // sends value + newline\n        Serial.print(value)    // sends value, no newline\n\nOpen the Serial Monitor in Velxio (bottom panel) to see the output.' },
    { type:'code', heading:'Print LED state',
      content:'The code prints "LED ON" and "LED OFF" while blinking.\n\nPress Run, then scroll down to open the Serial Monitor. You should see the messages printing.\n\nSerial is essential for debugging — when something goes wrong, print values to understand what your code is doing.' },
    { type:'quiz', heading:'What baud rate?',
      content:'Answer: What baud rate number goes in Serial.begin() to match the standard Serial Monitor setting?' },
  ],
  code:'const int LED = 13;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  Serial.println("LED ON");\n  delay(500);\n  digitalWrite(LED, LOW);\n  Serial.println("LED OFF");\n  delay(500);\n}',
  components:[UNO, R220, LED],
  wires:[],
},

{
  id:'l10', num:10, level:1,
  title:'Level 1 Review — Build from Memory',
  tagline:'Build the LED blink circuit from scratch. No hints.',
  steps:[
    { type:'explain', heading:'Time to test yourself',
      content:'You have finished Level 1. Now build the full LED blink circuit from memory — no looking at previous lessons.\n\nYou need:\n• Arduino Uno\n• 220Ω resistor\n• Red LED\n\nTarget circuit: pin 13 → resistor → LED anode → LED cathode → GND\nTarget sketch: blink at 250ms (twice as fast as the default)' },
    { type:'wire', heading:'Wire it from memory',
      content:'Start with the empty canvas. Wire the full circuit:\n1. pin 13 → r1:1\n2. r1:2 → led1:A\n3. led1:C → GND\n\nThen write the full sketch in the code editor.' },
    { type:'code', heading:'Write the sketch from memory',
      content:'Write it yourself — no copy-paste:\n1. Set up pin 13 as OUTPUT in setup()\n2. In loop(): HIGH, delay(250), LOW, delay(250)\n\nPress Run. The LED should blink 2× per second.' },
    { type:'quiz', heading:'Explain it',
      content:'Answer in your own words: why does the LED need a resistor?' },
  ],
  code:'// Write the sketch from memory!\nvoid setup() {\n  // set pin 13 as output\n}\nvoid loop() {\n  // blink the LED\n}',
  components:[UNO, R220, LED],
  wires:[],
},

// ═══════ LEVEL 2: Push Button ═════════════════════════════════════════════

{
  id:'l11', num:11, level:2,
  title:'What is a Push Button?',
  tagline:'Learn how a button works and place one on the canvas.',
  steps:[
    { type:'explain', heading:'How a push button works',
      content:'A push button connects two pins when pressed and disconnects them when released.\n\nIn Velxio, the button has 4 pins. Opposite pairs (1&2, 3&4) are always connected. Only the bridge between pairs opens/closes when you press.\n\nTypical wiring: one side to power or Arduino pin, other side to GND.' },
    { type:'explain', heading:'INPUT_PULLUP — the easy way',
      content:'The Arduino has a built-in pull-up resistor on every digital pin.\n\npinMode(2, INPUT_PULLUP);\n\nWith INPUT_PULLUP:\n• Button NOT pressed → pin reads HIGH\n• Button pressed (connected to GND) → pin reads LOW\n\nThis is inverted logic! Pressed = LOW, Released = HIGH.\nNo external resistor needed — just button to pin and GND.' },
    { type:'wire', heading:'Wire the button',
      content:'Wire this circuit:\n1. Button pin 1 → Arduino pin 2\n2. Button pin 2 → Arduino GND\n3. LED Anode (A) → 220Ω Resistor\n4. Resistor → Arduino pin 13\n5. LED Cathode (C) → Arduino GND\n\nThe button controls the LED through code.' },
    { type:'quiz', heading:'Inverted logic check',
      content:'Answer: With INPUT_PULLUP, what does digitalRead() return when the button IS pressed?' },
  ],
  code:'void setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  // LOW means pressed with INPUT_PULLUP\n  if (digitalRead(2) == LOW) {\n    digitalWrite(13, HIGH);\n  } else {\n    digitalWrite(13, LOW);\n  }\n}',
  components:[UNO, BTN, R220, LED],
  wires:[],
},

{
  id:'l12', num:12, level:2,
  title:'Toggle — Press Once On, Press Again Off',
  tagline:'One press turns the LED on. The next press turns it off.',
  steps:[
    { type:'explain', heading:'Edge detection',
      content:'digitalRead() tells you the current state. But for a toggle, you need to know the MOMENT it changes.\n\nEdge detection: compare current reading to last reading.\nIf current == LOW and last == HIGH → button was just pressed (falling edge).\n\nbool last = HIGH;\nvoid loop() {\n  bool current = digitalRead(2);\n  if (current == LOW && last == HIGH) {\n    // button was just pressed — do something ONCE\n  }\n  last = current;\n}' },
    { type:'code', heading:'Test the toggle',
      content:'Press Run. Click the button in the simulator.\n• First press → LED on\n• Second press → LED off\n• Third press → LED on again\n\nThe ! operator flips a boolean: true becomes false, false becomes true.' },
    { type:'quiz', heading:'What does ! do?',
      content:'Answer: What does ledOn = !ledOn; do if ledOn was true?' },
  ],
  code:'bool last = HIGH;\nbool ledOn = false;\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  bool cur = digitalRead(2);\n  if (cur == LOW && last == HIGH) { // just pressed\n    ledOn = !ledOn;\n    digitalWrite(13, ledOn);\n  }\n  last = cur;\n  delay(10);\n}',
  components:[UNO, BTN, R220, LED],
  wires:[],
},

// ═══════ LEVEL 3: Buzzer ══════════════════════════════════════════════════

{
  id:'l21', num:21, level:3,
  title:'What is a Buzzer? tone()',
  tagline:'Make sound with a passive buzzer using the tone() function.',
  steps:[
    { type:'explain', heading:'Passive buzzer',
      content:'A passive buzzer needs a square wave signal from the Arduino to make sound.\n\ntone(pin, frequency)   — plays a tone at the given frequency\nnoTone(pin)            — stops the tone\n\nFrequency = pitch. Higher number = higher pitch.\n440Hz = musical note A4 (the standard tuning pitch).' },
    { type:'wire', heading:'Wire the buzzer',
      content:'Wire the buzzer:\n1. Arduino pin 8 → Buzzer positive pin\n2. Buzzer negative pin → Arduino GND\n\nThe buzzer only needs 2 wires.' },
    { type:'code', heading:'Hear the tone',
      content:'Press Run. You should hear a 1kHz tone for 1 second, then silence for 0.5 seconds, repeating.\n\nTry changing 1000 to 440 (note A), 262 (note C), or 880 (high A).' },
    { type:'quiz', heading:'What frequency is A4?',
      content:'Answer: What frequency in Hz corresponds to the musical note A4?' },
  ],
  code:'void setup() { pinMode(8, OUTPUT); }\nvoid loop() {\n  tone(8, 1000);  // 1kHz tone\n  delay(1000);    // play for 1 second\n  noTone(8);      // silence\n  delay(500);     // pause 0.5 seconds\n}',
  components:[UNO, BUZ],
  wires:[],
},

{
  id:'l22', num:22, level:3,
  title:'Button Controls the Buzzer',
  tagline:'Hold the button to play a tone. Release to stop.',
  steps:[
    { type:'explain', heading:'Combining input and output',
      content:'Now you will combine everything:\n• Button (input) on pin 2 with INPUT_PULLUP\n• Buzzer (output) on pin 8\n• LED (output) on pin 13\n\nWhen button is pressed: buzzer plays + LED lights\nWhen button is released: buzzer stops + LED off' },
    { type:'wire', heading:'Wire everything',
      content:'Wire all three:\n1. Button: pin 1 → Arduino pin 2, pin 2 → GND\n2. Buzzer: + → Arduino pin 8, − → GND\n3. LED: pin 13 → 220Ω → LED A, LED C → GND' },
    { type:'code', heading:'Hold the button',
      content:'Press Run. Hold the button in the simulator.\nThe LED lights and the buzzer plays while held.\nRelease → both stop.\n\nThis is exactly how a doorbell works.' },
    { type:'quiz', heading:'What type of output is a buzzer?',
      content:'Answer: What is the difference between a passive buzzer and an active buzzer?' },
  ],
  code:'void setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(8, OUTPUT);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  bool pressed = (digitalRead(2) == LOW);\n  if (pressed) {\n    tone(8, 440);\n    digitalWrite(13, HIGH);\n  } else {\n    noTone(8);\n    digitalWrite(13, LOW);\n  }\n}',
  components:[UNO, BTN, BUZ, R220, LED],
  wires:[],
},

// ═══════ LEVEL 4: Doorbell Project ════════════════════════════════════════

{
  id:'l31', num:31, level:4,
  title:'Plan the Doorbell',
  tagline:'Plan before you build. List inputs, outputs, and states.',
  steps:[
    { type:'explain', heading:'How to plan a project',
      content:'Every real project starts with a plan:\n1. What are the INPUTS? (button)\n2. What are the OUTPUTS? (LED, buzzer)\n3. What STATES can the system be in? (IDLE, RINGING)\n4. What TRANSITIONS happen? (press → RINGING, melody done → IDLE)\n\nOnly after planning should you write code.' },
    { type:'explain', heading:'Doorbell specification',
      content:'Our doorbell:\n\nInputs:\n• Button on pin 2 (INPUT_PULLUP)\n\nOutputs:\n• LED on pin 13 (with 220Ω resistor)\n• Buzzer on pin 8\n\nBehaviour:\n• Normal press: LED flashes once, plays D5 (587Hz) then A4 (440Hz)\n• States: IDLE → press → RINGING → melody ends → IDLE' },
    { type:'quiz', heading:'Why plan first?',
      content:'Answer: Why should you draw the state diagram before writing any code?' },
  ],
  code:'// Plan written as comments:\n// Inputs: button pin 2\n// Outputs: LED pin 13, buzzer pin 8\n// States: IDLE, RINGING\n// Transition: falling edge on pin 2 → RINGING\nvoid setup() {}\nvoid loop() {}',
  components:[UNO, BTN, R220, LED, BUZ],
  wires:[],
},

{
  id:'l32', num:32, level:4,
  title:'Build the Doorbell',
  tagline:'Wire the full doorbell and write the complete sketch.',
  steps:[
    { type:'wire', heading:'Wire the doorbell circuit',
      content:'Wire all three components:\n1. Button: pin 1 → Arduino pin 2, pin 2 → GND\n2. LED: pin 13 → 220Ω resistor → LED A, LED C → GND\n3. Buzzer: + → Arduino pin 8, − → GND' },
    { type:'code', heading:'The doorbell sketch',
      content:'Read the sketch. It uses:\n• edge detection (button just pressed)\n• a chime() function for the melody\n• a ring() function that flashes LED + plays chime\n\nPress Run. Click the button. Hear the doorbell!' },
    { type:'run', heading:'Test and customise',
      content:'Press the button a few times.\n\nNow try changing the chime:\n• Change 587 to 523 (note C5)\n• Change 440 to 349 (note F4)\n• Change the delays for different timing\n\nMake it your own doorbell sound.' },
    { type:'quiz', heading:'Describe it',
      content:'Answer: Describe what happens from the moment the button is pressed to when the LED turns off.' },
  ],
  code:`bool last = HIGH;
void chime() {
  tone(8, 587); delay(150); noTone(8); delay(50);
  tone(8, 440); delay(400); noTone(8);
}
void ring() {
  digitalWrite(13, HIGH);
  chime();
  digitalWrite(13, LOW);
}
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(8, OUTPUT);
  pinMode(13, OUTPUT);
}
void loop() {
  bool cur = digitalRead(2);
  if (cur == LOW && last == HIGH) ring();
  last = cur;
}`,
  components:[UNO, BTN, R220, LED, BUZ],
  wires:[],
},

// ═══════ LEVEL 5: Real Arduino Guide ══════════════════════════════════════

{
  id:'l41', num:41, level:5,
  title:'Upload to a Real Arduino',
  tagline:'Flash your sketch to a physical Arduino Uno. Same code, real hardware.',
  steps:[
    { type:'explain', heading:'What you need',
      content:'To run your sketch on real hardware you need:\n• Arduino Uno board\n• USB-B cable (the square connector)\n• Arduino IDE (free, download at arduino.cc)\n• A 220Ω resistor, an LED, and jumper wires\n• A breadboard (optional but helpful)' },
    { type:'explain', heading:'How to upload',
      content:'Steps:\n1. Connect Arduino to your computer with the USB cable\n2. Open Arduino IDE\n3. Paste your sketch code\n4. Go to Tools → Board → Arduino Uno\n5. Go to Tools → Port → select your COM port\n6. Click the Upload button (→)\n\nThe sketch compiles and uploads. The LED should blink.' },
    { type:'explain', heading:'Breadboard wiring',
      content:'On a breadboard:\n• Arduino pin 13 → 220Ω resistor (one leg in a row)\n• Other resistor leg → LED longer leg (anode)\n• LED shorter leg (cathode) → Arduino GND\n\nThe rows on the breadboard connect horizontally. Power rails (red +, blue −) run vertically.' },
    { type:'quiz', heading:'What connector does Arduino Uno use?',
      content:'Answer: What type of USB connector does the Arduino Uno use to connect to a computer?' },
  ],
  code:`// Works on a real Arduino Uno!
// 1. Wire: pin 13 → 220Ω → LED long leg → LED short leg → GND
// 2. Open Arduino IDE, paste this code
// 3. Tools → Board → Arduino Uno
// 4. Tools → Port → your COM port
// 5. Click Upload

void setup() {
  pinMode(13, OUTPUT);
}
void loop() {
  digitalWrite(13, HIGH);
  delay(500);
  digitalWrite(13, LOW);
  delay(500);
}`,
  components:[UNO, R220, LED],
  wires:[
    {id:'w1',start:{componentId:'arduino-uno',pinName:'13'},end:{componentId:'r1',pinName:'1'},color:'green',waypoints:[]},
    {id:'w2',start:{componentId:'r1',pinName:'2'},end:{componentId:'led1',pinName:'A'},color:'green',waypoints:[]},
    {id:'w3',start:{componentId:'led1',pinName:'C'},end:{componentId:'arduino-uno',pinName:'GND.1'},color:'black',waypoints:[]},
  ],
},

]; // end LESSONS

// ── Lesson picker component ────────────────────────────────────────────────

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const LEVEL_LABELS: Record<number, string> = {
  1: 'Level 1 — First Circuit',
  2: 'Level 2 — Push Button',
  3: 'Level 3 — Buzzer',
  4: 'Level 4 — Doorbell Project',
  5: 'Level 5 — Real Arduino',
};
const LEVEL_COLORS: Record<number, string> = {
  1:'#7c6af7', 2:'#06b6d4', 3:'#22c55e', 4:'#f97316', 5:'#ec4899',
};

function LessonCard({ lesson, onSelect, loading }: {
  lesson: UstaadLesson;
  onSelect: (l: UstaadLesson) => void;
  loading: boolean;
}) {
  const [hover, setHover] = React.useState(false);
  const color = LEVEL_COLORS[lesson.level];
  return (
    <button
      disabled={loading}
      onClick={() => onSelect(lesson)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display:'flex', flexDirection:'column', alignItems:'flex-start',
        gap:6, padding:'16px 18px', borderRadius:12, textAlign:'left',
        background: hover ? `color-mix(in srgb, ${color} 10%, var(--color-bg-inset))` : 'var(--color-bg-inset)',
        border: `1px solid ${hover ? color : 'var(--color-border-default)'}`,
        cursor: loading ? 'not-allowed' : 'pointer',
        fontFamily:'inherit', transition:'all 0.15s',
      }}>
      <div style={{display:'flex',alignItems:'center',gap:8,width:'100%'}}>
        <span style={{fontSize:11,fontWeight:700,color,letterSpacing:.5}}>
          LESSON {lesson.num}
        </span>
        <span style={{fontSize:10,color:'var(--wb-7)',marginLeft:'auto'}}>
          {lesson.steps.length} steps
        </span>
      </div>
      <span style={{fontSize:14,fontWeight:700,color:'var(--color-fg-default)',lineHeight:1.3}}>
        {lesson.title}
      </span>
      <span style={{fontSize:12,color:'var(--wb-8)',lineHeight:1.4}}>
        {lesson.tagline}
      </span>
    </button>
  );
}

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({ isOpen, onClose }) => {
  const [loading, setLoading] = React.useState<string | null>(null);

  const handleLesson = async (lesson: UstaadLesson) => {
    setLoading(lesson.id);
    clearWorkspaceForStarter();
    // Load circuit + code into Velxio
    await loadExample({
      id: `ustaad-${lesson.id}`,
      title: lesson.title,
      description: lesson.tagline,
      category: 'basics' as const,
      difficulty: 'beginner' as const,
      boardType: 'arduino-uno' as const,
      code: lesson.code,
      components: lesson.components as import('../../data/examples').ExampleProject['components'],
      wires: lesson.wires as import('../../data/examples').ExampleProject['wires'],
    });
    // Store lesson context for the AI panel to pick up
    sessionStorage.setItem('ustaad_lesson_id', lesson.id);
    sessionStorage.setItem('ustaad_step', '0');
    sessionStorage.setItem('ustaad_autostart', '1');
    setLoading(null);
    onClose();
  };

  if (!isOpen) return null;

  const levels = [1,2,3,4,5] as const;

  return createPortal(
    <div style={{
      position:'fixed', inset:0,
      background:'var(--color-bg-canvas)',
      zIndex:300, overflowY:'auto',
    }}>
      <div style={{ maxWidth:1000, margin:'0 auto', padding:'40px 24px 80px' }}>

        {/* Header */}
        <div style={{ marginBottom:36 }}>
          <h1 style={{ fontSize:36, fontWeight:800, color:'var(--color-action-primary)',
            letterSpacing:-1, marginBottom:10 }}>
            उस्ताद &nbsp;Ustaad
          </h1>
          <p style={{ fontSize:15, color:'var(--wb-9)', maxWidth:560, lineHeight:1.6 }}>
            Learn electronics and Arduino from scratch — in Tamil, Hindi, or English.
            Select a lesson. Velxio loads the circuit. The AI walks you through each step.
          </p>
        </div>

        {/* Lessons grouped by level */}
        {levels.map(lv => {
          const lessons = LESSONS.filter(l => l.level === lv);
          if (lessons.length === 0) return null;
          return (
            <div key={lv} style={{ marginBottom:40 }}>
              <div style={{
                display:'flex', alignItems:'center', gap:10, marginBottom:14,
                paddingBottom:10, borderBottom:'1px solid var(--color-border-default)',
              }}>
                <span style={{ width:10, height:10, borderRadius:'50%',
                  background:LEVEL_COLORS[lv], display:'inline-block', flexShrink:0 }}/>
                <span style={{ fontSize:14, fontWeight:700, color:'var(--color-fg-default)' }}>
                  {LEVEL_LABELS[lv]}
                </span>
                <span style={{ fontSize:11, color:'var(--wb-7)', marginLeft:4 }}>
                  {lessons.length} lesson{lessons.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div style={{
                display:'grid',
                gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))',
                gap:10,
              }}>
                {lessons.map(l => (
                  <LessonCard
                    key={l.id} lesson={l}
                    onSelect={handleLesson}
                    loading={loading !== null}
                  />
                ))}
              </div>
            </div>
          );
        })}

      </div>
    </div>,
    document.body,
  );
};