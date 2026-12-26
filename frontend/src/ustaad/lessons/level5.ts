// Level 5: Final Projects (Mixed Boards). Lessons data (schema v2).
import type { LessonV2 } from '../core/types';
import { toV2, type LessonV1 } from './schema';
import { LESSON_META } from './meta';
import { UNO, R220, LED, BTN, BUZ, W_LED } from './parts';
import { w, part, B, ESP, NTC_CODE } from './extraHelpers';

const RAW: LessonV1[] = [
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

// ═══ LEVEL 5 (continued): New boards, debugging and the capstone ═══════════
{id:'l44',num:44,level:5,board:'arduino-mega',
 title:'Meet the Arduino Mega',tagline:'54 pins for big projects. Build a 6-LED running light.',
 steps:[
  {type:'explain',heading:'Arduino Mega 2560',
   content:'When the Uno runs out of pins, engineers use the Mega:\n• ATmega2560 chip, 256 KB flash (8× the Uno)\n• 54 digital pins, 15 with PWM\n• 16 analog inputs\n• 4 hardware serial ports\n\nThe code is the same Arduino C++. 3D printers often run on a Mega.'},
  {type:'wire',heading:'Trace the wires',
   content:'Pins 22, 24, 26, 28, 30, 32 each go through a 220Ω resistor to an LED anode. All cathodes go to GND.\n\nThose pins do not exist on an Uno.'},
  {type:'code',heading:'Arrays of pins',
   content:'Instead of six variables we store the pins in an array and use a for loop:\n\nint pins[] = {22, 24, 26, 28, 30, 32};\n\nPress ▶ Run to see the light run back and forth.'},
  {type:'quiz',heading:'Mega pins',
   content:'Question: How many digital pins does the Arduino Mega have?\n\nType your answer.',keywords:['54']},
 ],
 code:'int pins[] = {22, 24, 26, 28, 30, 32};\nconst int N = 6;\n\nvoid setup() {\n  for (int i = 0; i < N; i++) pinMode(pins[i], OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < N; i++) {\n    digitalWrite(pins[i], HIGH);\n    delay(120);\n    digitalWrite(pins[i], LOW);\n  }\n  for (int i = N - 2; i > 0; i--) {\n    digitalWrite(pins[i], HIGH);\n    delay(120);\n    digitalWrite(pins[i], LOW);\n  }\n}',
 components:[0,1,2,3,4,5].flatMap(i=>[
   part('wokwi-resistor',`r${i}`,420,40+i*50,{value:'220'}),
   part('wokwi-led',`led${i}`,540,20+i*50,{color:['red','orange','yellow','green','blue','purple'][i]}),
 ]),
 wires:[0,1,2,3,4,5].flatMap(i=>[
   w(B,String(22+i*2),`r${i}`,'1'),
   w(`r${i}`,'2',`led${i}`,'A'),
   w(`led${i}`,'C',B,'GND.1','black'),
 ])},

{id:'l45',num:45,level:5,board:'arduino-mega',
 title:'Traffic Light Controller',tagline:'Program a real traffic-light sequence with timing.',
 steps:[
  {type:'explain',heading:'A sequence of states',
   content:'An Indian road signal cycles through states:\n1. GREEN  — go (5 s)\n2. YELLOW — slow down (2 s)\n3. RED    — stop (5 s)\n\nEach state sets the three lights, then waits. This is a finite state machine, the same idea you used for the doorbell.'},
  {type:'wire',heading:'Trace the wires',
   content:'Pin 22 → 220Ω → red LED\nPin 24 → 220Ω → yellow LED\nPin 26 → 220Ω → green LED\nAll cathodes → GND'},
  {type:'run',heading:'Run the junction',
   content:'Press ▶ Run. Watch the cycle and the state names in the Serial Monitor.\n\nTry: add a pedestrian button on pin 2 that shortens the green phase.'},
  {type:'quiz',heading:'After yellow',
   content:'Question: Which light comes right after yellow in this sequence?\n\nType your answer.',keywords:['red']},
 ],
 code:'const int RED = 22, YELLOW = 24, GREEN = 26;\n\nvoid lights(int r, int y, int g) {\n  digitalWrite(RED, r);\n  digitalWrite(YELLOW, y);\n  digitalWrite(GREEN, g);\n}\n\nvoid setup() {\n  pinMode(RED, OUTPUT);\n  pinMode(YELLOW, OUTPUT);\n  pinMode(GREEN, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  Serial.println("GREEN");  lights(LOW, LOW, HIGH); delay(5000);\n  Serial.println("YELLOW"); lights(LOW, HIGH, LOW); delay(2000);\n  Serial.println("RED");    lights(HIGH, LOW, LOW); delay(5000);\n}',
 components:[
   part('wokwi-resistor','rr',420,60,{value:'220'}),part('wokwi-led','ledr',540,40,{color:'red'}),
   part('wokwi-resistor','ry',420,130,{value:'220'}),part('wokwi-led','ledy',540,110,{color:'yellow'}),
   part('wokwi-resistor','rg',420,200,{value:'220'}),part('wokwi-led','ledg',540,180,{color:'green'}),
 ],
 wires:[
   w(B,'22','rr','1','red'),w('rr','2','ledr','A','red'),w('ledr','C',B,'GND.1','black'),
   w(B,'24','ry','1','yellow'),w('ry','2','ledy','A','yellow'),w('ledy','C',B,'GND.1','black'),
   w(B,'26','rg','1','green'),w('rg','2','ledg','A','green'),w('ledg','C',B,'GND.1','black'),
 ]},

{id:'l46',num:46,level:5,board:'esp32',
 title:'Meet the ESP32',tagline:'A 240 MHz board with built-in Wi-Fi and Bluetooth.',
 steps:[
  {type:'explain',heading:'Why ESP32?',
   content:'The ESP32 is the most popular board for Internet-of-Things projects:\n• Dual-core 240 MHz CPU (15× faster than the Uno)\n• Built-in Wi-Fi and Bluetooth\n• Runs at 3.3V, NOT 5V\n\nYou still write Arduino code: setup(), loop(), pinMode(), digitalWrite().\n\nPins are called GPIO numbers. The on-board LED is usually on GPIO 2.'},
  {type:'wire',heading:'Trace the wires',
   content:'GPIO 2 → 220Ω → LED anode\nLED cathode → GND\n\nAt 3.3V the LED is a little dimmer than on an Uno, and that is normal.'},
  {type:'run',heading:'Blink on ESP32',
   content:'Press ▶ Run. The first ESP32 compile takes longer than an Uno compile because the toolchain is bigger.\n\nThe Serial Monitor prints the chip speed.'},
  {type:'quiz',heading:'ESP32 voltage',
   content:'Question: At what voltage do the ESP32 pins work?\n\nType your answer.',keywords:['3.3','3v3','3.3v']},
 ],
 code:'const int LED = 2;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(115200);\n  Serial.print("ESP32 running at ");\n  Serial.print(getCpuFrequencyMhz());\n  Serial.println(" MHz");\n}\n\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}',
 components:[part('wokwi-resistor','r1',360,120,{value:'220'}),part('wokwi-led','led1',470,100,{color:'green'})],
 wires:[w(ESP,'2','r1','1'),w('r1','2','led1','A'),w('led1','C',ESP,'GND','black')]},

{id:'l47',num:47,level:5,board:'esp32',
 title:'ESP32 Touch-free Button',tagline:'Read a button on the ESP32 and count the presses.',
 steps:[
  {type:'explain',heading:'Same code, new board',
   content:'Everything you learned in Level 2 works on the ESP32:\n• INPUT_PULLUP keeps the pin HIGH until pressed\n• Edge detection counts each press once\n\nThe only differences are the pin numbers (GPIO 4 and GPIO 2) and the faster serial speed (115200 baud).'},
  {type:'wire',heading:'Trace the wires',
   content:'Button: one side → GPIO 4, other side → GND\nLED: GPIO 2 → 220Ω → LED A, LED C → GND'},
  {type:'run',heading:'Count presses',
   content:'Press ▶ Run, then click the button several times. The LED toggles and the Serial Monitor shows the count.'},
  {type:'quiz',heading:'Pull-up',
   content:'Question: With INPUT_PULLUP, what does digitalRead() return while the button is pressed?\n\nType your answer.',keywords:['low','0']},
 ],
 code:'const int BTN = 4;\nconst int LED = 2;\nbool last = HIGH;\nbool ledOn = false;\nint presses = 0;\n\nvoid setup() {\n  pinMode(BTN, INPUT_PULLUP);\n  pinMode(LED, OUTPUT);\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  bool now = digitalRead(BTN);\n  if (now == LOW && last == HIGH) {\n    presses++;\n    ledOn = !ledOn;\n    digitalWrite(LED, ledOn);\n    Serial.print("Presses: ");\n    Serial.println(presses);\n    delay(30);   // debounce\n  }\n  last = now;\n}',
 components:[part('wokwi-pushbutton','btn1',360,220),part('wokwi-resistor','r1',360,120,{value:'220'}),part('wokwi-led','led1',470,100,{color:'blue'})],
 wires:[w(ESP,'4','btn1','1.l','yellow'),w('btn1','2.l',ESP,'GND','black'),w(ESP,'2','r1','1'),w('r1','2','led1','A'),w('led1','C',ESP,'GND','black')]},

{id:'l48',num:48,level:5,board:'arduino-uno',
 title:'Learn from Mistakes: Debugging',tagline:'This sketch has 3 bugs. Find and fix them with the AI teacher.',
 steps:[
  {type:'explain',heading:'Every engineer debugs',
   content:'Most of an engineer\'s time goes into finding mistakes. There are two kinds:\n\n1. COMPILE errors — the code is not valid C++ (missing ; or a misspelt name). The compiler tells you the line.\n2. LOGIC errors — the code compiles but does the wrong thing (forgot pinMode, wrong pin).\n\nRead the error message from the top. The first error often causes the others.'},
  {type:'code',heading:'Press Run and read the error',
   content:'The sketch on the left has 3 bugs:\n• a missing semicolon\n• a misspelt function name\n• a missing pinMode()\n\nPress ▶ Run. When the compile error appears, click "Explain error" in the Ustaad panel and the AI explains it in your language.'},
  {type:'run',heading:'Fix them one by one',
   content:'Fix one error, then press Run again.\n\nAfter the compile errors are gone the LED still does not light. That is the logic bug. Ask the AI: "Why is my LED not blinking?"'},
  {type:'quiz',heading:'Which error first?',
   content:'Question: When the compiler shows many errors, which one should you fix first?\n\nType your answer.',keywords:['first','top','earliest']},
 ],
 code:'// This sketch has 3 bugs. Find them!\nconst int LED = 13\n\nvoid setup() {\n  // Bug hint: something is missing here\n}\n\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  dealy(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}',
 components:[part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'red'})],
 wires:[w(B,'13','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black')]},

{id:'l49',num:49,level:5,board:'arduino-uno',
 title:'Capstone Part 1: Smart Home Plan',tagline:'Design a room that reacts to light, motion and temperature.',
 steps:[
  {type:'explain',heading:'The brief',
   content:'Your capstone is a smart room controller:\n• When someone enters (PIR) and it is dark (LDR) → light on\n• When it is hot (NTC above 30°C) → fan LED on\n• Status printed to the Serial Monitor\n\nThree inputs, two outputs, one sketch.'},
  {type:'explain',heading:'Plan the pins',
   content:'Inputs:\n• PIR OUT → pin 4\n• LDR AO → A0\n• NTC OUT → A1\n\nOutputs:\n• Room light LED → pin 13\n• Fan LED → pin 9 (PWM)\n\nWrite this table down before you wire anything. A pin plan prevents two parts fighting for one pin.'},
  {type:'wire',heading:'Inspect the parts',
   content:'All parts are on the canvas and wired according to the pin plan. Trace every wire against the table.\n\nThe sketch only prints the sensor readings so you can check each input works before writing the logic.'},
  {type:'quiz',heading:'Combine conditions',
   content:'Question: Which C++ operator means "both conditions must be true" (motion AND dark)?\n\nType your answer.',keywords:['&&','and']},
 ],
 code:NTC_CODE+'\nvoid setup() {\n  pinMode(4, INPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  bool motion = digitalRead(4) == HIGH;\n  int light = map(analogRead(A0), 0, 1023, 100, 0);\n  float t = readTempC();\n  Serial.print("motion="); Serial.print(motion);\n  Serial.print("  light="); Serial.print(light);\n  Serial.print("%  temp="); Serial.println(t, 1);\n  delay(500);\n}',
 components:[
   part('wokwi-pir-motion-sensor','pir1',300,230),part('wokwi-photoresistor-sensor','ldr1',420,250),part('wokwi-ntc-temperature-sensor','ntc1',560,250,{temperature:'25'}),
   part('wokwi-resistor','r1',360,60,{value:'220'}),part('wokwi-led','led1',470,40,{color:'white'}),
   part('wokwi-resistor','r2',360,130,{value:'220'}),part('wokwi-led','led2',470,110,{color:'blue'}),
 ],
 wires:[
   w(B,'5V','pir1','VCC','red'),w(B,'GND.2','pir1','GND','black'),w(B,'4','pir1','OUT','yellow'),
   w(B,'5V','ldr1','VCC','red'),w(B,'GND.2','ldr1','GND','black'),w(B,'A0','ldr1','AO','purple'),
   w(B,'5V','ntc1','VCC','red'),w(B,'GND.2','ntc1','GND','black'),w(B,'A1','ntc1','OUT','purple'),
   w(B,'13','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black'),
   w(B,'9','r2','1'),w('r2','2','led2','A'),w('led2','C',B,'GND.1','black'),
 ]},

{id:'l50',num:50,level:5,board:'arduino-uno',
 title:'Capstone Part 2: Smart Home Build',tagline:'Finish the controller and graduate from Ustaad.',
 steps:[
  {type:'explain',heading:'The logic',
   content:'Now add the decisions:\n\nif (motion && light < 30) roomLight ON\nelse roomLight OFF\n\nfan = map(temp, 25, 35, 0, 255), constrained to 0–255\n\nThis uses inputs (Level 2), analog (Level 3), sensors (Level 4) and planning (Level 5).'},
  {type:'run',heading:'Test every case',
   content:'Press ▶ Run and test each situation:\n1. Motion + dark → white LED on\n2. Motion + bright → white LED off\n3. No motion + dark → white LED off\n4. Raise temperature to 35°C → blue fan LED at full\n\nTesting every combination is how engineers know a product works.'},
  {type:'explain',heading:'You graduated!',
   content:'You have completed all 50 Ustaad lessons.\n\nNext steps:\n• Build this on a real Arduino (see Lesson 43)\n• Add Wi-Fi with an ESP32 and control the room from your phone\n• Teach a friend — explaining is the best way to learn'},
  {type:'quiz',heading:'Final question',
   content:'Question: In your own words, why do we test every combination of inputs?\n\nType your answer.',keywords:['all','every','case','bug','work','sure','combination','correct']},
 ],
 code:NTC_CODE+'\nconst int PIR = 4, ROOM = 13, FAN = 9;\n\nvoid setup() {\n  pinMode(PIR, INPUT);\n  pinMode(ROOM, OUTPUT);\n  pinMode(FAN, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  bool motion = digitalRead(PIR) == HIGH;\n  int light = map(analogRead(A0), 0, 1023, 100, 0);\n  float t = readTempC();\n\n  digitalWrite(ROOM, (motion && light < 30) ? HIGH : LOW);\n\n  int fan = constrain(map((int)t, 25, 35, 0, 255), 0, 255);\n  analogWrite(FAN, fan);\n\n  Serial.print("motion="); Serial.print(motion);\n  Serial.print(" light="); Serial.print(light);\n  Serial.print("% temp="); Serial.print(t, 1);\n  Serial.print(" fan="); Serial.println(fan);\n  delay(300);\n}',
 components:[
   part('wokwi-pir-motion-sensor','pir1',300,230),part('wokwi-photoresistor-sensor','ldr1',420,250),part('wokwi-ntc-temperature-sensor','ntc1',560,250,{temperature:'25'}),
   part('wokwi-resistor','r1',360,60,{value:'220'}),part('wokwi-led','led1',470,40,{color:'white'}),
   part('wokwi-resistor','r2',360,130,{value:'220'}),part('wokwi-led','led2',470,110,{color:'blue'}),
 ],
 wires:[
   w(B,'5V','pir1','VCC','red'),w(B,'GND.2','pir1','GND','black'),w(B,'4','pir1','OUT','yellow'),
   w(B,'5V','ldr1','VCC','red'),w(B,'GND.2','ldr1','GND','black'),w(B,'A0','ldr1','AO','purple'),
   w(B,'5V','ntc1','VCC','red'),w(B,'GND.2','ntc1','GND','black'),w(B,'A1','ntc1','OUT','purple'),
   w(B,'13','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black'),
   w(B,'9','r2','1'),w('r2','2','led2','A'),w('led2','C',B,'GND.1','black'),
 ]},
];

export const level5: LessonV2[] = RAW.map((l) => toV2(l, LESSON_META[l.id]));
