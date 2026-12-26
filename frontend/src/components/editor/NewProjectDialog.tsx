/**
 * NewProjectDialog — Ustaad lesson picker (replaces Velxio's starter picker).
 *
 * Shown on a pristine `/editor` visit and from the "New workspace" button.
 * Lists the 50 Ustaad lessons by level. Selecting one loads its board, parts,
 * wires and sketch through Velxio's loadExample(), then fires the
 * `ustaad:lesson-loaded` window event that the Ustaad AI panel listens for.
 *
 * clearWorkspaceForStarter() is Velxio's original helper and is kept as-is
 * because other modules import it.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useProjectStore } from '../../store/useProjectStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useOscilloscopeStore } from '../../store/useOscilloscopeStore';
import { loadExample } from '../../utils/loadExample';
import type { ExampleProject } from '../../data/examples';
import './NewProjectDialog.css';
import { EXTRA_LESSONS } from '../ustaad/lessonsExtra';
import { getProgress, totalPoints, isLevelUnlocked, setUnlockAll, LEVEL_UNLOCK, PROGRESS_EVENT, type Progress } from '../ustaad/progress';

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
// USTAAD — 50-lesson electronics learning platform
// Built on top of Velxio's open-source simulator.
// Sarvam AI products: sarvam-105b-conversations, bulbul:v4-flash,
//   saaras:v4, mayura:v1, sarvam-prism
// =============================================================================

export interface LessonStep {
  type: 'explain' | 'wire' | 'code' | 'run' | 'quiz';
  heading: string;
  content: string;
  keywords?: string[]; // expected keywords for quiz scoring
}

export interface UstaadLesson {
  id: string; num: number; level: 1|2|3|4|5;
  board: 'arduino-uno'|'raspberry-pi-pico'|'esp32'|'arduino-nano'|'arduino-mega';
  title: string; tagline: string;
  steps: LessonStep[];
  code: string;
  components: Array<{ type: string; id: string; x: number; y: number; properties: Record<string,unknown> }>;
  wires: Array<{ id: string; start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string }; color: string; waypoints: { x: number; y: number }[] }>;
}

// Dispatch a custom event when a lesson is selected so UstaadPanel can react instantly
export function dispatchLessonEvent(lesson: UstaadLesson): void {
  // Saved first so a panel that mounts after the event (it was hidden) still opens this lesson.
  sessionStorage.setItem('ustaad-current-lesson', JSON.stringify({ id: lesson.id, step: 0 }));
  window.dispatchEvent(new CustomEvent('ustaad:lesson-loaded', { detail: lesson }));
}

// Parts helpers
const UNO  = { type:'wokwi-arduino-uno',  id:'arduino-uno',  x:0,   y:0,   properties:{} };
const NANO = { type:'wokwi-arduino-nano',  id:'arduino-nano', x:0,   y:0,   properties:{} };
const R220 = { type:'wokwi-resistor',      id:'r1',           x:320, y:100, properties:{value:'220'} };
const LED  = { type:'wokwi-led',           id:'led1',         x:430, y:80,  properties:{color:'red'} };
const BTN  = { type:'wokwi-pushbutton',    id:'btn1',         x:290, y:70,  properties:{} };
const BUZ  = { type:'wokwi-buzzer',        id:'buz1',         x:300, y:80,  properties:{} };

// Solved LED circuit wires
const W_LED = [
  {id:'w1',start:{componentId:'arduino-uno',pinName:'13'},end:{componentId:'r1',   pinName:'1'},color:'green',waypoints:[]},
  {id:'w2',start:{componentId:'r1',          pinName:'2'},end:{componentId:'led1', pinName:'A'},color:'green',waypoints:[]},
  {id:'w3',start:{componentId:'led1',         pinName:'C'},end:{componentId:'arduino-uno',pinName:'GND.1'},color:'black',waypoints:[]},
];

const NTC_SNIPPET = '#define NTC_PIN A1\nconst float VCC = 5.0, SERIES_R = 10000.0, NOM_R = 10000.0;\nconst float B_COEFF = 3950.0, NOM_TEMP_K = 298.15;\n\nfloat readTempC() {\n  float v = analogRead(NTC_PIN) * (VCC / 1023.0);\n  float r = SERIES_R * v / (VCC - v);           // thermistor resistance\n  float st = log(r / NOM_R) / B_COEFF + 1.0 / NOM_TEMP_K;\n  return (1.0 / st) - 273.15;                    // Kelvin to Celsius\n}\n';
const NTC_PART = (x:number,y:number) => ({type:'wokwi-ntc-temperature-sensor',id:'ntc1',x,y,properties:{temperature:'25'}});
const NTC_WIRES = [
  {id:'wn1',start:{componentId:'arduino-nano',pinName:'5V'},end:{componentId:'ntc1',pinName:'VCC'},color:'red',waypoints:[]},
  {id:'wn2',start:{componentId:'arduino-nano',pinName:'GND.2'},end:{componentId:'ntc1',pinName:'GND'},color:'black',waypoints:[]},
  {id:'wn3',start:{componentId:'arduino-nano',pinName:'A1'},end:{componentId:'ntc1',pinName:'OUT'},color:'purple',waypoints:[]},
];
const BASE_LESSONS: UstaadLesson[] = [

// ═══ LEVEL 1: First Circuit (Arduino Uno) ════════════════════════════════
{id:'l1',num:1,level:1,board:'arduino-uno',
 title:'What is an LED?',tagline:'Learn what an LED is, its polarity, and why a resistor is essential.',
 steps:[
  {type:'explain',heading:'What is an LED?',
   content:'An LED (Light Emitting Diode) emits light when electricity flows through it.\n\nIt has two legs:\n• ANODE (A) — longer leg, positive (+). Current enters here.\n• CATHODE (C) — shorter leg, negative (−). Current exits here.\n\nCurrent must flow from A to C. If reversed, the LED will NOT light up.\n\nIn Velxio, the LED part shows pins labelled A and C.'},
  {type:'explain',heading:'Why a 220Ω resistor?',
   content:'Without a resistor, the LED gets too much current and burns out in milliseconds!\n\nOhm\'s Law: V = I × R\nFor a 5V circuit with 2V LED drop:\nResistor voltage = 5V − 2V = 3V\nFor safe 14mA current: R = 3V ÷ 0.014A ≈ 220Ω\n\nA 220Ω resistor limits current to a safe level. The resistor can go on either side of the LED — before the anode OR after the cathode.'},
  {type:'wire',heading:'Look at the canvas',
   content:'Look at the Velxio canvas on the left. You can see three parts:\n• Arduino Uno — the microcontroller brain\n• 220Ω Resistor — protects the LED\n• Red LED — will light up when correctly wired\n\nTry clicking on the LED in the canvas to inspect its pins A and C.\n\nIn the next lesson you will wire them all together.'},
  {type:'quiz',heading:'Which leg is the anode?',
   content:'Question: An LED has two legs. The longer leg is the _____ and it should connect toward _____.\n\nA) cathode, GND\nB) anode, power\nC) anode, GND\n\nType your answer (A, B, or C).',
   keywords:['b','anode','power','positive','longer']},
 ],
 code:'// Lesson 1 — Explore the LED\n// No code yet — focus on the hardware\nvoid setup() {}\nvoid loop() {}',
 components:[UNO,R220,LED],wires:[]},

{id:'l2',num:2,level:1,board:'arduino-uno',
 title:'Wire LED to 5V',tagline:'Connect 5V → resistor → LED → GND and watch it light up.',
 steps:[
  {type:'explain',heading:'The circuit path',
   content:'For the LED to light from 5V power (no code needed):\n\n5V → 220Ω Resistor → LED Anode (A) → LED Cathode (C) → GND\n\nIn Velxio, to draw a wire:\n1. Click a source pin\n2. Click a destination pin\n3. The wire appears!\n\nTo delete a wire: click on it.'},
  {type:'wire',heading:'Wire the circuit',
   content:'Draw these 3 wires:\n1. Arduino 5V pin → Resistor pin 1 (r1:1)\n2. Resistor pin 2 (r1:2) → LED Anode (led1:A)\n3. LED Cathode (led1:C) → Arduino GND pin\n\nThen press the ▶ Run button in the toolbar. The LED should light up continuously!'},
  {type:'run',heading:'Press Run',
   content:'Press ▶ Run in the Velxio toolbar (top of the editor).\n\nIf the LED lights up — perfect! 🎉\n\nIf not, check:\n• Did you wire A (not C) toward the resistor?\n• Are all 3 wires connected?\n• Is the resistor between 5V and the LED anode?\n\nClick a wire to delete it and try again.'},
  {type:'quiz',heading:'What happens without a resistor?',
   content:'Question: What would happen if you connected the LED directly between 5V and GND without a resistor?\n\nType your answer below.',
   keywords:['burn','destroy','too much','damage','overcurrent','broken','blow']},
 ],
 code:'// No code — LED lights from 5V power alone\nvoid setup() {}\nvoid loop() {}',
 components:[UNO,R220,LED],wires:[]},

{id:'l3',num:3,level:1,board:'arduino-uno',
 title:'Arduino: setup() and loop()',tagline:'Every sketch needs these two functions. Learn what each one does.',
 steps:[
  {type:'explain',heading:'What is Arduino?',
   content:'Arduino is a small computer on a circuit board. You write programs in C++ and upload them to control pins.\n\nThe Arduino Uno has:\n• 14 digital pins (0–13) — HIGH = 5V, LOW = 0V\n• 6 analog pins (A0–A5) — read voltages 0–5V\n• A built-in LED on pin 13\n• USB connection for programming'},
  {type:'explain',heading:'setup() and loop()',
   content:'Every Arduino sketch has EXACTLY two functions:\n\nvoid setup() {\n  // Runs ONCE when power turns on\n  // Configure pins here\n}\n\nvoid loop() {\n  // Runs FOREVER, over and over\n  // Main program logic here\n}\n\nsetup() finishes first, then loop() starts and never stops.'},
  {type:'code',heading:'Open the Serial Monitor',
   content:'Look at the code in the editor. It prints "hello" every 500ms using Serial.\n\nPress ▶ Run, then scroll down to find the Serial Monitor panel.\n\nYou should see "hello" printing every half second.\n\nSerial is essential for debugging — when something goes wrong, print values to understand what your code is doing.'},
  {type:'quiz',heading:'What is the difference?',
   content:'Question: What is the difference between setup() and loop()?\n\nType your answer below.',
   keywords:['once','forever','one time','repeatedly','always','runs once','runs forever']},
 ],
 code:'void setup() {\n  Serial.begin(9600);       // start serial communication\n  Serial.println("setup done");\n}\nvoid loop() {\n  Serial.println("hello");   // prints every loop\n  delay(500);\n}',
 components:[UNO],wires:[]},

{id:'l4',num:4,level:1,board:'arduino-uno',
 title:'Blink an LED',tagline:'Write your first sketch: blink an LED using digitalWrite and delay.',
 steps:[
  {type:'explain',heading:'Three new functions',
   content:'To blink an LED from code:\n\npinMode(pin, OUTPUT)\n  Tells Arduino pin 13 will SEND signals\n\ndigitalWrite(pin, HIGH)\n  Sets pin 13 to 5V — LED turns ON\n\ndigitalWrite(pin, LOW)\n  Sets pin 13 to 0V — LED turns OFF\n\ndelay(milliseconds)\n  Pauses the program\n  1000ms = 1 second, 500ms = half second'},
  {type:'wire',heading:'Wire pin 13 to the LED',
   content:'Wire the circuit:\n1. Arduino pin 13 → Resistor pin 1 (r1:1)\n2. Resistor pin 2 (r1:2) → LED Anode (led1:A)\n3. LED Cathode (led1:C) → Arduino GND\n\nPin 13 is on the right side of the Arduino board, near the top.'},
  {type:'code',heading:'Read the blink code',
   content:'Look at the code. It blinks every 500ms (half second).\n\nPress ▶ Run. The LED blinks!\n\nNow change BOTH delay(500) values to delay(250).\nPress Run again.\n\nNotice: the LED blinks TWICE as fast.\n250ms on + 250ms off = 500ms total cycle.'},
  {type:'run',heading:'Experiment with timing',
   content:'Try these values and press Run each time:\n• delay(100) — fast flicker\n• delay(2000) — slow pulse (2 seconds)\n• delay(50) — very fast flicker\n\nThe number is milliseconds.\n1000ms = 1 second.'},
  {type:'quiz',heading:'What does delay() do?',
   content:'Question: What does delay(1000) do in an Arduino sketch?\n\nType your answer.',
   keywords:['pause','wait','stop','1 second','1000','millisecond']},
 ],
 code:'// Blink LED on pin 13\n// Task: change both 500 values to 250\nconst int LED_PIN = 13;\nvoid setup() {\n  pinMode(LED_PIN, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(LED_PIN, HIGH);  // LED on\n  delay(500);                   // ← change this\n  digitalWrite(LED_PIN, LOW);   // LED off\n  delay(500);                   // ← and this\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l5',num:5,level:1,board:'arduino-uno',
 title:'Variables and Data Types',tagline:'Store values with names. Learn int, float, bool, and String.',
 steps:[
  {type:'explain',heading:'What is a variable?',
   content:'A variable is a named storage location for a value.\n\nint count = 0;      // whole number\nfloat pi = 3.14;    // decimal number\nbool isOn = false;  // true or false\nString name = "LED"; // text\n\nChange a value:\ncount = count + 1;  // or count++\n\nUse it:\ndigitalWrite(LED_PIN, isOn ? HIGH : LOW);'},
  {type:'code',heading:'Watch the counter',
   content:'The code counts loop iterations. When count > 5:\n• LED blinks FAST (100ms)\n\nWhen count is ≤ 5:\n• LED blinks SLOW (500ms)\n\nAfter 10 loops it resets to 0.\n\nPress ▶ Run. Watch the LED change speed.'},
  {type:'quiz',heading:'What type for a decimal?',
   content:'Question: Which data type would you use to store the value 3.14?\n\nA) int\nB) bool\nC) float\n\nType your answer.',keywords:['float','c']},
 ],
 code:'int count = 0;\nconst int LED = 13;\nvoid setup() { pinMode(LED, OUTPUT); Serial.begin(9600); }\nvoid loop() {\n  count++;\n  Serial.print("count: "); Serial.println(count);\n  if (count > 5) {\n    // fast blink\n    digitalWrite(LED, HIGH); delay(100);\n    digitalWrite(LED, LOW);  delay(100);\n  } else {\n    // slow blink\n    digitalWrite(LED, HIGH); delay(500);\n    digitalWrite(LED, LOW);  delay(500);\n  }\n  if (count >= 10) count = 0; // reset\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l6',num:6,level:1,board:'arduino-uno',
 title:'for Loops',tagline:'Repeat code a fixed number of times.',
 steps:[
  {type:'explain',heading:'for loop syntax',
   content:'for (int i = 0; i < 5; i++) {\n  // runs 5 times\n  // i goes: 0, 1, 2, 3, 4\n}\n\nThree parts separated by semicolons:\n1. int i = 0 — start value\n2. i < 5 — keep running while this is true\n3. i++ — increment i each time\n\nfor loops are perfect when you know how many times to repeat.'},
  {type:'code',heading:'Flash 5 times fast',
   content:'The code flashes the LED 5 times quickly, then pauses 1 second.\n\nPress Run. Watch the burst pattern.\n\nTry:\n• Change 5 to 3 — fewer flashes\n• Change delay(100) to delay(50) — faster\n• Change delay(1000) to delay(2000) — longer pause'},
  {type:'quiz',heading:'How many iterations?',
   content:'Question: If a for loop starts at i=0 and runs while i < 8, how many times does the loop body run?\n\nType your answer.',keywords:['8','eight']},
 ],
 code:'const int LED = 13;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  for (int i = 0; i < 5; i++) {\n    digitalWrite(LED, HIGH); delay(100);\n    digitalWrite(LED, LOW);  delay(100);\n  }\n  delay(1000); // pause after each burst\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l7',num:7,level:1,board:'arduino-uno',
 title:'Functions',tagline:'Write reusable functions to avoid repeating code.',
 steps:[
  {type:'explain',heading:'What is a function?',
   content:'A function is a named block of reusable code:\n\nvoid flash(int times, int ms) {\n  for (int i = 0; i < times; i++) {\n    digitalWrite(13, HIGH); delay(ms);\n    digitalWrite(13, LOW);  delay(ms);\n  }\n}\n\nCall it anywhere:\nflash(3, 100);  // 3 fast flashes\nflash(1, 500);  // 1 slow flash\n\nDRY principle: Don\'t Repeat Yourself.'},
  {type:'code',heading:'Call flash() with different arguments',
   content:'The code calls flash() with different arguments:\n• flash(2, 150) — 2 flashes at 150ms\n• flash(5, 80)  — 5 fast flashes\n• flash(1, 800) — 1 long flash\n\nPress Run. Watch the different patterns.\n\nTry adding flash(10, 50); — 10 very fast flashes.'},
  {type:'quiz',heading:'Why use functions?',
   content:'Question: What is the main advantage of putting code inside a function?\n\nType your answer.',keywords:['reuse','repeat','dry','once','cleaner','readable']},
 ],
 code:'const int LED = 13;\nvoid flash(int times, int ms) {\n  for (int i = 0; i < times; i++) {\n    digitalWrite(LED, HIGH); delay(ms);\n    digitalWrite(LED, LOW);  delay(ms);\n  }\n}\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  flash(2, 150);\n  delay(300);\n  flash(5, 80);\n  delay(300);\n  flash(1, 800);\n  delay(500);\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l8',num:8,level:1,board:'arduino-uno',
 title:'analogWrite — Fade LED',tagline:'Use PWM to smoothly fade an LED from dim to bright.',
 steps:[
  {type:'explain',heading:'PWM and analogWrite',
   content:'analogWrite() generates a PWM (Pulse Width Modulation) signal.\nIt switches the pin very fast to simulate different voltages.\n\nanalogWrite(pin, value)\n• value 0 = fully OFF\n• value 128 = 50% brightness\n• value 255 = fully ON\n\nPWM pins on Uno: 3, 5, 6, 9, 10, 11\n(marked with ~ symbol)'},
  {type:'wire',heading:'Move LED to pin 9',
   content:'Wire pin 9 (not 13) to the LED:\n1. Arduino pin 9 → Resistor (r1:1)\n2. Resistor (r1:2) → LED Anode (led1:A)\n3. LED Cathode (led1:C) → Arduino GND\n\nPin 9 is a PWM pin on the Uno.'},
  {type:'code',heading:'Watch the smooth fade',
   content:'Press ▶ Run.\n\nThe LED fades from OFF → full brightness → OFF in a smooth loop.\n\nThe for loops go 0→255 and 255→0, calling analogWrite each step.\n\nTry changing delay(8) to delay(2) for a faster fade.'},
  {type:'quiz',heading:'Maximum analogWrite value?',
   content:'Question: What is the maximum value you can pass to analogWrite()?\n\nType your answer.',keywords:['255']},
 ],
 code:'const int LED = 9; // must be a PWM pin!\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  for (int i = 0; i <= 255; i++) { analogWrite(LED, i); delay(8); }\n  for (int i = 255; i >= 0; i--) { analogWrite(LED, i); delay(8); }\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l9',num:9,level:1,board:'arduino-uno',
 title:'Serial Monitor',tagline:'Print messages from Arduino to your computer.',
 steps:[
  {type:'explain',heading:'Serial communication',
   content:'The Arduino can send text to your computer through the USB cable.\n\nIn setup():\nSerial.begin(9600);  // start at 9600 baud\n\nIn loop():\nSerial.println(value);  // print + new line\nSerial.print(value);    // print without new line\n\nOpen the Serial Monitor panel in Velxio (bottom of screen) to see output.'},
  {type:'code',heading:'Print LED state',
   content:'The code blinks the LED and prints "LED ON" / "LED OFF" with the timestamp.\n\nPress ▶ Run, then open the Serial Monitor (look for it at the bottom).\n\nYou should see messages like:\n  LED ON  - 500ms\n  LED OFF - 1000ms\n\nSerial is your best debugging tool!'},
  {type:'quiz',heading:'What baud rate?',
   content:'Question: What baud rate number is used in Serial.begin() in this sketch?\n\nType your answer.',keywords:['9600']},
 ],
 code:'const int LED = 13;\nint elapsed = 0;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n  Serial.println("Ustaad Blink started");\n}\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  Serial.print("LED ON  - "); Serial.print(elapsed); Serial.println("ms");\n  delay(500); elapsed += 500;\n  digitalWrite(LED, LOW);\n  Serial.print("LED OFF - "); Serial.print(elapsed); Serial.println("ms");\n  delay(500); elapsed += 500;\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l10',num:10,level:1,board:'arduino-uno',
 title:'Level 1 Review',tagline:'Build the LED blink circuit from memory. No hints.',
 steps:[
  {type:'explain',heading:'Test yourself',
   content:'You have finished Level 1!\n\nIn this review lesson, build everything from memory:\n• Arduino Uno + 220Ω resistor + Red LED\n• Wire: pin 13 → resistor → LED A → LED C → GND\n• Sketch: blink at 250ms (twice per second)\n\nNo peeking at previous lessons. You can do this!'},
  {type:'wire',heading:'Wire it from memory',
   content:'Start from the empty canvas. Wire the full circuit:\n1. pin 13 → r1:1\n2. r1:2 → led1:A\n3. led1:C → GND\n\nThen write the full sketch in the editor below.'},
  {type:'code',heading:'Write the sketch from scratch',
   content:'Write the blink sketch yourself — do NOT copy:\n1. In setup(): set pin 13 as OUTPUT\n2. In loop(): HIGH, delay(250), LOW, delay(250)\n\nPress Run. The LED should blink 2× per second.'},
  {type:'quiz',heading:'Explain it in your own words',
   content:'Question: In 2–3 sentences, explain why the LED needs a resistor.\n\nType your answer.',
   keywords:['current','limit','burn','protect','ohm','resistor','too much']},
 ],
 code:'// Write the sketch from memory!\nvoid setup() {\n  // configure pin 13\n}\nvoid loop() {\n  // blink!\n}',
 components:[UNO,R220,LED],wires:[]},

// ═══ LEVEL 2: Push Button (Arduino Uno) ══════════════════════════════════
{id:'l11',num:11,level:2,board:'arduino-uno',
 title:'Push Button Basics',tagline:'Connect a button and control an LED with hardware only.',
 steps:[
  {type:'explain',heading:'How a push button works',
   content:'A push button connects two pins when pressed.\n• Pressed → pins connected → current flows\n• Released → pins disconnected → no current\n\nIn Velxio, the pushbutton has 4 pins.\nOpposite pairs (1&2, 3&4) are always connected.\nThe bridge between pairs opens/closes on press.'},
  {type:'wire',heading:'Hardware-only circuit',
   content:'Wire a button directly to control the LED (no code):\n1. Arduino 5V → Button pin 1\n2. Button pin 2 → Resistor r1:1\n3. Resistor r1:2 → LED Anode (A)\n4. LED Cathode (C) → Arduino GND\n\nPress the button in the simulator. LED lights while held!'},
  {type:'run',heading:'Press the button',
   content:'Press ▶ Run, then CLICK the button on the canvas.\n\nThe LED lights while the button is held.\nRelease → LED goes dark.\n\nThis is a hardware-only circuit — the Arduino is just providing 5V power. No code needed!'},
  {type:'quiz',heading:'Why does LED turn off?',
   content:'Question: Why does the LED turn off when you release the button?\n\nType your answer.',keywords:['circuit','open','break','disconnects','no current','path','broken']},
 ],
 code:'// No code needed for this lesson!\n// The LED is controlled by hardware only.\nvoid setup() {}\nvoid loop() {}',
 components:[UNO,BTN,R220,LED],wires:[]},

{id:'l12',num:12,level:2,board:'arduino-uno',
 title:'digitalRead + INPUT_PULLUP',tagline:'Read a button state in code using the internal pull-up resistor.',
 steps:[
  {type:'explain',heading:'INPUT_PULLUP',
   content:'The Arduino has a built-in pull-up resistor on every digital pin.\n\npinMode(2, INPUT_PULLUP);\n\nWith INPUT_PULLUP wiring (button between pin and GND):\n• Button NOT pressed → reads HIGH\n• Button pressed (connects to GND) → reads LOW\n\nThis is INVERTED logic! Pressed = LOW.'},
  {type:'wire',heading:'Wire button to pin 2',
   content:'Wire the button with INPUT_PULLUP:\n1. Button pin 1 → Arduino pin 2\n2. Button pin 2 → Arduino GND\n\nAnd LED circuit:\n3. Arduino pin 13 → Resistor r1\n4. Resistor → LED Anode (A)\n5. LED Cathode (C) → Arduino GND\n\nNo external pull-up resistor needed!'},
  {type:'code',heading:'Light LED while button pressed',
   content:'The code reads button state and controls the LED.\n\nPress ▶ Run, then click the button in the simulator.\n\n• Press: LED lights\n• Release: LED goes off\n\nNotice: we check for LOW (not HIGH) because INPUT_PULLUP inverts.'},
  {type:'quiz',heading:'Inverted logic?',
   content:'Question: With INPUT_PULLUP, what does digitalRead(2) return when the button IS pressed?\n\nA) HIGH\nB) LOW\n\nType your answer.',keywords:['low','b']},
 ],
 code:'void setup() {\n  pinMode(2, INPUT_PULLUP); // button\n  pinMode(13, OUTPUT);      // LED\n}\nvoid loop() {\n  // LOW means pressed with INPUT_PULLUP\n  if (digitalRead(2) == LOW) {\n    digitalWrite(13, HIGH);\n  } else {\n    digitalWrite(13, LOW);\n  }\n}',
 components:[UNO,BTN,R220,LED],wires:[]},

{id:'l13',num:13,level:2,board:'arduino-uno',
 title:'Edge Detection',tagline:'Detect exactly when a button is pressed, not while held.',
 steps:[
  {type:'explain',heading:'Rising and falling edges',
   content:'digitalRead() shows current state.\nBut sometimes you want the MOMENT it changes.\n\nFalling edge (pressed):\n  current = LOW\n  last    = HIGH\n  → button was JUST pressed\n\nRising edge (released):\n  current = HIGH\n  last    = LOW\n  → button was JUST released\n\nStore the last state: bool last = HIGH;'},
  {type:'code',heading:'Count button presses',
   content:'The code counts button presses using edge detection.\n\nPress ▶ Run. Click the button multiple times.\n\nOpen the Serial Monitor — you should see the count incrementing by exactly 1 each press.\n\nWithout edge detection, holding the button would count thousands of times!'},
  {type:'quiz',heading:'What is an edge?',
   content:'Question: What is a "falling edge" in terms of button reading?\n\nType your answer.',keywords:['high to low','change','transition','just pressed','was high now low']},
 ],
 code:'bool lastState = HIGH;\nint count = 0;\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  Serial.begin(9600);\n  Serial.println("Count button presses:");\n}\nvoid loop() {\n  bool current = digitalRead(2);\n  if (current == LOW && lastState == HIGH) {\n    // Falling edge — button just pressed\n    count++;\n    Serial.print("Press #"); Serial.println(count);\n  }\n  lastState = current;\n  delay(10); // small debounce\n}',
 components:[UNO,BTN],wires:[]},

{id:'l14',num:14,level:2,board:'arduino-uno',
 title:'Toggle — Press Once On, Again Off',tagline:'Build a toggle switch: press to flip LED state.',
 steps:[
  {type:'explain',heading:'Boolean toggle',
   content:'A toggle remembers state using a boolean variable:\n\nbool ledOn = false;\n\nOn each press:\nledOn = !ledOn; // ! flips: false→true, true→false\ndigitalWrite(13, ledOn); // HIGH if true, LOW if false\n\nCombined with edge detection, one press = one toggle.'},
  {type:'code',heading:'Test the toggle',
   content:'Press ▶ Run. Click the button in the simulator.\n\n• Click 1 → LED ON\n• Click 2 → LED OFF\n• Click 3 → LED ON\n• ...\n\nThe LED remembers its state between presses.'},
  {type:'quiz',heading:'What does ! do?',
   content:'Question: If ledOn = true, what is !ledOn?\n\nType your answer.',keywords:['false','not true','opposite','flip']},
 ],
 code:'bool last = HIGH;\nbool ledOn = false;\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  bool cur = digitalRead(2);\n  if (cur == LOW && last == HIGH) { // falling edge\n    ledOn = !ledOn;                 // flip state\n    digitalWrite(13, ledOn);\n  }\n  last = cur;\n  delay(10);\n}',
 components:[UNO,BTN,R220,LED],wires:[]},

{id:'l15',num:15,level:2,board:'arduino-uno',
 title:'millis() — Non-Blocking Timing',tagline:'Time events without blocking the whole program.',
 steps:[
  {type:'explain',heading:'The problem with delay()',
   content:'delay() pauses the ENTIRE program.\nWhile waiting, nothing else can happen.\n\nmillis() returns how many milliseconds have passed since power-on.\n\nunsigned long prev = 0;\nvoid loop() {\n  if (millis() - prev >= 500) {\n    prev = millis();\n    // do something every 500ms\n  }\n  // other code runs here too!\n}'},
  {type:'code',heading:'Blink without blocking',
   content:'The code blinks the LED every 500ms using millis() — but notice: the Serial.println inside loop() runs at FULL SPEED (thousands of times per second), only the LED timing is controlled.\n\nPress Run. Watch both happen simultaneously.'},
  {type:'quiz',heading:'Why use millis()?',
   content:'Question: What is the main advantage of millis() over delay()?\n\nType your answer.',keywords:['non-blocking','doesnt block','other code','simultaneously','parallel','both']},
 ],
 code:'const int LED = 13;\nunsigned long lastBlink = 0;\nbool ledState = false;\nvoid setup() { pinMode(LED, OUTPUT); Serial.begin(9600); }\nvoid loop() {\n  // Check if 500ms has passed\n  if (millis() - lastBlink >= 500) {\n    lastBlink = millis();\n    ledState = !ledState;\n    digitalWrite(LED, ledState);\n    Serial.print("LED: "); Serial.println(ledState ? "ON" : "OFF");\n  }\n  // This runs at full speed — not blocked!\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l16',num:16,level:2,board:'arduino-uno',
 title:'Arrays — Multiple LEDs',tagline:'Control several LEDs with one array and a for loop.',
 steps:[
  {type:'explain',heading:'Arrays in Arduino',
   content:'An array stores multiple values of the same type:\n\nint pins[] = {9, 10, 11}; // array of 3 ints\n\nAccess elements:\npins[0] is 9\npins[1] is 10\npins[2] is 11\n\nLoop through:\nfor (int i = 0; i < 3; i++) {\n  digitalWrite(pins[i], HIGH);\n}'},
  {type:'code',heading:'LED chaser',
   content:'Three LEDs on pins 9, 10, 11 chase each other.\n\nPress Run. Watch the pattern.\n\nTry: change the order in the pins[] array.\n• {9,11,10} — different order\n• Add a 4th LED and pin to the array'},
  {type:'quiz',heading:'Array index',
   content:'Question: In the array int leds[] = {9,10,11,12}, what is leds[2]?\n\nType your answer.',keywords:['11']},
 ],
 code:'int leds[] = {9, 10, 11};\nint numLeds = 3;\nvoid setup() {\n  for (int i = 0; i < numLeds; i++) {\n    pinMode(leds[i], OUTPUT);\n  }\n}\nvoid loop() {\n  for (int i = 0; i < numLeds; i++) {\n    digitalWrite(leds[i], HIGH); delay(200);\n    digitalWrite(leds[i], LOW);\n  }\n}',
 components:[UNO,
   {type:'wokwi-resistor',id:'r1',x:280,y:60,properties:{value:'220'}},
   {type:'wokwi-resistor',id:'r2',x:280,y:130,properties:{value:'220'}},
   {type:'wokwi-resistor',id:'r3',x:280,y:200,properties:{value:'220'}},
   {type:'wokwi-led',id:'led1',x:380,y:40,properties:{color:'red'}},
   {type:'wokwi-led',id:'led2',x:380,y:110,properties:{color:'green'}},
   {type:'wokwi-led',id:'led3',x:380,y:180,properties:{color:'blue'}},
 ],wires:[]},

{id:'l17',num:17,level:2,board:'arduino-uno',
 title:'while Loops',tagline:'Repeat code until a condition becomes false.',
 steps:[
  {type:'explain',heading:'while loop',
   content:'while (condition) {\n  // runs as long as condition is true\n}\n\nExample:\nint x = 0;\nwhile (x < 5) {\n  x++; // eventually x = 5, loop ends\n}\n\nWarning: if the condition never becomes false, the loop runs forever and the program hangs!\n\nUse for loops when you know the count.\nUse while loops when you do not.'},
  {type:'code',heading:'Flash exactly 10 times',
   content:'The sketch flashes LED exactly 10 times in setup(), then stops.\n\nAfter the 10 flashes, loop() does nothing.\n\nPress Run. Count the flashes — should be exactly 10.'},
  {type:'quiz',heading:'Infinite loop risk',
   content:'Question: What would happen if you wrote while(true) with no break?\n\nType your answer.',keywords:['forever','infinite','never stop','hangs','stuck','runs forever']},
 ],
 code:'const int LED = 13;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  int flashes = 0;\n  while (flashes < 10) {\n    digitalWrite(LED, HIGH); delay(200);\n    digitalWrite(LED, LOW);  delay(200);\n    flashes++;\n  }\n  Serial.begin(9600);\n  Serial.println("Done — flashed 10 times!");\n}\nvoid loop() {\n  // nothing — sketch finished\n}',
 components:[UNO,R220,LED],wires:[]},

{id:'l18',num:18,level:2,board:'arduino-uno',
 title:'State Machines',tagline:'Organise complex behaviour with named states.',
 steps:[
  {type:'explain',heading:'What is a state machine?',
   content:'A state machine tracks which state the system is in and transitions between states.\n\nenum State { SLOW, FAST, OFF };\nState current = SLOW;\n\nswitch (current) {\n  case SLOW: // blink slowly; break;\n  case FAST: // blink fast;  break;\n  case OFF:  // LED off;      break;\n}\n\nButton press triggers a transition: SLOW → FAST → OFF → SLOW.'},
  {type:'code',heading:'Button cycles through states',
   content:'Each button press cycles through:\nSLOW → FAST → OFF → SLOW\n\nThe LED blinks differently in each state.\n\nPress Run. Click the button to cycle states.\nWatch the Serial Monitor for state names.'},
  {type:'quiz',heading:'What is a state?',
   content:'Question: What is a "state" in a state machine?\n\nType your answer.',keywords:['mode','condition','current','which','behavior','operating']},
 ],
 code:'enum State { SLOW, FAST, OFF };\nState current = SLOW;\nbool last = HIGH;\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(13, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  bool btn = digitalRead(2);\n  if (btn == LOW && last == HIGH) {\n    current = (State)((current + 1) % 3);\n    const char* names[] = {"SLOW","FAST","OFF"};\n    Serial.print("State: "); Serial.println(names[current]);\n  }\n  last = btn;\n  if (current == SLOW) { digitalWrite(13,HIGH); delay(500); digitalWrite(13,LOW); delay(500); }\n  else if (current == FAST) { digitalWrite(13,HIGH); delay(100); digitalWrite(13,LOW); delay(100); }\n  else { digitalWrite(13, LOW); delay(100); }\n}',
 components:[UNO,BTN,R220,LED],wires:[]},

{id:'l19',num:19,level:2,board:'arduino-uno',
 title:'Potentiometer',tagline:'Read an analog sensor and use map() to scale the value.',
 steps:[
  {type:'explain',heading:'Analog input',
   content:'analogRead(A0) reads voltage on pin A0.\nReturns 0 (0V) to 1023 (5V).\n\nmap() rescales a range:\nmap(value, 0, 1023, 0, 255)\nMaps 0–1023 to 0–255.\n\nA potentiometer is a variable resistor with 3 pins:\n• GND\n• Signal (middle pin)\n• 5V\n\nTurning the knob changes the voltage on the signal pin.'},
  {type:'wire',heading:'Wire the potentiometer',
   content:'Wire the potentiometer:\n1. Pot GND → Arduino GND\n2. Pot Signal (middle) → Arduino A0\n3. Pot 5V → Arduino 5V\n\nAnd the LED on pin 9 (PWM):\n4. pin 9 → resistor → LED A → LED C → GND\n\nTurn the knob to control brightness!'},
  {type:'code',heading:'Knob controls brightness',
   content:'Turn the knob in the simulator.\n\nThe LED gets brighter and dimmer.\n\nOpen Serial Monitor to see the raw analogRead value (0–1023).'},
  {type:'quiz',heading:'Maximum analogRead value',
   content:'Question: What value does analogRead() return when the input voltage is 5V?\n\nType your answer.',keywords:['1023']},
 ],
 code:'void setup() { Serial.begin(9600); }\nvoid loop() {\n  int raw = analogRead(A0);               // 0 to 1023\n  int bright = map(raw, 0, 1023, 0, 255); // 0 to 255\n  analogWrite(9, bright);\n  Serial.print("Raw: "); Serial.print(raw);\n  Serial.print("  Brightness: "); Serial.println(bright);\n  delay(100);\n}',
 components:[UNO,
   {type:'wokwi-potentiometer',id:'pot1',x:300,y:80,properties:{value:128}},
   {type:'wokwi-resistor',id:'r1',x:390,y:80,properties:{value:'220'}},
   {type:'wokwi-led',id:'led1',x:500,y:60,properties:{color:'red'}},
 ],wires:[]},

{id:'l20',num:20,level:2,board:'arduino-uno',
 title:'Level 2 Review — Traffic Light',tagline:'Build a 3-LED traffic light with correct timing.',
 steps:[
  {type:'explain',heading:'Traffic light challenge',
   content:'Build a traffic light with 3 LEDs:\n• Red LED on pin 11\n• Yellow LED on pin 10\n• Green LED on pin 9\n\nTiming:\n• Red: 3 seconds\n• Yellow: 1 second\n• Green: 2 seconds\n\nUse an array and a for loop to cycle through them.'},
  {type:'wire',heading:'Wire 3 LEDs',
   content:'Wire three separate LED circuits:\n• Pin 9 → 220Ω → Green LED\n• Pin 10 → 220Ω → Yellow LED\n• Pin 11 → 220Ω → Red LED\n\nAll LED cathodes (C) go to Arduino GND.'},
  {type:'code',heading:'Write the traffic light sketch',
   content:'Press Run. Watch the traffic light sequence.\n\nTry:\n• Change the timing array values\n• Add a pedestrian button that extends the red phase'},
  {type:'quiz',heading:'What is the full cycle time?',
   content:'Question: With the default timing (red=3s, yellow=1s, green=2s), how many seconds does one complete traffic light cycle take?\n\nType your answer.',keywords:['6','six','6 seconds']},
 ],
 code:'int pins[] = {11, 10, 9}; // red, yellow, green\nint times[] = {3000, 1000, 2000};\nvoid setup() {\n  for (int i=0; i<3; i++) pinMode(pins[i], OUTPUT);\n}\nvoid loop() {\n  for (int i=0; i<3; i++) {\n    digitalWrite(pins[i], HIGH);\n    delay(times[i]);\n    digitalWrite(pins[i], LOW);\n  }\n}',
 components:[UNO,
   {type:'wokwi-resistor',id:'r1',x:280,y:50,properties:{value:'220'}},
   {type:'wokwi-resistor',id:'r2',x:280,y:120,properties:{value:'220'}},
   {type:'wokwi-resistor',id:'r3',x:280,y:190,properties:{value:'220'}},
   {type:'wokwi-led',id:'led1',x:380,y:30,properties:{color:'red'}},
   {type:'wokwi-led',id:'led2',x:380,y:100,properties:{color:'yellow'}},
   {type:'wokwi-led',id:'led3',x:380,y:170,properties:{color:'green'}},
 ],wires:[]},

// ═══ LEVEL 3: Buzzer & Sound (Arduino Uno) ════════════════════════════════
{id:'l21',num:21,level:3,board:'arduino-uno',
 title:'Passive Buzzer + tone()',tagline:'Make sound with a buzzer using frequency.',
 steps:[
  {type:'explain',heading:'How a passive buzzer works',
   content:'A passive buzzer needs an oscillating signal to make sound.\n\ntone(pin, frequency)  — plays a tone\nnoTone(pin)           — stops the tone\n\nFrequency determines pitch:\n• 262 Hz = C4 (middle C)\n• 440 Hz = A4 (standard tuning)\n• 880 Hz = A5 (one octave higher)\n\nHigher frequency = higher pitch.'},
  {type:'wire',heading:'Wire the buzzer',
   content:'Wire the buzzer:\n1. Arduino pin 8 → Buzzer positive (+)\n2. Buzzer negative (−) → Arduino GND\n\nOnly 2 wires needed!'},
  {type:'code',heading:'Hear the tones',
   content:'Press Run.\n\nYou hear 1kHz for 1 second, then silence for 0.5 seconds.\n\nTry changing 1000 to:\n• 440 — musical note A\n• 262 — note C (middle C)\n• 880 — note A an octave higher'},
  {type:'quiz',heading:'What is the frequency of A4?',
   content:'Question: What frequency in Hz is the musical note A4?\n\nType your answer.',keywords:['440']},
 ],
 code:'void setup() { pinMode(8, OUTPUT); }\nvoid loop() {\n  tone(8, 1000);   // 1kHz tone\n  delay(1000);\n  noTone(8);       // silence\n  delay(500);\n}',
 components:[UNO,BUZ],wires:[]},

{id:'l22',num:22,level:3,board:'arduino-uno',
 title:'Play a Melody',tagline:'Map musical notes to frequencies and play Twinkle Twinkle.',
 steps:[
  {type:'explain',heading:'Notes as frequencies',
   content:'Musical notes are specific frequencies:\n\n#define C4 262\n#define D4 294\n#define E4 330\n#define F4 349\n#define G4 392\n#define A4 440\n#define B4 494\n\nStore melody and durations in arrays:\nint melody[] = {C4, C4, G4, G4};\nint durations[] = {400, 400, 400, 400};'},
  {type:'code',heading:'Hear Twinkle Twinkle',
   content:'Press Run.\n\nYou hear the first phrase of Twinkle Twinkle Little Star.\n\nTry: edit the melody[] and durations[] arrays to change the song!'},
  {type:'quiz',heading:'What is a semitone?',
   content:'Question: If C4 = 262Hz, approximately what is C#4 (one semitone higher)?\n\nType your answer (round to nearest whole number).',keywords:['277','278']},
 ],
 code:'#define C4 262\n#define D4 294\n#define E4 330\n#define F4 349\n#define G4 392\n#define A4 440\n\n// Twinkle Twinkle Little Star (first phrase)\nint melody[]    = {C4,C4,G4,G4,A4,A4,G4};\nint durations[] = {400,400,400,400,400,400,800};\nint notes = 7;\n\nvoid setup() { pinMode(8, OUTPUT); }\nvoid loop() {\n  for (int i=0; i<notes; i++) {\n    tone(8, melody[i]);\n    delay(durations[i]);\n    noTone(8);\n    delay(50); // gap between notes\n  }\n  delay(1000);\n}',
 components:[UNO,BUZ],wires:[]},

{id:'l23',num:23,level:3,board:'arduino-uno',
 title:'Button + Buzzer',tagline:'Press the button to play a note. Release to stop.',
 steps:[
  {type:'explain',heading:'Combining input and output',
   content:'Now combine everything you have learned:\n• Button on pin 2 (INPUT_PULLUP)\n• Buzzer on pin 8\n• LED on pin 13\n\nWhen button is pressed:\n  → LED lights\n  → Buzzer plays A4\n\nWhen released:\n  → LED off\n  → Buzzer stops\n\nThis is exactly how a simple doorbell works.'},
  {type:'wire',heading:'Wire all three',
   content:'Wire:\n1. Button → pin 2 and GND\n2. Buzzer → pin 8 and GND\n3. LED → 220Ω → pin 13 → GND'},
  {type:'code',heading:'Hold the button',
   content:'Press Run. Hold the button in the simulator.\n\nLED on + buzzer playing while held.\nRelease → both stop.'},
  {type:'quiz',heading:'What note plays?',
   content:'Question: What musical note corresponds to 440Hz?\n\nType your answer.',keywords:['a4','a','la']},
 ],
 code:'void setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(8, OUTPUT);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  if (digitalRead(2) == LOW) { // pressed\n    tone(8, 440);\n    digitalWrite(13, HIGH);\n  } else { // released\n    noTone(8);\n    digitalWrite(13, LOW);\n  }\n}',
 components:[UNO,BTN,BUZ,R220,LED],wires:[]},

// ═══ LEVEL 4: Sensor Projects (Arduino Nano) ═════════════════════════════
{id:'l31',num:31,level:4,board:'arduino-nano',
 title:'Arduino Nano Intro',tagline:'Meet the Arduino Nano — compact but powerful.',
 steps:[
  {type:'explain',heading:'Arduino Nano vs Uno',
   content:'The Arduino Nano has the SAME chip (ATmega328P) as the Uno but in a smaller form factor.\n\nSame features:\n• 14 digital pins\n• 8 analog pins (A0–A7, 2 more than Uno!)\n• Same programming language\n• USB Micro-B connector\n\nIdeal for breadboard projects because it fits directly on a breadboard.'},
  {type:'code',heading:'Blink works the same',
   content:'The same blink code works on Nano.\n\nPress Run. The LED on pin 13 blinks.\n\nThe Nano even has a built-in LED on pin 13, just like the Uno.'},
  {type:'quiz',heading:'What chip does Nano use?',
   content:'Question: What microcontroller chip does both the Arduino Uno and Nano use?\n\nType your answer.',keywords:['atmega328','atmega328p','328']},
 ],
 code:'// Same code works on Arduino Nano!\nvoid setup() { pinMode(13, OUTPUT); }\nvoid loop() {\n  digitalWrite(13, HIGH); delay(500);\n  digitalWrite(13, LOW);  delay(500);\n}',
 components:[NANO,R220,LED],wires:[]},

{id:'l32',num:32,level:4,board:'arduino-nano',
 title:'Temperature Sensor (NTC Thermistor)',tagline:'Read temperature with a resistor that changes with heat.',
 steps:[
  {type:'explain',heading:'What is a thermistor?',
   content:'A thermistor is a resistor whose resistance changes with temperature. NTC means Negative Temperature Coefficient:\n• Hotter → LOWER resistance\n• Colder → HIGHER resistance\n\nA 10kΩ NTC measures exactly 10,000Ω at 25°C. Thermistors are inside phone batteries, fever thermometers and air conditioners.'},
  {type:'explain',heading:'From voltage to °C',
   content:'The sensor module puts the thermistor in a voltage divider and outputs a voltage on OUT.\n\nThe sketch does three steps:\n1. analogRead() → voltage\n2. voltage → resistance of the thermistor\n3. resistance → temperature with the Beta equation (B = 3950)\n\nYou do not need to memorise the formula. readTempC() does it for you.'},
  {type:'wire',heading:'Trace the wires',
   content:'NTC VCC → Nano 5V\nNTC GND → Nano GND\nNTC OUT → Nano A1'},
  {type:'run',heading:'Read the temperature',
   content:'Press ▶ Run and open the Serial Monitor. It prints about 25°C.\n\nClick the sensor and drag its temperature slider. The reading follows.'},
  {type:'quiz',heading:'NTC behaviour',
   content:'Question: When an NTC thermistor gets hotter, does its resistance go up or down?\n\nType your answer.',keywords:['down','lower','decrease','less','drop']},
 ],
 code:NTC_SNIPPET+'\nvoid setup() { Serial.begin(9600); }\n\nvoid loop() {\n  float t = readTempC();\n  Serial.print("Temperature: ");\n  Serial.print(t, 1);\n  Serial.println(" C");\n  delay(1000);\n}',
 components:[NTC_PART(300,120)],wires:NTC_WIRES},

{id:'l33',num:33,level:4,board:'arduino-nano',
 title:'Temperature Alarm',tagline:'Trigger LED and buzzer when temperature crosses a threshold.',
 steps:[
  {type:'explain',heading:'Threshold-based alarm',
   content:'Most real-world sensors trigger actions when values cross thresholds.\n\nif (tempC > 30.0) {\n  digitalWrite(LED, HIGH);   // ALARM!\n  tone(BUZ, 1000);\n} else {\n  digitalWrite(LED, LOW);    // normal\n  noTone(BUZ);\n}\n\nThis pattern is used in thermostats, ovens and medical devices.'},
  {type:'wire',heading:'Trace the wires',
   content:'NTC: VCC → 5V, GND → GND, OUT → A1\nLED: pin 13 → 220Ω → LED A, LED C → GND\nBuzzer: pin 1 → pin 8, pin 2 → GND'},
  {type:'run',heading:'Test the alarm',
   content:'Press ▶ Run.\n\nClick the NTC sensor and drag the temperature above 30°C. The LED lights and the buzzer sounds. Drop below 30°C and both turn off.'},
  {type:'quiz',heading:'What is a threshold?',
   content:'Question: What is a "threshold" in the context of a sensor alarm?\n\nType your answer.',keywords:['limit','level','value','trigger','point','above','below']},
 ],
 code:NTC_SNIPPET+'\nconst int LED = 13;\nconst int BUZ = 8;\nconst float THRESHOLD = 30.0;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUZ, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  float t = readTempC();\n  Serial.print(t, 1); Serial.println(" C");\n  if (t > THRESHOLD) {\n    digitalWrite(LED, HIGH);\n    tone(BUZ, 1000);\n  } else {\n    digitalWrite(LED, LOW);\n    noTone(BUZ);\n  }\n  delay(500);\n}',
 components:[NTC_PART(300,220),R220,LED,{...BUZ,x:540,y:60}],
 wires:[...NTC_WIRES,
  {id:'wa1',start:{componentId:'arduino-nano',pinName:'13'},end:{componentId:'r1',pinName:'1'},color:'green',waypoints:[]},
  {id:'wa2',start:{componentId:'r1',pinName:'2'},end:{componentId:'led1',pinName:'A'},color:'green',waypoints:[]},
  {id:'wa3',start:{componentId:'led1',pinName:'C'},end:{componentId:'arduino-nano',pinName:'GND.1'},color:'black',waypoints:[]},
  {id:'wa4',start:{componentId:'arduino-nano',pinName:'8'},end:{componentId:'buz1',pinName:'1'},color:'orange',waypoints:[]},
  {id:'wa5',start:{componentId:'buz1',pinName:'2'},end:{componentId:'arduino-nano',pinName:'GND.1'},color:'black',waypoints:[]},
 ]},
// ═══ LEVEL 5: Final Projects (Mixed Boards) ═══════════════════════════════
{id:'l41',num:41,level:5,board:'arduino-uno',
 title:'Plan the Doorbell',tagline:'Plan before you build: inputs, outputs, states.',
 steps:[
  {type:'explain',heading:'Engineering design process',
   content:'Real products are designed, not guessed.\n\n1. DEFINE: What should it do?\n2. INPUTS: What sensors/buttons?\n3. OUTPUTS: What LEDs/buzzers/displays?\n4. STATES: What modes can it be in?\n5. TRANSITIONS: What triggers state changes?\n\nFor our doorbell:\n• Input: button on pin 2\n• Output: LED on 13, buzzer on 8\n• States: IDLE, RINGING\n• Transition: button press → RINGING; melody end → IDLE'},
  {type:'explain',heading:'The chime design',
   content:'Classic 2-note doorbell: D5 then A4\n\nvoid chime() {\n  tone(8, 587); // D5\n  delay(150);\n  noTone(8);\n  delay(50);\n  tone(8, 440); // A4\n  delay(400);\n  noTone(8);\n}\n\nThe ring() function:\n  1. LED on\n  2. Play chime()\n  3. LED off'},
  {type:'quiz',heading:'Why plan first?',
   content:'Question: Why should you create a state diagram BEFORE writing code?\n\nType your answer.',keywords:['design','understand','plan','clear','structure','know what','prevent']},
 ],
 code:'// Doorbell plan:\n// Input: button pin 2 (INPUT_PULLUP)\n// Output: LED pin 13, buzzer pin 8\n// States: IDLE, RINGING\n// Transition: falling edge → RINGING; end of chime → IDLE\nvoid setup() {}\nvoid loop() {}',
 components:[UNO,BTN,R220,LED,BUZ],wires:[]},

{id:'l42',num:42,level:5,board:'arduino-uno',
 title:'Build the Doorbell',tagline:'Wire and code the complete doorbell.',
 steps:[
  {type:'wire',heading:'Wire the doorbell',
   content:'Wire all 3 components:\n1. Button: pin 1 → Arduino pin 2, pin 2 → GND\n2. LED: pin 13 → 220Ω → LED A, LED C → GND\n3. Buzzer: + → pin 8, − → GND'},
  {type:'code',heading:'Complete doorbell sketch',
   content:'Read the sketch. It uses edge detection, a chime() function, and a ring() function.\n\nPress Run. Click the button.\n\nHear the two-note chime! LED flashes.\n\nTry changing the notes in chime(): 587→523 (C5), 440→349 (F4)'},
  {type:'run',heading:'Make it your own',
   content:'Customise your doorbell:\n• Add more notes to chime()\n• Change timing in ring()\n• Add a second button for a different sound\n• Make the LED blink during the chime instead of solid on'},
  {type:'quiz',heading:'Describe the flow',
   content:'Question: Describe what happens from when the button is pressed to when the LED turns off.\n\nType your answer.',keywords:['edge','press','ring','chime','melody','LED','off']},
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
  Serial.begin(9600);
  Serial.println("Doorbell ready!");
}
void loop() {
  bool cur = digitalRead(2);
  if (cur == LOW && last == HIGH) {
    Serial.println("DING DONG!");
    ring();
  }
  last = cur;
}`,
 components:[UNO,BTN,R220,LED,BUZ],wires:[]},

{id:'l43',num:43,level:5,board:'arduino-uno',
 title:'Upload to Real Arduino',tagline:'Flash your sketch to a physical Arduino Uno board.',
 steps:[
  {type:'explain',heading:'What you need',
   content:'To run on real hardware:\n• Arduino Uno board\n• USB Type-B cable (square connector)\n• Arduino IDE (free, arduino.cc)\n• 220Ω resistor, LED, jumper wires\n• A breadboard (helpful)'},
  {type:'explain',heading:'Upload steps',
   content:'1. Connect Arduino to computer via USB\n2. Open Arduino IDE\n3. Paste your sketch\n4. Tools → Board → Arduino Uno\n5. Tools → Port → select your COM port\n6. Click Upload (→ arrow button)\n\nThe IDE compiles and uploads. You\'ll see the built-in TX/RX LEDs flash during upload.'},
  {type:'explain',heading:'Breadboard wiring',
   content:'On a real breadboard:\n• Rows connect horizontally\n• Power rails run vertically\n\nWiring for blink:\n• Arduino pin 13 → 220Ω resistor\n• Other resistor leg → LED longer leg (anode)\n• LED shorter leg (cathode) → GND rail\n• GND rail → Arduino GND'},
  {type:'quiz',heading:'What USB connector?',
   content:'Question: What type of USB connector does the Arduino Uno use?\n\nType your answer.',keywords:['type b','usb b','square','usb-b','b type']},
 ],
 code:`// Works on a REAL Arduino Uno!
// 1. Wire: pin 13 → 220Ω → LED long leg → LED short leg → GND
// 2. Open Arduino IDE
// 3. Tools → Board → Arduino Uno
// 4. Tools → Port → your COM port
// 5. Click the Upload button (→)

void setup() {
  pinMode(13, OUTPUT);
}
void loop() {
  digitalWrite(13, HIGH);
  delay(500);
  digitalWrite(13, LOW);
  delay(500);
}`,
 components:[UNO,R220,LED],wires:W_LED},

]; // end BASE_LESSONS

// All 50 lessons, ordered by number. Lessons 24-30, 34-40 and 44-50 live in ustaad/lessonsExtra.ts.
export const LESSONS: UstaadLesson[] = [...BASE_LESSONS, ...EXTRA_LESSONS].sort((a, b) => a.num - b.num);

// ── Starting a lesson ──────────────────────────────────────────────────────

/** Loads a lesson's board, parts, wires and sketch into Velxio and tells the Ustaad panel. */
export async function startLesson(lesson: UstaadLesson): Promise<void> {
  clearWorkspaceForStarter();
  await loadExample({
    id: `ustaad-${lesson.id}`,
    title: lesson.title,
    description: lesson.tagline,
    category: 'basics',
    difficulty: 'beginner',
    boardType: lesson.board as ExampleProject['boardType'],
    code: lesson.code,
    components: lesson.components as ExampleProject['components'],
    wires: lesson.wires as ExampleProject['wires'],
    // The DHT22 lesson needs this library; loadExample installs it if missing.
    libraries: lesson.code.includes('<DHT.h>') ? ['DHT sensor library'] : lesson.code.includes('<Servo.h>') ? ['Servo'] : undefined,
  });
  dispatchLessonEvent(lesson);
}

/** Ask the editor page to open the lesson picker (EditorPage listens for this). */
export function openLessonPicker(): void {
  window.dispatchEvent(new CustomEvent('ustaad:open-picker'));
}

// ── Types and helpers ──────────────────────────────────────────────────────

interface NewProjectDialogProps { isOpen: boolean; onClose: () => void; }

const LEVEL_INFO: Record<number,{label:string;color:string;desc:string}> = {
  1:{label:'Level 1',color:'#7c6af7',desc:'First Circuit — LED, blink, variables, functions'},
  2:{label:'Level 2',color:'#06b6d4',desc:'Push Button — input, state machines, millis()'},
  3:{label:'Level 3',color:'#22c55e',desc:'Sound & Analog — buzzer, melodies, potentiometer, PWM, RGB LED, servo'},
  4:{label:'Level 4',color:'#f97316',desc:'Sensors on Arduino Nano — light, temperature, distance, motion, humidity'},
  5:{label:'Level 5',color:'#ec4899',desc:'Boards & Projects — Arduino Mega, ESP32, debugging, real hardware, capstone'},
};

const BOARD_SHORT: Record<UstaadLesson['board'], string> = {
  'arduino-uno':'Uno', 'arduino-nano':'Nano', 'arduino-mega':'Mega', 'esp32':'ESP32', 'raspberry-pi-pico':'Pico',
};

function useProgress(): Progress {
  const [p, setP] = React.useState<Progress>(getProgress);
  React.useEffect(() => {
    const on = () => setP(getProgress());
    window.addEventListener(PROGRESS_EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(PROGRESS_EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return p;
}

// ── Lesson card ────────────────────────────────────────────────────────────

function LessonCard({lesson,onSelect,disabled,done,locked}:{lesson:UstaadLesson;onSelect:(l:UstaadLesson)=>void;disabled:boolean;done:boolean;locked:boolean}) {
  const [hov,setHov]=React.useState(false);
  const color = LEVEL_INFO[lesson.level].color;
  const active = hov && !locked && !disabled;
  return (
    <button disabled={disabled||locked} onClick={()=>onSelect(lesson)}
      onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      title={locked ? `Earn ${LEVEL_UNLOCK[lesson.level]} points to unlock ${LEVEL_INFO[lesson.level].label}` : lesson.tagline}
      style={{display:'flex',flexDirection:'column',gap:6,padding:'14px 16px',textAlign:'left',position:'relative',
        background:active?`color-mix(in srgb,${color} 10%,var(--color-bg-inset))`:'var(--color-bg-inset)',
        border:`1px solid ${active?color:done?`${color}80`:'var(--color-border-default)'}`,
        borderRadius:10,cursor:locked||disabled?'not-allowed':'pointer',fontFamily:'inherit',
        opacity:locked?0.45:1,transition:'all 0.15s',transform:active?'translateY(-2px)':'none',
        boxShadow:active?`0 4px 16px ${color}30`:'none'}}>
      <div style={{display:'flex',alignItems:'center',gap:6}}>
        <span style={{fontSize:10,fontWeight:800,color,background:`${color}18`,padding:'2px 7px',borderRadius:8,letterSpacing:.5}}>
          L{lesson.num}
        </span>
        <span style={{fontSize:10,fontWeight:600,color:'var(--wb-8)',border:'1px solid var(--color-border-default)',padding:'1px 6px',borderRadius:8}}>
          {BOARD_SHORT[lesson.board]}
        </span>
        <span style={{marginLeft:'auto',fontSize:11,fontWeight:700,color:done?'#22c55e':'var(--wb-7)'}}>
          {locked ? '🔒' : done ? '✓ Done' : `${lesson.steps.length} steps`}
        </span>
      </div>
      <span style={{fontSize:13,fontWeight:700,color:'var(--color-fg-default)',lineHeight:1.3}}>{lesson.title}</span>
      <span style={{fontSize:11,color:'var(--wb-8)',lineHeight:1.4}}>{lesson.tagline}</span>
    </button>
  );
}

// ── Main picker ────────────────────────────────────────────────────────────

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({isOpen,onClose}) => {
  const [loading,setLoading]=React.useState<string|null>(null);
  const [activeLevel,setActiveLevel]=React.useState<1|2|3|4|5>(1);
  const progress = useProgress();
  const points = totalPoints(progress);
  const doneCount = Object.keys(progress.completed).length;

  const handleSelect = async (lesson: UstaadLesson) => {
    setLoading(lesson.id);
    try {
      await startLesson(lesson);
    } finally {
      setLoading(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  const lessonsInLevel = LESSONS.filter(l=>l.level===activeLevel);
  const levelUnlocked = isLevelUnlocked(activeLevel, progress);

  return createPortal(
    <div style={{position:'fixed',inset:0,background:'var(--color-bg-canvas)',zIndex:300,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      {/* Header */}
      <div style={{padding:'24px 32px 20px',borderBottom:'1px solid var(--color-border-default)',background:'var(--color-bg-inset)',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',alignItems:'flex-end',gap:16,flexWrap:'wrap'}}>
          <div>
            <h1 style={{fontSize:32,fontWeight:800,color:'var(--color-action-primary)',letterSpacing:-1,marginBottom:4}}>
              उस्ताद &nbsp;Ustaad
            </h1>
            <p style={{fontSize:14,color:'var(--wb-9)',maxWidth:520,lineHeight:1.5}}>
              Learn electronics &amp; Arduino from zero, in Tamil, Hindi or English. Pick a lesson: Ustaad explains
              the idea, you wire it, read the code, run it in the simulator, then answer a quick quiz.
            </p>
          </div>
          <div style={{display:'flex',gap:10,marginLeft:'auto'}}>
            <Stat label="Points" value={points} />
            <Stat label="Lessons done" value={`${doneCount}/50`} />
            {onClose && (
              <button onClick={onClose} style={{alignSelf:'center',background:'transparent',border:'1px solid var(--color-border-default)',
                color:'var(--wb-9)',borderRadius:8,padding:'8px 14px',cursor:'pointer',fontFamily:'inherit',fontSize:12}}>
                Close ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Level tabs */}
      <div style={{padding:'0 32px',borderBottom:'1px solid var(--color-border-default)',background:'var(--color-bg-inset)',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',gap:0,overflowX:'auto'}}>
          {([1,2,3,4,5] as const).map(lv=>{
            const info = LEVEL_INFO[lv];
            const active = activeLevel===lv;
            const unlocked = isLevelUnlocked(lv, progress);
            const done = LESSONS.filter(l=>l.level===lv && progress.completed[l.id]).length;
            return (
              <button key={lv} onClick={()=>setActiveLevel(lv)} style={{
                padding:'10px 18px',border:'none',borderBottom:`2px solid ${active?info.color:'transparent'}`,
                background:'transparent',color:active?info.color:'var(--wb-8)',fontFamily:'inherit',fontSize:13,
                fontWeight:active?700:400,cursor:'pointer',transition:'all 0.15s',whiteSpace:'nowrap'}}>
                <span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:info.color,marginRight:7,verticalAlign:'middle'}}/>
                {info.label} {unlocked ? <span style={{fontSize:11,opacity:.7}}>({done}/10)</span> : '🔒'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Level description + lock notice */}
      <div style={{padding:'12px 32px',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
          <span style={{fontSize:13,color:'var(--wb-8)',fontStyle:'italic'}}>{LEVEL_INFO[activeLevel].desc}</span>
          {!levelUnlocked && (
            <span style={{fontSize:12,color:'#f97316'}}>
              🔒 Earn {LEVEL_UNLOCK[activeLevel]} points to unlock (you have {points}).
            </span>
          )}
          <label style={{marginLeft:'auto',fontSize:11,color:'var(--wb-7)',display:'flex',gap:6,alignItems:'center',cursor:'pointer'}}>
            <input type="checkbox" checked={progress.unlockAll} onChange={e=>setUnlockAll(e.target.checked)} />
            Unlock all levels (teacher / demo mode)
          </label>
        </div>
      </div>

      {/* Lesson grid */}
      <div style={{flex:1,overflowY:'auto',padding:'0 32px 40px'}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(230px,1fr))',gap:12}}>
          {lessonsInLevel.map(l=>(
            <LessonCard key={l.id} lesson={l} onSelect={handleSelect} disabled={loading!==null}
              done={!!progress.completed[l.id]} locked={!levelUnlocked}/>
          ))}
        </div>
        <div style={{maxWidth:1040,margin:'28px auto 0',display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',
          fontSize:11,color:'var(--wb-7)'}}>
          <span>AI teaching by Sarvam:</span>
          {['Sarvam 105B · tutor chat','Bulbul · voice','Saaras · speech input','Mayura · Hindi/Tamil lessons','Prism · quiz grading'].map(p=>(
            <span key={p} style={{border:'1px solid var(--color-border-default)',padding:'2px 8px',borderRadius:8}}>{p}</span>
          ))}
          <span style={{marginLeft:'auto'}}>Simulator: Velxio (AGPLv3) · wokwi-elements · avr8js</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};

function Stat({label,value}:{label:string;value:React.ReactNode}) {
  return (
    <div style={{background:'var(--color-bg-canvas)',border:'1px solid var(--color-border-default)',borderRadius:10,padding:'8px 14px',minWidth:92}}>
      <div style={{fontSize:20,fontWeight:800,color:'var(--color-fg-default)'}}>{value}</div>
      <div style={{fontSize:10,color:'var(--wb-7)',textTransform:'uppercase',letterSpacing:.5}}>{label}</div>
    </div>
  );
}