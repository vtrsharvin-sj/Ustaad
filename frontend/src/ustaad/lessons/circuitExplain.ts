// Short "why it works" and "what to expect" texts for every wire step that has a circuit spec
// (task 9.15). Kept beside, not inside, the lesson data so lesson content stays unchanged.
// These are authored English text. In Hindi and Tamil they reach the learner through the runtime
// translation path (Phase 5, task 11.8), like step text; until then the English text is shown.
export interface CircuitExplain {
  /** One or two sentences: why this wiring works. */
  why: string;
  /** One sentence: what the learner should see after pressing Run. */
  expected: string;
}

const LOOP = 'a closed loop from the supply, through the parts, back to ground';
const E: Record<string, Record<number, CircuitExplain>> = {
  l1: {
    2: {
      why: 'Each part has labelled pins. The LED anode (A) is the positive leg and the cathode (C) is the negative leg, and the resistor will sit in series between them and the supply.',
      expected: 'Nothing is wired yet, so nothing lights. This step is about finding the pins.',
    },
  },
  l2: {
    1: {
      why: 'Current flows from 5V through the resistor, which limits it, then through the LED from anode to cathode and back to GND. That closed loop is why it lights.',
      expected: 'Press Run: the LED stays on.',
    },
  },
  l4: {
    1: {
      why: 'Pin 13 is a digital output. When your sketch sets it HIGH, current flows from the pin through the resistor and the LED to GND. When it sets it LOW, the loop stops.',
      expected: 'Press Run: the LED follows what your sketch does on pin 13.',
    },
  },
  l8: {
    1: {
      why: 'Pin 9 supports PWM. Switching it on and off very fast changes the average current, so the same loop through the resistor and the LED gives a dimmer or brighter light.',
      expected: 'Press Run: the LED brightness follows your sketch on pin 9.',
    },
  },
  l10: {
    1: {
      why: 'This is the blink circuit: pin 13, resistor, LED anode to cathode, then GND. The resistor keeps the current safe for the LED.',
      expected: 'Press Run: the LED follows what your sketch does on pin 13.',
    },
  },
  l11: {
    1: {
      why: `The button is a switch in the path. Pressed, it closes ${LOOP} through the resistor and the LED. Released, the loop is open and the LED goes dark.`,
      expected: 'Press Run, then press the button on the canvas: the LED lights while it is held.',
    },
  },
  l12: {
    1: {
      why: 'With INPUT_PULLUP the pin reads HIGH until the button joins it to GND, so a press reads LOW. The LED is a separate output loop on pin 13.',
      expected: 'Press Run, then press the button: the sketch reads the press and drives the LED.',
    },
  },
  l19: {
    1: {
      why: 'The potentiometer divides 5V: its two ends sit at 5V and GND and the middle pin gives a voltage between them, which A0 reads. The LED is its own PWM loop on pin 9.',
      expected: 'Press Run, then turn the knob: the reading on A0 changes and the sketch can use it to dim the LED.',
    },
  },
  l20: {
    1: {
      why: 'Three LEDs are three separate loops. Each has its own pin and resistor and they share GND, so the sketch can switch each one independently.',
      expected: 'Press Run: the LEDs follow the timing in your sketch.',
    },
  },
  l21: {
    1: {
      why: 'The buzzer is a two-pin output. The Arduino sends a signal to pin 1 (+) and pin 2 (-) returns to GND, so a changing signal makes the buzzer vibrate.',
      expected: 'Press Run: the buzzer plays the tone from your sketch. The simulator shows it as sound, not as light.',
    },
  },
  l23: {
    1: {
      why: 'There are three independent circuits: the button input on pin 2, the buzzer output on pin 8 and the LED output on pin 13. They share GND.',
      expected: 'Press Run, then press the button: the sketch reacts through the buzzer and the LED.',
    },
  },
  l24: {
    2: {
      why: 'The potentiometer has 5V at one end, GND at the other and its middle pin to A0, so the voltage at A0 rises and falls as you turn the knob.',
      expected: 'Press Run and turn the knob: the number read on A0 moves between 0 and 1023.',
    },
  },
  l25: {
    1: {
      why: 'The LED is in a loop from pin 9 through the resistor to GND. Pin 9 supports PWM, which is what lets analogWrite() dim it.',
      expected: 'Press Run: the LED glows brighter and dimmer.',
    },
  },
  l26: {
    1: {
      why: 'The potentiometer feeds A0 with a voltage and the LED on PWM pin 9 shows the result, so turning the knob changes the brightness.',
      expected: 'Press Run and turn the knob: the LED gets brighter and dimmer.',
    },
  },
  l27: {
    1: {
      why: 'The potentiometer feeds A0 and the buzzer listens on pin 8, so the sketch can turn the knob position into a pitch.',
      expected: 'Press Run and turn the knob: the pitch changes.',
    },
  },
  l28: {
    1: {
      why: 'An RGB LED is three LEDs in one package. Each colour has its own resistor and PWM pin and the common pin (COM) returns to GND, so mixing the three brightnesses mixes the colour.',
      expected: 'Press Run: the LED shows the colours your sketch mixes.',
    },
  },
  l29: {
    2: {
      why: 'A servo needs power (V+), GND and a PWM signal. The signal pulse width tells it which angle to move to.',
      expected: 'Press Run: the servo arm moves to the angles in your sketch.',
    },
  },
  l30: {
    1: {
      why: 'The potentiometer and the servo share 5V and GND. The pot reads on A0 and the servo is driven from pin 9, so the sketch turns knob position into an angle.',
      expected: 'Press Run and turn the knob: the servo arm follows it.',
    },
  },
  l32: {
    2: {
      why: 'The thermistor changes its resistance with heat, which changes the voltage at A1. The Arduino reads that voltage as a number.',
      expected: 'Press Run: the sketch prints temperature readings, and they change when you change the sensor value.',
    },
  },
  l33: {
    1: {
      why: 'One sensor input (A1) and two outputs: an LED on pin 13 and a buzzer on pin 8, all sharing GND. The sketch compares the reading with a threshold and switches the outputs.',
      expected: 'Press Run: the LED and buzzer react when the temperature crosses the threshold.',
    },
  },
  l34: {
    1: {
      why: 'The light sensor changes its output voltage with brightness and its analog output (AO) goes to A0, which reads it as a number.',
      expected: 'Press Run: the sketch prints light readings, and they change with the brightness.',
    },
  },
  l35: {
    1: {
      why: 'The light sensor feeds A0 and the LED on pin 13 shows the decision your code makes: dark means LED on.',
      expected: 'Press Run: the LED turns on when the brightness drops below the threshold.',
    },
  },
  l36: {
    1: {
      why: 'The thermistor feeds A1 and the LED on PWM pin 9 acts as a fan, so a higher temperature gives a higher PWM value and a brighter LED.',
      expected: 'Press Run: the LED gets brighter as the temperature rises.',
    },
  },
  l37: {
    1: {
      why: 'The sensor sends a sound pulse when pin 9 (TRIG) goes HIGH and reports the echo time on pin 10 (ECHO). The time gives the distance.',
      expected: 'Press Run: the sketch prints a distance that changes as you move the obstacle.',
    },
  },
  l38: {
    1: {
      why: 'The distance sensor uses pins 9 and 10 and the buzzer on pin 8 warns you, so a shorter echo time can mean a faster beep.',
      expected: 'Press Run: the buzzer beeps faster as the obstacle gets closer.',
    },
  },
  l39: {
    1: {
      why: 'The PIR sensor raises its OUT pin (pin 4) when it sees motion. The sketch reads it and switches the LED on pin 13 and the buzzer on pin 8.',
      expected: 'Press Run: the LED and buzzer react when the sensor detects motion.',
    },
  },
  l40: {
    1: {
      why: 'The DHT22 sends temperature and humidity as digital data on one wire (SDA, pin 7), with power and GND on its other pins.',
      expected: 'Press Run: the sketch prints temperature and humidity readings.',
    },
  },
  l42: {
    0: {
      why: 'The doorbell is three circuits: the button input on pin 2, the LED output on pin 13 and the buzzer output on pin 8. They share GND.',
      expected: 'Press Run, then press the button: the buzzer sounds and the LED lights.',
    },
  },
  l44: {
    1: {
      why: 'Six LEDs each have their own Mega pin (22 to 32, even numbers) and resistor, and all cathodes go to GND. These pins only exist on the Mega.',
      expected: 'Press Run: the LEDs light in the pattern your sketch makes.',
    },
  },
  l45: {
    1: {
      why: 'A traffic light is three LED loops on Mega pins 22, 24 and 26, each with its own resistor and all cathodes on GND.',
      expected: 'Press Run: the lights change in the timing your sketch sets.',
    },
  },
  l46: {
    1: {
      why: 'The LED is on GPIO 2 in a loop through its resistor to GND. The ESP32 pin gives 3.3V, so the LED is a little dimmer than on an Uno.',
      expected: 'Press Run: the LED follows what your sketch does on GPIO 2.',
    },
  },
  l47: {
    1: {
      why: 'The button joins GPIO 4 to GND when pressed, and the LED is a separate output on GPIO 2.',
      expected: 'Press Run, then press the button: the sketch counts the presses.',
    },
  },
  l49: {
    2: {
      why: 'Three sensors (PIR on pin 4, light on A0, temperature on A1) and two LEDs (pins 13 and 9) share power and GND. Each signal has its own pin, so nothing is mixed up.',
      expected: 'This is a plan for the capstone project. Nothing needs to run yet.',
    },
  },
};

export function getCircuitExplain(lessonId: string, step: number): CircuitExplain | undefined {
  return E[lessonId]?.[step];
}

/** "l2/1"-style keys of every entry, for tests. */
export function circuitExplainKeys(): string[] {
  return Object.entries(E).flatMap(([id, steps]) => Object.keys(steps).map((s) => `${id}/${s}`));
}
