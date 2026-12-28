// Structured quizzes for all 50 topics, keyed by lesson id. The v1 lesson data is not edited:
// every entry names the quiz step it belongs to and getQuiz checks that against the lesson.
// Module assessments (l10, l20, l30, l40, l50) carry `questions` and pass at 60%.
import type { Quiz } from '../core/types';
import { getLesson } from './index';
import { getStepCircuit } from './circuits';
import { parseQuizStep } from './quizParse';

type Base = { concept: string; why: string; retry: string; review?: number };
const opts = (...texts: string[]) => texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
const pick = (o: ReturnType<typeof opts>, i: number) => o[i].id;

const mcq = (prompt: string, texts: string[], correct: number, b: Base): Quiz => {
  const options = opts(...texts);
  return { kind: 'mcq', prompt, options, answer: pick(options, correct), explanation: b.why, concept: b.concept, retryHint: b.retry, reviewConceptStep: b.review ?? 0 };
};
const tf = (prompt: string, truth: boolean, b: Base): Quiz => ({
  kind: 'truefalse', prompt, options: [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }], answer: truth ? 'true' : 'false',
  explanation: b.why, concept: b.concept, retryHint: b.retry, reviewConceptStep: b.review ?? 0,
});
const predict = (prompt: string, texts: string[], correct: number, b: Base): Quiz => ({ ...mcq(prompt, texts, correct, b), kind: 'predict' });
const identify = (prompt: string, texts: string[], correct: number, b: Base): Quiz => ({ ...mcq(prompt, texts, correct, b), kind: 'identify' });
const mistake = (prompt: string, texts: string[], wrong: number, b: Base): Quiz => ({ ...mcq(prompt, texts, wrong, b), kind: 'findMistake' });
// Code completion is a choice exercise so learners never have to type option letters.
const distractors: Record<string, string[]> = {
  '1000': ['100', '10000'], '255': ['100', '1023'], '9600': ['115200', '4800'],
  OUTPUT: ['INPUT', 'INPUT_PULLUP'], '440': ['220', '880'], '/': ['*', '+'],
  '180': ['90', '360'], '&&': ['||', '!'],
};
const fill = (prompt: string, answer: string, _accepted: string[], b: Base): Quiz => {
  const wrong = distractors[answer];
  if (!wrong) throw new Error('Missing code choices for ' + answer);
  const position = (answer.length + prompt.length) % 3;
  const texts = [...wrong];
  texts.splice(position, 0, answer);
  return { kind: 'fillCode', prompt, options: opts(...texts), answer: String.fromCharCode(97 + position),
    explanation: b.why, concept: b.concept, retryHint: b.retry, reviewConceptStep: b.review ?? 0 };
};
const practical = (lessonId: string, stepIndex: number, prompt: string, b: Base): Quiz => {
  const spec = getStepCircuit(lessonId, stepIndex)?.spec;
  if (!spec) throw new Error(`no circuit for ${lessonId} step ${stepIndex}`);
  return { kind: 'practical', prompt, circuit: spec, explanation: b.why, concept: b.concept, retryHint: b.retry, reviewConceptStep: b.review ?? 0 };
};
const assessment = (concept: string, intro: string, why: string, questions: Quiz[]): Quiz => ({
  kind: questions[0].kind, prompt: intro, explanation: why, concept, questions, passThreshold: 0.6,
  retryHint: 'Review the topics you missed in this module, then try the questions again.',
});

interface Entry { step: number; quiz: Quiz }
const E = (step: number, quiz: Quiz): Entry => ({ step, quiz });

export const QUIZZES: Record<string, Entry> = {
  l1: E(3, mcq('Which option correctly describes the longer leg of an LED?', ['cathode, GND', 'anode, power', 'anode, GND'], 1,
    { concept: 'LED polarity', why: 'The longer leg is the anode (+). Current enters there, so it faces the power side. The shorter cathode (-) faces GND.', retry: 'Current flows from the + leg to the - leg. Which leg is the + leg?' })),
  l2: E(3, tf('Connecting an LED straight between 5V and GND, with no resistor, is safe.', false,
    { concept: 'Current limiting', why: 'Without a resistor the current is far above what the LED can take, so it overheats and burns out within moments. The resistor limits the current.', retry: 'Think about what limits the current when only the LED is in the loop.', review: 1 })),
  l3: E(3, mcq('What is the difference between setup() and loop()?', ['setup() runs once at start, loop() repeats forever', 'setup() repeats forever, loop() runs once', 'Both run once, in a random order'], 0,
    { concept: 'setup() and loop()', why: 'setup() runs one time when the board powers on, to configure pins. loop() then runs again and again for as long as the board has power.', retry: 'One of them is for one-time configuration. Which one?', review: 1 })),
  l4: E(4, fill('delay(___);  // wait for one second', '1000', ['1000'],
    { concept: 'delay() takes milliseconds', why: 'delay() counts in milliseconds and 1 second is 1000 milliseconds, so delay(1000) pauses the sketch for one second.', retry: 'How many milliseconds are in one second?' })),
  l5: E(2, mcq('Which data type would you use to store the value 3.14?', ['int', 'bool', 'float'], 2,
    { concept: 'Data types', why: 'float stores numbers with a decimal point. int only holds whole numbers and bool holds true or false.', retry: 'Which type can hold digits after the decimal point?' })),
  l6: E(2, predict('What is count after this loop?\n\nint count = 0;\nfor (int i = 0; i < 8; i++) {\n  count++;\n}', ['7', '8', '9'], 1,
    { concept: 'for loop iterations', why: 'i takes the values 0, 1, 2, 3, 4, 5, 6 and 7, which is 8 passes. The loop stops when i reaches 8 because 8 < 8 is false.', retry: 'List the values of i, starting at 0 and stopping before 8.' })),
  l7: E(2, mcq('What is the main advantage of putting code in a function?', ['It makes the program run faster', 'You write the code once and reuse it by name', 'It uses less power'], 1,
    { concept: 'Functions', why: 'A function packages steps under a name. You write them once, call them wherever needed, and the sketch stays shorter and easier to read.', retry: 'Think of what you avoid when you need the same steps three times.' })),
  l8: E(3, fill('analogWrite(9, ___);  // full brightness', '255', ['255'],
    { concept: 'PWM range', why: 'analogWrite() takes 0 to 255 as an 8-bit value. 0 is off and 255 is fully on.', retry: 'An 8-bit value has 256 steps, starting at 0.' })),
  l9: E(2, fill('Serial.begin(___);  // the speed used in this sketch', '9600', ['9600'],
    { concept: 'Serial baud rate', why: 'This sketch uses 9600 baud. The Serial Monitor must be set to the same speed or the text looks scrambled.', retry: 'Look at the Serial.begin() line in the topic sketch.', review: 1 })),
  l10: E(3, assessment('Module 1: First Circuit',
    'Answer all questions. You need at least 60% to pass this module assessment.',
    'This checks the LED, resistor, wiring and the basic sketch functions from Topics 1 to 9.',
    [
      mcq('Why does an LED need a resistor?', ['To make it brighter', 'To limit the current so it does not burn out', 'To change its colour'], 1,
        { concept: 'Current limiting', why: 'The resistor limits the current to a safe amount. Without it the LED draws too much current and fails.', retry: 'Think about what protects the LED from too much current.', review: 1 }),
      practical('l10', 1, 'Build it: connect pin 13, then a resistor, then the LED anode. Connect the LED cathode to GND.',
        { concept: 'LED circuit', why: 'The path is pin, resistor, LED anode, LED cathode, GND. The resistor can sit on either side of the LED.', retry: 'Follow the current: it enters the anode and leaves through the cathode.', review: 1 }),
      fill('pinMode(13, ___);  // pin 13 drives the LED', 'OUTPUT', ['output'],
        { concept: 'pinMode', why: 'A pin that powers an LED sends current out, so it is configured as OUTPUT.', retry: 'The pin sends a signal out of the Arduino. What is that mode called?' }),
      mistake('Which wire is the mistake in this blink circuit?', ['Pin 13 to resistor', 'Resistor to LED anode', 'LED anode to GND', 'LED cathode to GND'], 2,
        { concept: 'LED polarity', why: 'The anode (+) must face the pin side. Wiring the anode to GND reverses the LED, so it never lights.', retry: 'Which of the LED legs should touch GND?' }),
      mcq('Why does the LED need a resistor?', ['To limit current and protect the LED', 'To reverse the current', 'To increase the supply voltage'], 0,
        { concept: 'Current limiting', why: 'A full answer says the resistor limits the current so the LED is not damaged.', retry: 'Mention what the resistor does to the current.' }),
    ])),
  l11: E(3, mcq('Why does the LED turn off when you release the button?', ['The button breaks the circuit, so no current can flow', 'The Arduino resets', 'The LED forgets its state'], 0,
    { concept: 'Switch as an open circuit', why: 'Released, the button leaves a gap in the loop. Without a complete path from 5V to GND, no current flows and the LED goes dark.', retry: 'Does current flow when the loop has a gap?', review: 1 })),
  l12: E(3, mcq('With INPUT_PULLUP, what does digitalRead(2) return when the button IS pressed?', ['HIGH', 'LOW'], 1,
    { concept: 'INPUT_PULLUP logic', why: 'The pull-up holds the pin HIGH. Pressing the button connects the pin to GND, so the reading becomes LOW. The logic is inverted.', retry: 'Where does the pin connect to when the button is pressed?' })),
  l13: E(2, mcq('What is a "falling edge" when reading a button?', ['The button stays pressed', 'The reading changes from HIGH to LOW', 'The reading changes from LOW to HIGH'], 1,
    { concept: 'Edge detection', why: 'An edge is a change. A falling edge is the moment the reading goes from HIGH to LOW, which is the instant a pull-up button is pressed.', retry: 'Falling means the value goes down.' })),
  l14: E(2, predict('ledOn is true. What does this line leave in ledOn?\n\nledOn = !ledOn;', ['true', 'false', 'It does not compile'], 1,
    { concept: 'Toggle with !', why: 'The ! operator flips a bool. !true is false, so each press flips the LED between on and off.', retry: '! means NOT.' })),
  l15: E(2, mcq('What is the main advantage of millis() over delay()?', ['It does not block, so other code keeps running', 'It is more accurate to the microsecond', 'It uses less memory'], 0,
    { concept: 'Non-blocking timing', why: 'delay() freezes the sketch. millis() only reads the clock, so the loop keeps checking buttons and doing other work while it waits.', retry: 'What happens to the rest of your code during delay()?' })),
  l16: E(2, predict('What is leds[2]?\n\nint leds[] = {9, 10, 11, 12};', ['10', '11', '12'], 1,
    { concept: 'Array indexing', why: 'Array positions start at 0: leds[0] is 9, leds[1] is 10 and leds[2] is 11.', retry: 'Count from 0, not from 1.' })),
  l17: E(2, tf('A while(true) loop with no break ends by itself after a while.', false,
    { concept: 'Infinite loops', why: 'true never becomes false, so the loop runs forever. Add a break or a changing condition if it should stop.', retry: 'What would make the condition false?' })),
  l18: E(2, mcq('What is a "state" in a state machine?', ['A line of code', 'The mode the program is in right now', 'A type of pin'], 1,
    { concept: 'State machines', why: 'A state is the current mode, such as RED, GREEN or IDLE. The program decides what to do from the state it is in.', retry: 'Think of a traffic light: it is "in" one colour at a time.' })),
  l19: E(3, mcq('What does analogRead() return when the input is 5V?', ['255', '1023', '5'], 1,
    { concept: 'ADC range', why: 'The Arduino ADC is 10 bits, so it returns 0 for 0V up to 1023 for 5V.', retry: 'A 10-bit number has 1024 values, starting at 0.' })),
  l20: E(3, assessment('Module 2: Inputs, Loops and Timing',
    'Answer all questions. You need at least 60% to pass this module assessment.',
    'This checks buttons, loops, arrays, state machines and timing from Topics 11 to 19.',
    [
      predict('With the default timing (red 3 s, yellow 1 s, green 2 s), how long is one full traffic light cycle?', ['5 seconds', '6 seconds', '7 seconds'], 1,
        { concept: 'State machines', why: 'The states run one after another: 3 + 1 + 2 = 6 seconds.', retry: 'Add the three durations together.' }),
      practical('l20', 1, 'Build it: connect three LEDs, each with its own resistor, to pins 9, 10 and 11, with the cathodes to GND.',
        { concept: 'Several output circuits', why: 'Each LED is its own loop: a pin, a resistor, the LED, then GND. The loops share ground.', retry: 'Repeat the one-LED circuit three times, with different pins.', review: 1 }),
      mcq('Why does a sketch use millis() instead of delay() to time a blinking LED while a button is also read?', ['millis() never blocks, so the button is still checked', 'delay() is not allowed with buttons', 'millis() makes the LED brighter'], 0,
        { concept: 'Non-blocking timing', why: 'During delay() the sketch cannot read the button. millis() lets the loop keep running.', retry: 'What is the sketch doing while delay() waits?' }),
      mistake('Which line is the mistake when a button wired between pin 2 and GND gives random readings?', ['pinMode(2, INPUT_PULLUP);', 'pinMode(2, INPUT);', 'digitalRead(2);'], 1,
        { concept: 'INPUT_PULLUP', why: 'Plain INPUT leaves the pin floating, so the reading is unreliable. INPUT_PULLUP holds it HIGH until the button connects it to GND.', retry: 'Which mode adds the pull-up resistor?' }),
    ])),
  l21: E(3, fill('tone(8, ___);  // play the note A4', '440', ['440', '440hz', '440 hz'],
    { concept: 'Frequency and notes', why: 'The note A4 vibrates 440 times per second, so the frequency is 440 Hz.', retry: 'It is the tuning note, A above middle C.', review: 1 })),
  l22: E(2, mcq('If C4 = 262 Hz, about what is C#4, one semitone higher?', ['262 Hz', '277 Hz', '294 Hz', '524 Hz'], 1,
    { concept: 'Semitones', why: 'Each semitone multiplies the frequency by about 1.0595, so 262 x 1.0595 is about 277 Hz. 294 Hz is two semitones up, D4.', retry: 'One semitone is a small step, about 6% higher.' })),
  l23: E(3, mcq('Which note is 440 Hz?', ['C4', 'A4', 'G5'], 1,
    { concept: 'Notes and frequencies', why: '440 Hz is A4, the standard tuning pitch.', retry: 'It is the pitch an orchestra tunes to.' })),
  l24: E(4, predict('The knob is exactly in the middle. About what does analogRead(A0) return?', ['0', '255', '512', '1023'], 2,
    { concept: 'Reading a potentiometer', why: 'The middle of the knob gives about 2.5V, half of 5V, which is about half of 1023, so around 512.', retry: 'Half of the full range 0 to 1023.', review: 1 })),
  l25: E(3, tf('analogWrite(9, 255) gives full brightness and analogWrite(9, 0) turns the LED off.', true,
    { concept: 'PWM duty', why: 'The value is the share of time the pin is on: 0 is never, 255 is always. In between the LED looks dimmer.', retry: 'The range is 0 to 255.' })),
  l26: E(3, fill('analogWrite(9, analogRead(A0) ___ 4);  // convert 0-1023 to 0-255', '/', ['/', 'divided by'],
    { concept: 'Scaling a reading', why: '1024 values divided by 4 gives 256 values, so dividing by 4 turns 0-1023 into 0-255.', retry: 'Which arithmetic operator makes the number 4 times smaller?' })),
  l27: E(3, tf('A higher frequency makes a higher-pitched sound.', true,
    { concept: 'Pitch and frequency', why: 'Pitch is how fast the speaker vibrates. More vibrations per second sound higher.', retry: 'Compare a low note and a high note on a piano.' })),
  l28: E(3, mcq('Which two colours of light do you mix to get yellow on an RGB LED?', ['Red and green', 'Red and blue', 'Green and blue'], 0,
    { concept: 'RGB colour mixing', why: 'Light mixes by adding: red and green together look yellow, red and blue look magenta and green and blue look cyan.', retry: 'Yellow has no blue in it.' })),
  l29: E(4, mcq('What is the normal angle range of a hobby servo?', ['0 to 90 degrees', '0 to 180 degrees', '0 to 360 degrees'], 1,
    { concept: 'Servo range', why: 'A standard hobby servo turns through about half a circle, 0 to 180 degrees.', retry: 'It cannot spin a full circle.', review: 1 })),
  l30: E(3, assessment('Module 3: Analog Output and Motion',
    'Answer all questions. You need at least 60% to pass this module assessment.',
    'This checks the knob, PWM, sound, RGB and servo topics from Topics 19 to 29.',
    [
      fill('int angle = map(value, 0, 1023, 0, ___);', '180', ['180'],
        { concept: 'map()', why: 'map() rescales a range. The reading 0-1023 becomes the servo angle 0-180.', retry: 'What is the top angle of a servo?' }),
      predict('What does map(512, 0, 1023, 0, 180) give, roughly?', ['0', '45', '90', '180'], 2,
        { concept: 'map()', why: '512 is about half of 1023, so the result is about half of 180, which is 90.', retry: 'The input is about halfway through its range.' }),
      identify('Which part has three wires named V+, GND and PWM?', ['Potentiometer', 'Servo motor', 'Passive buzzer'], 1,
        { concept: 'Servo wiring', why: 'A servo has power (V+), ground and one signal wire that carries the PWM pulses.', retry: 'Which part moves to an angle?', review: 1 }),
      mistake('Which servo wire is the mistake?', ['V+ to 5V', 'GND to GND', 'PWM wire to 5V'], 2,
        { concept: 'Servo wiring', why: 'The signal wire must go to a PWM pin such as 9. On 5V it only gets constant power, so the servo cannot be told an angle.', retry: 'Which wire carries the angle information?' }),
      tf('A higher frequency makes a higher-pitched sound.', true,
        { concept: 'Pitch and frequency', why: 'More vibrations per second sound higher.', retry: 'Think of a high note on a piano.' }),
    ])),
  l31: E(2, mcq('Which microcontroller chip do both the Arduino Uno and Nano use?', ['ESP32', 'ATmega328P', 'RP2040'], 1,
    { concept: 'Arduino Nano', why: 'The Uno and the Nano both use the ATmega328P, so the same code runs on both. The Nano is just smaller.', retry: 'Both boards run the same sketches without changes.' })),
  l32: E(4, tf('An NTC thermistor has a higher resistance when it gets hotter.', false,
    { concept: 'NTC thermistor', why: 'NTC means negative temperature coefficient: resistance goes down as the temperature goes up.', retry: 'N in NTC stands for negative.', review: 1 })),
  l33: E(3, mcq('What is a "threshold" in a sensor alarm?', ['The sensor model number', 'The value at which the alarm switches on or off', 'The pin number'], 1,
    { concept: 'Thresholds', why: 'The sketch compares the reading with a threshold. When the reading crosses it, the alarm changes state.', retry: 'It is the number your reading is compared with.' })),
  l34: E(3, mcq('In the dark, what happens to an LDR\'s resistance?', ['It goes up', 'It goes down', 'It stays the same'], 0,
    { concept: 'LDR', why: 'An LDR is a light-dependent resistor. Light lowers its resistance, so in the dark the resistance is high.', retry: 'More light means lower resistance.' })),
  l35: E(3, mcq('The night light switches on too early in the evening. What do you do to the threshold?', ['Lower it', 'Raise it', 'Nothing can fix it'], 0,
    { concept: 'Tuning a threshold', why: 'Moving the threshold so that it needs a darker reading before the light turns on stops it from reacting early.', retry: 'You want the light to wait until it is darker.' })),
  l36: E(3, mcq('What would go wrong without constrain() if the temperature reached 40 degrees C?', ['The Arduino would reset', 'The computed PWM value could go above 255', 'Nothing, it is optional'], 1,
    { concept: 'constrain()', why: 'The value is scaled from the temperature and can overshoot. constrain() clamps it into the 0-255 range that analogWrite() needs.', retry: 'What is the largest value analogWrite() accepts?' })),
  l37: E(3, mcq('Why do we divide the echo time by 2?', ['The sound travels to the object and back', 'The sensor counts twice', 'The Arduino is slow'], 0,
    { concept: 'Ultrasonic distance', why: 'The measured time covers the trip there and back, so the distance to the object is half of the total path.', retry: 'The echo has to return to the sensor.' })),
  l38: E(3, mcq('What does the buzzer do when the object is closer than 10 cm?', ['Stays silent', 'Beeps slowly', 'Sounds continuously'], 2,
    { concept: 'Parking sensor', why: 'The beeps get faster as the object gets closer, and inside 10 cm they join into one steady tone.', retry: 'Closer means more urgent.' })),
  l39: E(3, identify('Which sensor detects motion by sensing infrared heat from people?', ['PIR', 'LDR', 'NTC thermistor'], 0,
    { concept: 'PIR sensor', why: 'A PIR (passive infrared) sensor detects changes in infrared heat from warm bodies. An LDR measures light and an NTC measures temperature.', retry: 'Passive infrared: it senses heat, it does not send anything out.' })),
  l40: E(3, assessment('Module 4: Sensors',
    'Answer all questions. You need at least 60% to pass this module assessment.',
    'This checks the thermistor, LDR, ultrasonic, PIR and DHT22 topics from Topics 31 to 39.',
    [
      identify('Which part measures both temperature and humidity?', ['NTC thermistor', 'LDR', 'DHT22'], 2,
        { concept: 'DHT22', why: 'The DHT22 measures temperature and humidity and sends both as digital data on one wire.', retry: 'One of them is a digital sensor with two readings.' }),
      tf('An NTC thermistor has a higher resistance when it gets hotter.', false,
        { concept: 'NTC thermistor', why: 'Negative temperature coefficient: resistance falls as it gets hotter.', retry: 'N stands for negative.' }),
      mcq('Why is the echo time of an ultrasonic sensor divided by 2?', ['The sound travels there and back', 'The sensor counts twice', 'The Arduino is slow'], 0,
        { concept: 'Ultrasonic distance', why: 'The pulse travels to the object and back, so the one-way distance is half.', retry: 'Count the whole trip of the echo.' }),
      predict('What does constrain(40, 0, 30) return?', ['0', '30', '40'], 1,
        { concept: 'constrain()', why: 'constrain(x, min, max) clamps x into the range. 40 is above 30, so the result is 30.', retry: 'The value cannot go above the maximum.' }),
      mistake('Which wire is the mistake on a PIR sensor that never triggers?', ['VCC to 5V', 'GND to GND', 'OUT to GND'], 2,
        { concept: 'Sensor wiring', why: 'OUT is the signal wire and must go to an input pin such as pin 4. Tied to GND it always reads LOW.', retry: 'Which wire carries the reading to the Arduino?' }),
    ])),
  l41: E(2, mcq('Why create a state diagram BEFORE writing code?', ['It is required by the compiler', 'It makes the design clear, so the code has a structure and fewer bugs', 'It makes the sketch smaller'], 1,
    { concept: 'Planning', why: 'A diagram shows every state and the event that moves between them. You then write code that follows a clear plan instead of guessing.', retry: 'What does a plan save you from later?' })),
  l42: E(3, mcq('Which order describes the doorbell, from the button press to the LED turning off?', [
    'Falling edge detected, LED on and melody plays, LED off when the melody ends',
    'LED on, wait for the button, melody plays, LED off',
    'Melody plays, then the button is read, then LED on'], 0,
    { concept: 'Following the program flow', why: 'The sketch reacts to the press (the falling edge), switches on the LED, plays the chime and then switches the LED off.', retry: 'Something has to happen first to trigger everything else.' })),
  l43: E(3, mcq('What type of USB connector does the Arduino Uno use?', ['USB-A', 'USB-B (square)', 'USB-C'], 1,
    { concept: 'Real hardware', why: 'The Uno has a square USB-B socket, the same used on many printers.', retry: 'Think of the square plug used by printers.' })),
  l44: E(3, mcq('How many digital pins does the Arduino Mega have?', ['14', '32', '54'], 2,
    { concept: 'Arduino Mega', why: 'The Mega has 54 digital pins. The Uno has 14, which is why the Mega suits larger projects.', retry: 'It has many more than the Uno.' })),
  l45: E(3, mcq('Which light comes right after yellow in this traffic light sequence?', ['Green', 'Red', 'Blue'], 1,
    { concept: 'Sequencing', why: 'The cycle is red, green, yellow, then back to red.', retry: 'Yellow warns that the light is about to stop traffic.' })),
  l46: E(3, mcq('At what voltage do the ESP32 pins work?', ['5 V', '3.3 V', '12 V'], 1,
    { concept: 'ESP32 pin voltage', why: 'ESP32 pins use 3.3 V. A 5 V signal can damage them, so check the voltage of every part you connect.', retry: 'It is lower than the Uno.' })),
  l47: E(3, tf('With INPUT_PULLUP, digitalRead() returns LOW while the button is pressed.', true,
    { concept: 'INPUT_PULLUP logic', why: 'The pull-up holds the pin HIGH. Pressing the button joins the pin to GND, which reads as LOW.', retry: 'Where does the pin go when the button is pressed?' })),
  l48: E(3, mcq('When the compiler shows many errors, which one do you fix first?', ['The last one', 'The first one at the top', 'The longest one'], 1,
    { concept: 'Debugging', why: 'One early error, such as a missing semicolon, can cause many errors below it. Fix the first, then compile again.', retry: 'Later errors are often caused by the first.' })),
  l49: E(3, fill('if (motion ___ dark) { digitalWrite(13, HIGH); }  // both must be true', '&&', ['&&', 'and'],
    { concept: 'Combining conditions', why: '&& means AND: the result is true only when both sides are true.', retry: 'Which operator means "and" in C++?' })),
  l50: E(3, assessment('Module 5: Projects and Planning',
    'Answer all questions. You need at least 60% to pass this module assessment.',
    'This checks conditions, planning and testing from the project topics 41 to 49.',
    [
      predict('motion is true and dark is false. What does (motion && dark) give?', ['true', 'false', 'It does not compile'], 1,
        { concept: 'Combining conditions', why: '&& is true only if both sides are true. dark is false, so the result is false.', retry: 'Both conditions must be true.' }),
      fill('if (motion ___ dark) { }  // both conditions must be true', '&&', ['&&', 'and'],
        { concept: 'Combining conditions', why: '&& means AND.', retry: 'Which operator means "and"?' }),
      mistake('Which line is the mistake?', ['if (motion == HIGH) {', 'if (dark = true) {', 'digitalWrite(13, HIGH);'], 1,
        { concept: 'Debugging', why: 'A single = assigns a value. A comparison needs ==, so this line sets dark to true instead of testing it.', retry: 'Look for a place where = should be ==.' }),
      identify('Which sensor tells the smart home that it is dark?', ['PIR', 'LDR', 'DHT22'], 1,
        { concept: 'Choosing sensors', why: 'The LDR measures brightness. The PIR senses motion and the DHT22 measures temperature and humidity.', retry: 'Which sensor reacts to light?' }),
      mcq('Why do we test every combination of inputs?', ['To catch bugs in cases we might otherwise miss', 'To make the board run faster', 'To avoid checking the output'], 0,
        { concept: 'Testing', why: 'A good answer says that each combination can behave differently, so testing all of them finds bugs and shows the program is correct.', retry: 'Think about what could go wrong in a combination you did not try.' }),
    ])),
};

/** The structured quiz of a quiz step, or a quiz parsed from the step text; undefined for steps that are not quizzes. */
export function getQuiz(lessonId: string, stepIndex: number): Quiz | undefined {
  const lesson = getLesson(lessonId);
  const step = lesson?.steps[stepIndex];
  if (!lesson || !step || step.type !== 'quiz') return undefined;
  const entry = QUIZZES[lessonId];
  if (entry && entry.step === stepIndex) return entry.quiz;
  return parseQuizStep(step);
}

/** Questions to show: the assessment's own questions, or the quiz itself. */
export function questionsOf(quiz: Quiz): Quiz[] {
  return quiz.questions && quiz.questions.length > 0 ? quiz.questions : [quiz];
}
