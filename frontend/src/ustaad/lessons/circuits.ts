// Machine-checkable circuits for every wire step (design: Core interfaces CircuitSpec).
//
// This module sits beside the lesson data and never edits it. Each wire step is
// written as a short list of connections in a compact notation:
//   'GND'      every ground pad of the lesson's board (one equivalence group)
//   '5V'       every 5V pad of the board
//   '13', 'A0' a board pin by name
//   'r1:2'     pin 2 of part r1 (for buttons, 'btn1:1' means either leg 1.l / 1.r)
// The notation is expanded into a CircuitSpec, the learner wires of the step,
// three authored hints and a solution text.
//
// Wire steps come in two modes:
//   build   the learner draws the wires (the lesson's own `wires` is empty here)
//   inspect the circuit is pre-wired and the step is about tracing it. Every wire
//           stays a Support wire, so `learnerWires` is empty.
// Board component ids follow Velxio's rule that the first board of a kind is
// named after the kind: arduino-uno, arduino-nano, arduino-mega, esp32.
import type {
  CircuitSpec,
  LessonPart,
  LessonV2,
  LessonWire,
  PinGroup,
  PinRef,
  PinSwap,
  RequiredConnection,
  StepV2,
} from '../core/types';
import { BOARD_5V, BOARD_GND, BOARD_NAME, PART_NAME } from './pinTables';
import { getLesson } from './index';

export interface StepCircuit {
  mode: 'build' | 'inspect';
  spec: CircuitSpec;
  /** Wires the learner draws in this step (empty for inspect steps). */
  learnerWires: LessonWire[];
  hints: [string, string, string];
  solution: string;
}

type Pair = [string, string];
interface Def {
  mode: 'build' | 'inspect';
  wires: Pair[];
  /** One authored sentence that explains the idea behind the circuit. */
  concept: string;
  /** Used when the circuit has no connections to list (an explore-only step). */
  components?: string[];
}

// ─── building blocks ────────────────────────────────────────────────────────

const led = (pin: string, r = 'r1', l = 'led1'): Pair[] => [
  [pin, `${r}:1`],
  [`${r}:2`, `${l}:A`],
  [`${l}:C`, 'GND'],
];
const pot = (): Pair[] => [['5V', 'pot1:VCC'], ['pot1:GND', 'GND'], ['A0', 'pot1:SIG']];
const buzzer = (pin = '8'): Pair[] => [[pin, 'buz1:1'], ['buz1:2', 'GND']];
const sensor = (id: string, out: string, outPin: string): Pair[] => [
  ['5V', `${id}:VCC`], [`${id}:GND`, 'GND'], [outPin, `${id}:${out}`],
];
const buttonToPin = (pin: string): Pair[] => [['btn1:1', pin], ['btn1:2', 'GND']];

const LED_CONCEPT =
  'Current needs a complete loop: pin, then resistor, then the LED anode (A), then the LED cathode (C), then ground. The resistor keeps the current safe.';
const SENSOR_CONCEPT =
  'A sensor needs power (VCC), ground (GND) and one signal wire that carries its reading to an input pin.';

const DEFS: Record<string, Record<number, Def>> = {
  l1: { 2: { mode: 'inspect', wires: [], components: ['arduino-uno', 'r1', 'led1'], concept: 'Every part has labelled pins. Before wiring anything, find the Arduino, the resistor and the LED, and the pins A and C on the LED.' } },
  l2: { 1: { mode: 'build', wires: [['5V', 'r1:1'], ['r1:2', 'led1:A'], ['led1:C', 'GND']], concept: LED_CONCEPT + ' Here the 5V pin supplies the power, so no code is needed.' } },
  l4: { 1: { mode: 'build', wires: led('13'), concept: LED_CONCEPT + ' Pin 13 is a digital output that your sketch switches on and off.' } },
  l8: { 1: { mode: 'build', wires: led('9'), concept: LED_CONCEPT + ' Pin 9 can do PWM (marked ~), which lets the sketch dim the LED.' } },
  l10: { 1: { mode: 'build', wires: led('13'), concept: LED_CONCEPT + ' This is the same circuit as the blink lesson, now from memory.' } },
  l11: { 1: { mode: 'build', wires: [['5V', 'btn1:1'], ['btn1:2', 'r1:1'], ['r1:2', 'led1:A'], ['led1:C', 'GND']], concept: 'A button is a switch in the path. When it is pressed the loop from 5V through the LED to ground is closed and the LED lights.' } },
  l12: { 1: { mode: 'build', wires: [...buttonToPin('2'), ...led('13')], concept: 'With INPUT_PULLUP the button joins pin 2 to ground when pressed. The LED is a separate output circuit on pin 13.' } },
  l19: { 1: { mode: 'build', wires: [...pot(), ...led('9')], concept: 'A potentiometer is a voltage divider: 5V and ground at the ends, and the middle pin (SIG) gives a voltage between them that you read on A0. The LED sits on PWM pin 9.' } },
  l20: { 1: { mode: 'build', wires: [...led('9', 'r1', 'led1'), ...led('10', 'r2', 'led2'), ...led('11', 'r3', 'led3')], concept: 'Three LEDs are three separate loops. Each has its own pin and resistor, and they share ground.' } },
  l21: { 1: { mode: 'build', wires: buzzer(), concept: 'The buzzer is a two-pin output: pin 1 (+) gets the signal from the Arduino and pin 2 (-) returns to ground.' } },
  l23: { 1: { mode: 'build', wires: [...buttonToPin('2'), ...buzzer(), ...led('13')], concept: 'This project has three independent circuits: a button input on pin 2, a buzzer output on pin 8 and an LED output on pin 13. They share ground.' } },
  l24: { 2: { mode: 'inspect', wires: pot(), concept: 'The potentiometer is already wired: power at one end, ground at the other, and the signal from the middle pin to analog pin A0.' } },
  l25: { 1: { mode: 'inspect', wires: led('9'), concept: LED_CONCEPT + ' It is already wired to pin 9, which supports PWM.' } },
  l26: { 1: { mode: 'inspect', wires: [...pot(), ...led('9')], concept: 'Two circuits are already wired: the potentiometer feeding A0, and an LED on PWM pin 9.' } },
  l27: { 1: { mode: 'inspect', wires: [...pot(), ...buzzer()], concept: 'The potentiometer feeds A0 and the buzzer listens on pin 8. Trace each wire to see how the knob and the sound connect.' } },
  l28: { 1: { mode: 'inspect', wires: [['9', 'rr:1'], ['rr:2', 'rgb1:R'], ['10', 'rg:1'], ['rg:2', 'rgb1:G'], ['11', 'rb:1'], ['rb:2', 'rgb1:B'], ['rgb1:COM', 'GND']], concept: 'An RGB LED is three LEDs in one package. Each colour has its own resistor and PWM pin, and the common pin (COM) goes to ground.' } },
  l29: { 2: { mode: 'inspect', wires: [['5V', 'sv1:V+'], ['sv1:GND', 'GND'], ['9', 'sv1:PWM']], concept: 'A servo has three wires: power (V+), ground, and a PWM signal that tells it which angle to move to.' } },
  l30: { 1: { mode: 'inspect', wires: [...pot(), ['5V', 'sv1:V+'], ['sv1:GND', 'GND'], ['9', 'sv1:PWM']], concept: 'The potentiometer and the servo share the 5V and GND pins. The pot reads on A0 and the servo is driven from pin 9.' } },
  l32: { 2: { mode: 'inspect', wires: sensor('ntc1', 'OUT', 'A1'), concept: SENSOR_CONCEPT + ' The thermistor signal goes to analog pin A1.' } },
  l33: { 1: { mode: 'inspect', wires: [...sensor('ntc1', 'OUT', 'A1'), ...led('13'), ...buzzer()], concept: 'One sensor input (A1) and two outputs: an LED on pin 13 and a buzzer on pin 8, all sharing ground.' } },
  l34: { 1: { mode: 'inspect', wires: sensor('ldr1', 'AO', 'A0'), concept: SENSOR_CONCEPT + ' The light sensor analog output (AO) goes to A0.' } },
  l35: { 1: { mode: 'inspect', wires: [...sensor('ldr1', 'AO', 'A0'), ...led('13')], concept: 'The light sensor feeds A0 and the LED on pin 13 shows the decision your code makes.' } },
  l36: { 1: { mode: 'inspect', wires: [...sensor('ntc1', 'OUT', 'A1'), ...led('9')], concept: 'The thermistor feeds A1. The LED on PWM pin 9 acts as a fan whose brightness your code controls.' } },
  l37: { 1: { mode: 'inspect', wires: [['5V', 'sr1:VCC'], ['sr1:GND', 'GND'], ['9', 'sr1:TRIG'], ['10', 'sr1:ECHO']], concept: 'The ultrasonic sensor sends a pulse on TRIG (pin 9) and reports the echo time on ECHO (pin 10).' } },
  l38: { 1: { mode: 'inspect', wires: [['5V', 'sr1:VCC'], ['sr1:GND', 'GND'], ['9', 'sr1:TRIG'], ['10', 'sr1:ECHO'], ...buzzer()], concept: 'The distance sensor uses pins 9 and 10, and the buzzer on pin 8 warns you when something is close.' } },
  l39: { 1: { mode: 'inspect', wires: [...sensor('pir1', 'OUT', '4'), ...led('13'), ...buzzer()], concept: 'The PIR sensor raises its OUT pin (pin 4) when it sees motion. An LED on pin 13 and a buzzer on pin 8 respond to it.' } },
  l40: { 1: { mode: 'inspect', wires: sensor('dht1', 'SDA', '7'), concept: 'The DHT22 sends temperature and humidity as digital data on one wire (SDA, pin 7), plus power and ground.' } },
  l42: { 0: { mode: 'build', wires: [...buttonToPin('2'), ...led('13'), ...buzzer()], concept: 'The doorbell is three circuits: a button input on pin 2, an LED output on pin 13 and a buzzer output on pin 8. They share ground.' } },
  l44: { 1: { mode: 'inspect', wires: [...led('22', 'r0', 'led0'), ...led('24'), ...led('26', 'r2', 'led2'), ...led('28', 'r3', 'led3'), ...led('30', 'r4', 'led4'), ...led('32', 'r5', 'led5')], concept: 'Six LEDs each have their own Mega pin (22 to 32, even numbers) and resistor, and all cathodes go to ground. Those pins only exist on the Mega.' } },
  l45: { 1: { mode: 'inspect', wires: [...led('22', 'rr', 'ledr'), ...led('24', 'ry', 'ledy'), ...led('26', 'rg', 'ledg')], concept: 'A traffic light is three LED circuits on Mega pins 22, 24 and 26, with all cathodes on ground.' } },
  l46: { 1: { mode: 'inspect', wires: led('2'), concept: LED_CONCEPT + ' On the ESP32 the LED is on GPIO 2 and the logic level is 3.3V, so it is a little dimmer than on an Uno.' } },
  l47: { 1: { mode: 'inspect', wires: [...buttonToPin('4'), ...led('2')], concept: 'The button joins GPIO 4 to ground when pressed. The LED is a separate output on GPIO 2.' } },
  l49: { 2: { mode: 'inspect', wires: [...sensor('pir1', 'OUT', '4'), ...sensor('ldr1', 'AO', 'A0'), ...sensor('ntc1', 'OUT', 'A1'), ...led('13'), ...led('9', 'r2', 'led2')], concept: 'Three sensors (PIR on pin 4, light on A0, temperature on A1) and two LEDs (pins 13 and 9) all share power and ground. Check each wire against the pin plan.' } },
};

// ─── expansion ──────────────────────────────────────────────────────────────

function partTypes(lesson: LessonV2): Map<string, string> {
  return new Map(lesson.components.map((c: LessonPart) => [c.id, c.type]));
}

interface Ctx { lesson: LessonV2; board: string; types: Map<string, string> }

function partName(ctx: Ctx, id: string): string {
  const t = ctx.types.get(id);
  return `${t ? PART_NAME[t] ?? 'part' : 'part'} ${id}`;
}

function resolve(ctx: Ctx, token: string): { group: PinGroup; wirePin: PinRef } {
  const board = ctx.board;
  const boardName = BOARD_NAME[board] ?? board;
  if (token === 'GND') {
    const pins = BOARD_GND[board];
    return { group: { anyOf: pins.map((pin) => ({ componentId: board, pin })), label: `${boardName} GND` }, wirePin: { componentId: board, pin: pins[0] } };
  }
  if (token === '5V') {
    const pins = BOARD_5V[board];
    return { group: { anyOf: pins.map((pin) => ({ componentId: board, pin })), label: `${boardName} 5V` }, wirePin: { componentId: board, pin: pins[0] } };
  }
  const colon = token.indexOf(':');
  if (colon < 0) {
    const ref = { componentId: board, pin: token };
    return { group: { anyOf: [ref], label: `${boardName} pin ${token}` }, wirePin: ref };
  }
  const id = token.slice(0, colon);
  const pin = token.slice(colon + 1);
  if (ctx.types.get(id) === 'wokwi-pushbutton') {
    const anyOf = [`${pin}.l`, `${pin}.r`].map((p) => ({ componentId: id, pin: p }));
    return { group: { anyOf, label: `${partName(ctx, id)} pin ${pin}` }, wirePin: anyOf[0] };
  }
  const ref = { componentId: id, pin };
  const label =
    ctx.types.get(id) === 'wokwi-led' ? `${partName(ctx, id)} ${pin === 'A' ? 'anode (A)' : 'cathode (C)'}` : `${partName(ctx, id)} pin ${pin}`;
  return { group: { anyOf: [ref], label }, wirePin: ref };
}

function whyFor(ctx: Ctx, a: string, b: string): string {
  const both = [a, b];
  const part = (t: string) => (t.includes(':') ? t.split(':')[0] : '');
  const other = (pred: (t: string) => boolean) => both.find((t) => !pred(t)) ?? '';
  if (both.includes('GND')) {
    const p = part(other((t) => t === 'GND'));
    return `Returns current from ${p ? partName(ctx, p) : 'the circuit'} to ground so the loop is complete.`;
  }
  if (both.includes('5V')) {
    const p = part(other((t) => t === '5V'));
    return `Powers ${p ? partName(ctx, p) : 'the circuit'} from the 5V supply.`;
  }
  const ledPin = both.find((t) => t.endsWith(':A') && ctx.types.get(part(t)) === 'wokwi-led');
  if (ledPin) return `Current must enter the LED at its anode (A), so the resistor connects here.`;
  const res = both.find((t) => ctx.types.get(part(t)) === 'wokwi-resistor');
  const board = both.find((t) => !t.includes(':'));
  if (res && board) return `Pin ${board} drives ${partName(ctx, part(res))}, which limits the current.`;
  if (board) return `Carries the signal between ${partName(ctx, part(other((t) => t === board)))} and board pin ${board}.`;
  return `Joins ${partName(ctx, part(a))} to ${partName(ctx, part(b))}.`;
}

function swaps(ctx: Ctx, ids: string[]): PinSwap[] {
  const out: PinSwap[] = [];
  for (const id of ids) {
    const t = ctx.types.get(id);
    if (t === 'wokwi-resistor') out.push({ componentId: id, swap: [['1', '2']] });
    if (t === 'wokwi-pushbutton') out.push({ componentId: id, swap: [['1.l', '2.l'], ['1.r', '2.r']] });
  }
  return out;
}

function expand(lessonId: string, stepIndex: number, def: Def, ctx: Ctx): StepCircuit {
  const required: RequiredConnection[] = [];
  const learnerWires: LessonWire[] = [];
  const partIds: string[] = [];
  const note = (t: string) => {
    if (t.includes(':')) {
      const id = t.split(':')[0];
      if (!partIds.includes(id)) partIds.push(id);
    }
  };
  def.wires.forEach(([ta, tb], i) => {
    const a = resolve(ctx, ta);
    const b = resolve(ctx, tb);
    note(ta); note(tb);
    const id = `${lessonId}-s${stepIndex}-c${i + 1}`;
    required.push({ id, a: a.group, b: b.group, why: whyFor(ctx, ta, tb) });
    if (def.mode === 'build') {
      const fromSupply = ta === '5V' || tb === '5V';
      learnerWires.push({
        id: `${lessonId}-s${stepIndex}-w${i + 1}`,
        start: { componentId: a.wirePin.componentId, pinName: a.wirePin.pin },
        end: { componentId: b.wirePin.componentId, pinName: b.wirePin.pin },
        color: fromSupply ? 'red' : ta === 'GND' || tb === 'GND' ? 'black' : 'green',
        waypoints: [],
      });
    }
  });
  const leds = partIds.filter((id) => ctx.types.get(id) === 'wokwi-led');
  const spec: CircuitSpec = {
    required,
    polarized: leds.map((componentId) => ({ componentId, anode: 'A', cathode: 'C', towardSupply: 'anode' as const })),
    seriesResistorFor: leds,
    requiredComponents: [ctx.board, ...(def.components ?? []).filter((c) => c !== ctx.board), ...partIds],
    orientations: swaps(ctx, partIds),
  };
  const names = [...new Set(partIds.map((id) => partName(ctx, id)))];
  const first = required[0];
  const list = required.map((r, i) => `${i + 1}. ${r.a.label} to ${r.b.label}`).join('\n');
  const hints: [string, string, string] =
    def.mode === 'build'
      ? [
          def.concept,
          names.length ? `You need the ${BOARD_NAME[ctx.board]} and these parts: ${names.join(', ')}.` : `Use the ${BOARD_NAME[ctx.board]} pins shown on the canvas.`,
          first ? `Draw a wire from ${first.a.label} to ${first.b.label}. Then continue down the list in the checklist.` : 'Follow the checklist.',
        ]
      : [
          def.concept,
          names.length ? `Find these parts on the canvas: ${names.join(', ')}.` : `Find the ${BOARD_NAME[ctx.board]} and the parts on the canvas.`,
          first ? `Click the wire between ${first.a.label} and ${first.b.label} to follow where it goes.` : 'Click each part to see its labelled pins.',
        ];
  const solution =
    def.mode === 'build'
      ? `Draw ${required.length} wire${required.length === 1 ? '' : 's'}:\n${list}`
      : required.length
        ? `The circuit is already wired. These are the ${required.length} connections:\n${list}`
        : 'Nothing needs to be wired in this step. Look at each part and its labelled pins.';
  return { mode: def.mode, spec, learnerWires, hints, solution };
}

// ─── public API ─────────────────────────────────────────────────────────────

const CACHE = new Map<string, Record<number, StepCircuit>>();

function stepsFor(lessonId: string): Record<number, StepCircuit> | undefined {
  const defs = DEFS[lessonId];
  if (!defs) return undefined;
  const hit = CACHE.get(lessonId);
  if (hit) return hit;
  const lesson = getLesson(lessonId);
  if (!lesson) return undefined;
  const ctx: Ctx = { lesson, board: lesson.board, types: partTypes(lesson) };
  const out: Record<number, StepCircuit> = {};
  for (const [idx, def] of Object.entries(defs)) out[Number(idx)] = expand(lessonId, Number(idx), def, ctx);
  CACHE.set(lessonId, out);
  return out;
}

/** Ids of lessons that have at least one wire step with a circuit. */
export function circuitLessonIds(): string[] {
  return Object.keys(DEFS);
}

/** The authored definition of a wire step (connections in compact notation, mode, concept), for text builders. */
export function getCircuitDef(lessonId: string, stepIndex: number): Readonly<Def> | undefined {
  return DEFS[lessonId]?.[stepIndex];
}
export type CircuitDef = Def;

export function getStepCircuit(lessonId: string, stepIndex: number): StepCircuit | undefined {
  return stepsFor(lessonId)?.[stepIndex];
}

/** The lesson step with `circuit`, `learnerWires`, `hints`, `solution` and `wireMode` filled in. v1 fields are unchanged. */
export function stepWithCircuit(lesson: LessonV2, stepIndex: number): StepV2 {
  const step = lesson.steps[stepIndex];
  const c = getStepCircuit(lesson.id, stepIndex);
  if (!step || !c) return step;
  return { ...step, circuit: c.spec, learnerWires: c.learnerWires.map((w) => w.id), hints: c.hints, solution: c.solution, wireMode: c.mode };
}

/** Learner wires of every build step of the lesson, in step order. */
export function learnerWiresOf(lesson: LessonV2, upToStepInclusive = Number.POSITIVE_INFINITY): LessonWire[] {
  const steps = stepsFor(lesson.id);
  if (!steps) return [];
  return Object.keys(steps)
    .map(Number)
    .filter((i) => i <= upToStepInclusive)
    .sort((a, b) => a - b)
    .flatMap((i) => steps[i].learnerWires);
}

/** Every lesson wire is either built by the learner in a wire step or provided by the lesson. */
export function classifyWires(lesson: LessonV2): { learner: LessonWire[]; support: LessonWire[] } {
  const learner = learnerWiresOf(lesson);
  const learnerIds = new Set(learner.map((w) => w.id));
  return { learner, support: lesson.wires.filter((w) => !learnerIds.has(w.id)) };
}

/** Every wire of a topic's finished circuit: the Support wires and the wires the learner builds in its wire steps. */
export function completeWiresOf(lesson: LessonV2): LessonWire[] {
  const { support, learner } = classifyWires(lesson);
  return [...support, ...learner];
}
/**
 * The circuit to load when a step starts: the lesson's parts, its Support wires and
 * the learner wires of wire steps before this one, but not this step's own wires.
 */
export function starterFor(lesson: LessonV2, stepIndex: number): { components: LessonPart[]; wires: LessonWire[] } {
  const { support } = classifyWires(lesson);
  return { components: lesson.components, wires: [...support, ...learnerWiresOf(lesson, stepIndex - 1)] };
}

/** The circuit as it should look once the step is solved. */
export function solvedFor(lesson: LessonV2, stepIndex: number): { components: LessonPart[]; wires: LessonWire[] } {
  const { support } = classifyWires(lesson);
  return { components: lesson.components, wires: [...support, ...learnerWiresOf(lesson, stepIndex)] };
}
