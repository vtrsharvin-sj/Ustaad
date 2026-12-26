// Ustaad lessons 24-30, 34-40 and 44-50.
// Lessons 1-23, 31-33 and 41-43 live in components/editor/NewProjectDialog.tsx.
// Every circuit here is pre-wired so it runs as soon as the learner presses Run;
// the 'wire' step asks the learner to trace each wire and explain it.
import type { UstaadLesson } from '../editor/NewProjectDialog';

type Wire = UstaadLesson['wires'][number];
type Part = UstaadLesson['components'][number];

let wireSeq = 0;
function w(from: string, fromPin: string, to: string, toPin: string, color = 'green'): Wire {
  wireSeq += 1;
  return {
    id: `ux-w${wireSeq}`,
    start: { componentId: from, pinName: fromPin },
    end: { componentId: to, pinName: toPin },
    color,
    waypoints: [],
  };
}
function part(type: string, id: string, x: number, y: number, properties: Record<string, unknown> = {}): Part {
  return { type, id, x, y, properties };
}

// Board ids follow Velxio's rule: the first board of a kind gets the kind as id.
// loadExample remaps any board reference to the live board, so 'arduino-uno'
// is safe to use for every AVR lesson.
const B = 'arduino-uno';
const ESP = 'esp32';

const NTC_CODE = `// NTC thermistor temperature (10k, B = 3950)
#define NTC_PIN A1
const float VCC = 5.0;
const float SERIES_R = 10000.0;
const float NOM_R = 10000.0;
const float B_COEFF = 3950.0;
const float NOM_TEMP_K = 298.15;

float readTempC() {
  int raw = analogRead(NTC_PIN);
  float v = raw * (VCC / 1023.0);
  float r = SERIES_R * v / (VCC - v);
  float st = log(r / NOM_R) / B_COEFF + 1.0 / NOM_TEMP_K;
  return (1.0 / st) - 273.15;
}
`;

export const EXTRA_LESSONS: UstaadLesson[] = [
// ═══ LEVEL 3 (continued): Analog, PWM and motion ═══════════════════════════
{id:'l24',num:24,level:3,board:'arduino-uno',
 title:'Potentiometer + analogRead()',tagline:'Turn a knob and read a number from 0 to 1023.',
 steps:[
  {type:'explain',heading:'What is a potentiometer?',
   content:'A potentiometer (pot) is a resistor with a knob. It has 3 pins:\n• VCC — connect to 5V\n• GND — connect to ground\n• SIG — the middle "wiper" pin\n\nTurning the knob moves the wiper, so SIG outputs any voltage between 0V and 5V. Volume knobs on old radios are potentiometers.'},
  {type:'explain',heading:'analogRead()',
   content:'Digital pins only know HIGH or LOW. Analog pins A0–A5 measure a voltage and turn it into a number:\n\n0V  → 0\n2.5V → about 512\n5V  → 1023\n\nint value = analogRead(A0);\n\nThe Uno uses a 10-bit converter, so there are 2^10 = 1024 possible values.'},
  {type:'wire',heading:'Trace the wires',
   content:'The circuit is already wired:\n1. Pot VCC → Arduino 5V\n2. Pot GND → Arduino GND\n3. Pot SIG → Arduino A0\n\nClick each wire to see where it goes.'},
  {type:'run',heading:'Turn the knob',
   content:'Press ▶ Run and open the Serial Monitor.\n\nClick the potentiometer and drag the knob. Watch the number change between 0 and 1023.'},
  {type:'quiz',heading:'Half way',
   content:'Question: If the knob is exactly in the middle, roughly what does analogRead() return?\n\nType your answer.',keywords:['512','511','510','513','half']},
 ],
 code:'void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int value = analogRead(A0);   // 0..1023\n  Serial.print("Pot value: ");\n  Serial.println(value);\n  delay(200);\n}',
 components:[part('wokwi-potentiometer','pot1',320,80)],
 wires:[w(B,'5V','pot1','VCC','red'),w(B,'GND.1','pot1','GND','black'),w(B,'A0','pot1','SIG','blue')]},

{id:'l25',num:25,level:3,board:'arduino-uno',
 title:'Fade an LED with PWM',tagline:'analogWrite() makes an LED glow smoothly brighter and dimmer.',
 steps:[
  {type:'explain',heading:'What is PWM?',
   content:'PWM (Pulse Width Modulation) switches a pin ON and OFF very fast — about 490 times per second.\n\nIf the pin is ON half the time, the LED looks half as bright. Your eye averages the flicker.\n\nanalogWrite(pin, value) takes a value from 0 (always off) to 255 (always on).\n\nOnly pins marked with ~ support PWM: 3, 5, 6, 9, 10, 11.'},
  {type:'wire',heading:'Trace the wires',
   content:'Pin 9 → 220Ω resistor → LED anode (A)\nLED cathode (C) → GND\n\nWe use pin 9 because it has the ~ PWM mark. Pin 13 has no PWM.'},
  {type:'code',heading:'Breathe in, breathe out',
   content:'Press ▶ Run. The LED fades up for about 1.3 seconds, then fades down.\n\nTry: change delay(5) to delay(20) for a slow breathing light.'},
  {type:'quiz',heading:'PWM range',
   content:'Question: What value do you pass to analogWrite() for full brightness?\n\nType your answer.',keywords:['255']},
 ],
 code:'const int LED = 9;   // must be a ~PWM pin\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  for (int b = 0; b <= 255; b++) {   // fade up\n    analogWrite(LED, b);\n    delay(5);\n  }\n  for (int b = 255; b >= 0; b--) {   // fade down\n    analogWrite(LED, b);\n    delay(5);\n  }\n}',
 components:[part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'yellow'})],
 wires:[w(B,'9','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black')]},

{id:'l26',num:26,level:3,board:'arduino-uno',
 title:'Knob-controlled Dimmer',tagline:'Use map() to turn a 0–1023 reading into 0–255 brightness.',
 steps:[
  {type:'explain',heading:'The map() function',
   content:'analogRead() gives 0–1023 but analogWrite() wants 0–255. map() converts between ranges:\n\nint b = map(value, 0, 1023, 0, 255);\n\nmap(512, 0, 1023, 0, 255) → 127\n\nThis is how a light dimmer works: input knob → number → output brightness.'},
  {type:'wire',heading:'Trace the wires',
   content:'Pot: VCC → 5V, GND → GND, SIG → A0\nLED: pin 9 → 220Ω → LED A, LED C → GND'},
  {type:'run',heading:'Dim the light',
   content:'Press ▶ Run. Turn the knob — the LED brightness follows it.\n\nOpen the Serial Monitor to see both numbers side by side.'},
  {type:'quiz',heading:'Divide by four',
   content:'Question: Instead of map(), which simple division also converts 0–1023 into 0–255?\n\nType your answer.',keywords:['4','four','/ 4','/4']},
 ],
 code:'void setup() {\n  pinMode(9, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int value = analogRead(A0);\n  int brightness = map(value, 0, 1023, 0, 255);\n  analogWrite(9, brightness);\n  Serial.print(value);\n  Serial.print(" -> ");\n  Serial.println(brightness);\n  delay(50);\n}',
 components:[part('wokwi-potentiometer','pot1',300,200),part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'white'})],
 wires:[w(B,'5V','pot1','VCC','red'),w(B,'GND.2','pot1','GND','black'),w(B,'A0','pot1','SIG','blue'),w(B,'9','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black')]},

{id:'l27',num:27,level:3,board:'arduino-uno',
 title:'Theremin: Knob Sets the Pitch',tagline:'Turn a potentiometer to play notes from low to high.',
 steps:[
  {type:'explain',heading:'Sensors drive sound',
   content:'A theremin is an instrument you play without touching it. We build a simple version: a knob controls the pitch.\n\nint freq = map(analogRead(A0), 0, 1023, 200, 2000);\ntone(8, freq);\n\nLow knob → 200 Hz (deep), high knob → 2000 Hz (squeaky).'},
  {type:'wire',heading:'Trace the wires',
   content:'Pot: VCC → 5V, GND → GND, SIG → A0\nBuzzer: pin 1 → Arduino pin 8, pin 2 → GND'},
  {type:'run',heading:'Play it',
   content:'Press ▶ Run and turn the knob. The pitch follows your hand.\n\nTry: change 200 and 2000 to 262 and 523 to stay within one musical octave.'},
  {type:'quiz',heading:'Higher pitch',
   content:'Question: Does a higher frequency make a higher or lower sound?\n\nType your answer.',keywords:['higher','high']},
 ],
 code:'void setup() {\n  pinMode(8, OUTPUT);\n}\n\nvoid loop() {\n  int value = analogRead(A0);\n  int freq = map(value, 0, 1023, 200, 2000);\n  tone(8, freq);\n  delay(20);\n}',
 components:[part('wokwi-potentiometer','pot1',300,200),part('wokwi-buzzer','buz1',330,60)],
 wires:[w(B,'5V','pot1','VCC','red'),w(B,'GND.2','pot1','GND','black'),w(B,'A0','pot1','SIG','blue'),w(B,'8','buz1','1','orange'),w('buz1','2',B,'GND.1','black')]},

{id:'l28',num:28,level:3,board:'arduino-uno',
 title:'RGB LED Colour Mixing',tagline:'Mix red, green and blue light to make any colour.',
 steps:[
  {type:'explain',heading:'Three LEDs in one',
   content:'An RGB LED contains a red, a green and a blue LED in one package. It has 4 legs:\n• R, G, B — one for each colour\n• COM — the shared (common) leg\n\nOurs is common-cathode: COM goes to GND and each colour pin gets its own 220Ω resistor.\n\nMixing light:\nRed + Green = Yellow\nRed + Blue = Magenta\nGreen + Blue = Cyan\nAll three = White'},
  {type:'wire',heading:'Trace the wires',
   content:'Pin 9 → 220Ω → R\nPin 10 → 220Ω → G\nPin 11 → 220Ω → B\nCOM → GND\n\nAll three pins have the ~ PWM mark, so each colour can be dimmed.'},
  {type:'code',heading:'Cycle the colours',
   content:'Press ▶ Run. The LED shows red, green, blue, yellow, cyan, magenta, then white.\n\nTry: setColor(255, 80, 0) for orange.'},
  {type:'quiz',heading:'Make yellow',
   content:'Question: Which two colours of light do you mix to get yellow?\n\nType your answer.',keywords:['red','green']},
 ],
 code:'void setColor(int r, int g, int b) {\n  analogWrite(9, r);\n  analogWrite(10, g);\n  analogWrite(11, b);\n}\n\nvoid setup() {\n  pinMode(9, OUTPUT);\n  pinMode(10, OUTPUT);\n  pinMode(11, OUTPUT);\n}\n\nvoid loop() {\n  setColor(255, 0, 0);     delay(700);  // red\n  setColor(0, 255, 0);     delay(700);  // green\n  setColor(0, 0, 255);     delay(700);  // blue\n  setColor(255, 255, 0);   delay(700);  // yellow\n  setColor(0, 255, 255);   delay(700);  // cyan\n  setColor(255, 0, 255);   delay(700);  // magenta\n  setColor(255, 255, 255); delay(700);  // white\n}',
 components:[part('wokwi-resistor','rr',300,90,{value:'220'}),part('wokwi-resistor','rg',300,140,{value:'220'}),part('wokwi-resistor','rb',300,190,{value:'220'}),part('wokwi-rgb-led','rgb1',440,110)],
 wires:[w(B,'9','rr','1','red'),w('rr','2','rgb1','R','red'),w(B,'10','rg','1','green'),w('rg','2','rgb1','G','green'),w(B,'11','rb','1','blue'),w('rb','2','rgb1','B','blue'),w('rgb1','COM',B,'GND.1','black')]},

{id:'l29',num:29,level:3,board:'arduino-uno',
 title:'Servo Motor Sweep',tagline:'Move a motor to an exact angle between 0° and 180°.',
 steps:[
  {type:'explain',heading:'What is a servo?',
   content:'A servo is a small motor that turns to an exact angle and holds it. Inside it has a motor, gears and a position sensor.\n\nIt has 3 wires:\n• V+ (red) → 5V\n• GND (brown/black) → GND\n• PWM (orange) → a signal pin\n\nServos steer RC cars, move robot arms and open automatic doors.'},
  {type:'explain',heading:'The Servo library',
   content:'#include <Servo.h>\nServo s;\n\ns.attach(9);   // signal on pin 9\ns.write(90);   // go to 90 degrees\n\nThe library generates the special pulse the servo needs, so you only give it an angle.'},
  {type:'wire',heading:'Trace the wires',
   content:'Servo V+ → 5V\nServo GND → GND\nServo PWM → pin 9'},
  {type:'run',heading:'Watch it sweep',
   content:'Press ▶ Run. The servo arm sweeps from 0° to 180° and back.\n\nTry: change the step from 2 to 10 for a jerky robot motion.'},
  {type:'quiz',heading:'Servo range',
   content:'Question: What is the normal angle range of a hobby servo?\n\nType your answer.',keywords:['180','0 to 180','0-180']},
 ],
 code:'#include <Servo.h>\n\nServo arm;\n\nvoid setup() {\n  arm.attach(9);\n}\n\nvoid loop() {\n  for (int a = 0; a <= 180; a += 2) {\n    arm.write(a);\n    delay(15);\n  }\n  for (int a = 180; a >= 0; a -= 2) {\n    arm.write(a);\n    delay(15);\n  }\n}',
 components:[part('wokwi-servo','sv1',360,120)],
 wires:[w(B,'5V','sv1','V+','red'),w(B,'GND.1','sv1','GND','black'),w(B,'9','sv1','PWM','orange')]},

{id:'l30',num:30,level:3,board:'arduino-uno',
 title:'Knob-controlled Servo',tagline:'Steer a servo by hand: input → map() → motor.',
 steps:[
  {type:'explain',heading:'Closing the loop',
   content:'This lesson combines Level 3:\n• analogRead() reads the knob (0–1023)\n• map() converts it to an angle (0–180)\n• Servo.write() moves the motor\n\nThe same pattern controls camera gimbals and the rudder of a model boat.'},
  {type:'wire',heading:'Trace the wires',
   content:'Pot: VCC → 5V, GND → GND, SIG → A0\nServo: V+ → 5V, GND → GND, PWM → pin 9\n\nThe pot and the servo share the 5V and GND pins.'},
  {type:'run',heading:'Steer it',
   content:'Press ▶ Run. Turn the knob — the servo arm follows.\n\nLevel 3 complete! You can read analog input and drive sound, light and motion.'},
  {type:'quiz',heading:'Map the angle',
   content:'Question: Write the map() call that turns a 0–1023 reading called value into a 0–180 angle.\n\nType your answer.',keywords:['map','1023','180']},
 ],
 code:'#include <Servo.h>\n\nServo arm;\n\nvoid setup() {\n  arm.attach(9);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int value = analogRead(A0);\n  int angle = map(value, 0, 1023, 0, 180);\n  arm.write(angle);\n  Serial.println(angle);\n  delay(20);\n}',
 components:[part('wokwi-potentiometer','pot1',300,220),part('wokwi-servo','sv1',380,80)],
 wires:[w(B,'5V','pot1','VCC','red'),w(B,'GND.2','pot1','GND','black'),w(B,'A0','pot1','SIG','blue'),w(B,'5V','sv1','V+','red'),w(B,'GND.1','sv1','GND','black'),w(B,'9','sv1','PWM','orange')]},

// ═══ LEVEL 4 (continued): Sensors on the Arduino Nano ══════════════════════
{id:'l34',num:34,level:4,board:'arduino-nano',
 title:'Light Sensor (LDR)',tagline:'Measure how bright the room is with a photoresistor.',
 steps:[
  {type:'explain',heading:'What is a photoresistor?',
   content:'A photoresistor (LDR, Light Dependent Resistor) changes its resistance with light:\n• Bright light → low resistance\n• Darkness → high resistance\n\nThe sensor module turns this into a voltage on its AO pin. On this module, AO FALLS as the light rises, so darkness reads high.\n\nStreet lights use LDRs to switch on at dusk.'},
  {type:'wire',heading:'Trace the wires',
   content:'Sensor VCC → 5V\nSensor GND → GND\nSensor AO → A0'},
  {type:'run',heading:'Change the light',
   content:'Press ▶ Run and open the Serial Monitor.\n\nClick the sensor and move its light slider. The light percentage changes.'},
  {type:'quiz',heading:'LDR in the dark',
   content:'Question: What happens to an LDR\'s resistance in the dark — does it go up or down?\n\nType your answer.',keywords:['up','increase','higher','high','more']},
 ],
 code:'void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int raw = analogRead(A0);            // darkness reads high\n  int light = map(raw, 0, 1023, 100, 0); // 100% = bright\n  Serial.print("Light: ");\n  Serial.print(light);\n  Serial.println(" %");\n  delay(300);\n}',
 components:[part('wokwi-photoresistor-sensor','ldr1',320,160)],
 wires:[w(B,'5V','ldr1','VCC','red'),w(B,'GND.1','ldr1','GND','black'),w(B,'A0','ldr1','AO','purple')]},

{id:'l35',num:35,level:4,board:'arduino-nano',
 title:'Automatic Night Light',tagline:'Turn an LED on by itself when it gets dark.',
 steps:[
  {type:'explain',heading:'Threshold logic',
   content:'A night light reads the light level and compares it with a threshold:\n\nif (light < 30) {\n  digitalWrite(LED, HIGH);  // dark → on\n} else {\n  digitalWrite(LED, LOW);   // bright → off\n}\n\nPicking the threshold is a design choice. Too high and the lamp turns on in the afternoon.'},
  {type:'wire',heading:'Trace the wires',
   content:'Sensor: VCC → 5V, GND → GND, AO → A0\nLED: pin 13 → 220Ω → LED A, LED C → GND'},
  {type:'run',heading:'Make it dark',
   content:'Press ▶ Run. Drag the sensor light slider down. When the light falls below 30%, the LED turns on.'},
  {type:'quiz',heading:'Pick the threshold',
   content:'Question: If your night light switches on too early in the evening, should you raise or lower the threshold?\n\nType your answer.',keywords:['lower','decrease','reduce','smaller','down']},
 ],
 code:'const int LED = 13;\nconst int THRESHOLD = 30;   // percent\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int light = map(analogRead(A0), 0, 1023, 100, 0);\n  if (light < THRESHOLD) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }\n  Serial.println(light);\n  delay(200);\n}',
 components:[part('wokwi-photoresistor-sensor','ldr1',300,220),part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'yellow'})],
 wires:[w(B,'5V','ldr1','VCC','red'),w(B,'GND.2','ldr1','GND','black'),w(B,'A0','ldr1','AO','purple'),w(B,'13','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black')]},

{id:'l36',num:36,level:4,board:'arduino-nano',
 title:'Fan Controller (Temperature → PWM)',tagline:'Make an LED "fan" spin faster as it gets hotter.',
 steps:[
  {type:'explain',heading:'Proportional control',
   content:'In Lesson 33 the alarm was simply ON or OFF. Real fans speed up gradually:\n\n25°C → off\n30°C → half speed\n35°C → full speed\n\nint speed = map(tempC, 25, 35, 0, 255);\nspeed = constrain(speed, 0, 255);\n\nconstrain() keeps the value inside 0–255 even below 25°C or above 35°C.'},
  {type:'wire',heading:'Trace the wires',
   content:'NTC sensor: VCC → 5V, GND → GND, OUT → A1\nLED "fan": pin 9 → 220Ω → LED A, LED C → GND'},
  {type:'run',heading:'Heat it up',
   content:'Press ▶ Run. Click the NTC sensor and raise its temperature from 25°C to 35°C. The LED brightness (fan speed) rises with it.'},
  {type:'quiz',heading:'Why constrain()?',
   content:'Question: What would go wrong without constrain() if the temperature reached 40°C?\n\nType your answer.',keywords:['255','above','over','too big','overflow','out of range','more than']},
 ],
 code:NTC_CODE+'\nvoid setup() {\n  pinMode(9, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  float t = readTempC();\n  int speed = map((int)t, 25, 35, 0, 255);\n  speed = constrain(speed, 0, 255);\n  analogWrite(9, speed);\n  Serial.print(t, 1);\n  Serial.print(" C  fan=");\n  Serial.println(speed);\n  delay(500);\n}',
 components:[part('wokwi-ntc-temperature-sensor','ntc1',300,200,{temperature:'25'}),part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'blue'})],
 wires:[w(B,'5V','ntc1','VCC','red'),w(B,'GND.2','ntc1','GND','black'),w(B,'A1','ntc1','OUT','purple'),w(B,'9','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black')]},

{id:'l37',num:37,level:4,board:'arduino-nano',
 title:'Ultrasonic Distance (HC-SR04)',tagline:'Measure distance with sound, like a bat.',
 steps:[
  {type:'explain',heading:'How ultrasonic sensing works',
   content:'The HC-SR04 sends a burst of 40 kHz sound (too high for humans to hear) and listens for the echo.\n\nSound travels about 0.0343 cm per microsecond. The echo goes there AND back, so:\n\ndistance (cm) = time (µs) × 0.0343 ÷ 2\n\nPins: VCC, TRIG (start a measurement), ECHO (pulse as long as the round trip), GND.'},
  {type:'wire',heading:'Trace the wires',
   content:'VCC → 5V\nGND → GND\nTRIG → pin 9\nECHO → pin 10'},
  {type:'run',heading:'Move the object',
   content:'Press ▶ Run and open the Serial Monitor. Click the sensor and change the distance slider. The reading follows it.'},
  {type:'quiz',heading:'Why divide by 2?',
   content:'Question: Why do we divide the echo time by 2?\n\nType your answer.',keywords:['back','return','twice','round trip','both ways','there and back']},
 ],
 code:'#define TRIG 9\n#define ECHO 10\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(TRIG, OUTPUT);\n  pinMode(ECHO, INPUT);\n}\n\nlong readCm() {\n  digitalWrite(TRIG, LOW);\n  delayMicroseconds(2);\n  digitalWrite(TRIG, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  long us = pulseIn(ECHO, HIGH, 30000UL);\n  return us * 0.0343 / 2;\n}\n\nvoid loop() {\n  Serial.print("Distance: ");\n  Serial.print(readCm());\n  Serial.println(" cm");\n  delay(300);\n}',
 components:[part('wokwi-hc-sr04','sr1',320,150,{distance:'30'})],
 wires:[w(B,'5V','sr1','VCC','red'),w(B,'GND.1','sr1','GND','black'),w(B,'9','sr1','TRIG','orange'),w(B,'10','sr1','ECHO','green')]},

{id:'l38',num:38,level:4,board:'arduino-nano',
 title:'Parking Sensor',tagline:'Beep faster as an object gets closer.',
 steps:[
  {type:'explain',heading:'How car parking sensors work',
   content:'A parking sensor measures distance and turns it into a beep rate:\n• Far (over 100 cm) → silence\n• Medium → slow beeps\n• Very close (under 10 cm) → continuous tone\n\nint gap = map(cm, 10, 100, 50, 600);\n\nA small distance gives a short gap between beeps.'},
  {type:'wire',heading:'Trace the wires',
   content:'HC-SR04: VCC → 5V, GND → GND, TRIG → pin 9, ECHO → pin 10\nBuzzer: pin 1 → Arduino pin 8, pin 2 → GND'},
  {type:'run',heading:'Reverse the car',
   content:'Press ▶ Run. Lower the sensor\'s distance slider from 150 cm to 5 cm and listen to the beeps speed up.'},
  {type:'quiz',heading:'Closest beep',
   content:'Question: What does the buzzer do when the object is closer than 10 cm?\n\nType your answer.',keywords:['continuous','constant','solid','non-stop','always','steady']},
 ],
 code:'#define TRIG 9\n#define ECHO 10\n#define BUZ 8\n\nlong readCm() {\n  digitalWrite(TRIG, LOW);  delayMicroseconds(2);\n  digitalWrite(TRIG, HIGH); delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  return pulseIn(ECHO, HIGH, 30000UL) * 0.0343 / 2;\n}\n\nvoid setup() {\n  pinMode(TRIG, OUTPUT);\n  pinMode(ECHO, INPUT);\n  pinMode(BUZ, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  long cm = readCm();\n  Serial.println(cm);\n  if (cm == 0 || cm > 100) {\n    noTone(BUZ);\n    delay(200);\n  } else if (cm < 10) {\n    tone(BUZ, 1500);\n    delay(100);\n  } else {\n    int gap = map(cm, 10, 100, 50, 600);\n    tone(BUZ, 1500, 60);\n    delay(gap);\n  }\n}',
 components:[part('wokwi-hc-sr04','sr1',320,180,{distance:'80'}),part('wokwi-buzzer','buz1',340,40)],
 wires:[w(B,'5V','sr1','VCC','red'),w(B,'GND.2','sr1','GND','black'),w(B,'9','sr1','TRIG','orange'),w(B,'10','sr1','ECHO','green'),w(B,'8','buz1','1','orange'),w('buz1','2',B,'GND.1','black')]},

{id:'l39',num:39,level:4,board:'arduino-nano',
 title:'Motion Alarm (PIR)',tagline:'Detect a person walking past and raise the alarm.',
 steps:[
  {type:'explain',heading:'What is a PIR sensor?',
   content:'A PIR (Passive InfraRed) sensor detects the heat that people and animals give off. When something warm moves in front of it, its OUT pin goes HIGH for a few seconds.\n\n"Passive" means it only listens; it sends nothing out.\n\nPIR sensors switch on corridor lights and trigger burglar alarms.'},
  {type:'wire',heading:'Trace the wires',
   content:'PIR: VCC → 5V, GND → GND, OUT → pin 4\nLED: pin 13 → 220Ω → LED A, LED C → GND\nBuzzer: pin 1 → pin 8, pin 2 → GND'},
  {type:'run',heading:'Walk past',
   content:'Press ▶ Run. Click the PIR sensor to simulate motion. The LED lights, the buzzer sounds and the Serial Monitor prints "MOTION!".'},
  {type:'quiz',heading:'Passive?',
   content:'Question: What does a PIR sensor detect?\n\nType your answer.',keywords:['heat','infrared','ir','warm','body','motion']},
 ],
 code:'#define PIR 4\n#define LED 13\n#define BUZ 8\n\nbool wasMoving = false;\n\nvoid setup() {\n  pinMode(PIR, INPUT);\n  pinMode(LED, OUTPUT);\n  pinMode(BUZ, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  bool moving = digitalRead(PIR) == HIGH;\n  if (moving && !wasMoving) Serial.println("MOTION!");\n  digitalWrite(LED, moving ? HIGH : LOW);\n  if (moving) tone(BUZ, 1000); else noTone(BUZ);\n  wasMoving = moving;\n  delay(100);\n}',
 components:[part('wokwi-pir-motion-sensor','pir1',300,200),part('wokwi-resistor','r1',320,100,{value:'220'}),part('wokwi-led','led1',430,80,{color:'red'}),part('wokwi-buzzer','buz1',520,60)],
 wires:[w(B,'5V','pir1','VCC','red'),w(B,'GND.2','pir1','GND','black'),w(B,'4','pir1','OUT','yellow'),w(B,'13','r1','1'),w('r1','2','led1','A'),w('led1','C',B,'GND.1','black'),w(B,'8','buz1','1','orange'),w('buz1','2',B,'GND.1','black')]},

{id:'l40',num:40,level:4,board:'arduino-nano',
 title:'Weather Station (DHT22)',tagline:'Read temperature and humidity from one digital sensor.',
 steps:[
  {type:'explain',heading:'A digital sensor',
   content:'The DHT22 measures temperature AND humidity and sends both as digital data on ONE wire.\n\nUnlike the NTC, you do not do the maths yourself. The DHT library decodes the data:\n\n#include <DHT.h>\nDHT dht(7, DHT22);\nfloat h = dht.readHumidity();\nfloat t = dht.readTemperature();\n\nIt can only be read once every 2 seconds.'},
  {type:'wire',heading:'Trace the wires',
   content:'DHT22 VCC → 5V\nDHT22 GND → GND\nDHT22 SDA (data) → pin 7'},
  {type:'run',heading:'Check the weather',
   content:'Press ▶ Run. Velxio installs the DHT library the first time, which can take a moment.\n\nClick the sensor and change its temperature and humidity. Readings appear every 2 seconds.\n\nLevel 4 complete!'},
  {type:'quiz',heading:'Two readings',
   content:'Question: Which two things does the DHT22 measure?\n\nType your answer.',keywords:['temperature','humidity']},
 ],
 code:'#include <DHT.h>\n\nDHT dht(7, DHT22);\n\nvoid setup() {\n  Serial.begin(9600);\n  dht.begin();\n}\n\nvoid loop() {\n  delay(2000);\n  float h = dht.readHumidity();\n  float t = dht.readTemperature();\n  if (isnan(h) || isnan(t)) {\n    Serial.println("Sensor error - check the wiring");\n    return;\n  }\n  Serial.print("Temp: ");\n  Serial.print(t, 1);\n  Serial.print(" C   Humidity: ");\n  Serial.print(h, 1);\n  Serial.println(" %");\n}',
 components:[part('wokwi-dht22','dht1',340,140,{temperature:'28',humidity:'65'})],
 wires:[w(B,'5V','dht1','VCC','red'),w(B,'GND.1','dht1','GND','black'),w(B,'7','dht1','SDA','blue')]},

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
