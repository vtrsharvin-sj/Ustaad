// Core types for the Ustaad learning platform (design: Components and Interfaces).
// Pure types only: no React, DOM, fetch or storage imports.

export type Lang = 'en-IN' | 'hi-IN' | 'ta-IN';
export type StepType = 'explain' | 'wire' | 'code' | 'run' | 'quiz';
export type BoardKind = 'arduino-uno' | 'raspberry-pi-pico' | 'esp32' | 'arduino-nano' | 'arduino-mega';

export type SkillId =
  | 'leds'
  | 'digital-output'
  | 'digital-input'
  | 'analog-input'
  | 'pwm'
  | 'sound'
  | 'sensors'
  | 'motors'
  | 'debugging'
  | 'planning';

export type IllustrationId =
  | 'led'
  | 'resistor'
  | 'button'
  | 'buzzer'
  | 'potentiometer'
  | 'servo'
  | 'sensor'
  | 'ultrasonic'
  | 'rgb'
  | 'uno'
  | 'nano-mega'
  | 'esp32'
  | 'breadboard-circuit'
  | 'code-serial'
  | 'loop-timing'
  | 'button-pullup'
  | 'sound-wave'
  | 'analog-dial'
  | 'pwm-wave'
  | 'servo-arm'
  | 'temp-light-sensor'
  | 'sonar'
  | 'debug'
  | 'smart-home'
  | 'variables'
  | 'functions'
  | 'for-loop'
  | 'led-array'
  | 'state-machine'
  | 'traffic-light';

export interface PinRef { componentId: string; pin: string }
export interface PinGroup { anyOf: PinRef[]; label: string }
export interface RequiredConnection { id: string; a: PinGroup; b: PinGroup; why: string }
/**
 * A part whose two sides are interchangeable (resistor, push button). swap
 * lists pin pairs exchanged together: the validator accepts the spec as written
 * or with every pair of one entry swapped, as one consistent orientation.
 */
export interface PinSwap { componentId: string; swap: [string, string][] }
export interface CircuitSpec {
  required: RequiredConnection[];
  polarized: { componentId: string; anode: string; cathode: string; towardSupply: 'anode' }[];
  seriesResistorFor: string[];
  requiredComponents: string[];
  /** Interchangeable-side parts; see PinSwap. Absent means no swappable parts. */
  orientations?: PinSwap[];
}

export interface Quiz {
  kind: 'mcq' | 'truefalse' | 'predict' | 'identify' | 'findMistake' | 'fillCode' | 'practical' | 'open';
  prompt: string;
  options?: { id: string; text: string }[];
  answer?: string | string[];
  keywords?: string[];
  explanation: string;
  concept: string;
  circuit?: CircuitSpec;
  /** fillCode / predict: other answers that count as correct, compared after `normalizeAnswer` (answer is the canonical form). */
  acceptedAnswers?: string[];
  /** One sentence shown after a wrong answer, before the retry. Does not give the answer away. */
  retryHint?: string;
  /** Index of the lesson step to reread after a wrong answer. */
  reviewConceptStep?: number;
  /**
   * Module assessments only. When present, the learner answers every question and passes with at
   * least `passThreshold` (0..1, default 0.6) of them correct. The fields above then describe the
   * assessment as a whole and `kind` repeats the first question's kind.
   */
  questions?: Quiz[];
  passThreshold?: number;
}

export interface LessonPart {
  type: string;
  id: string;
  x: number;
  y: number;
  properties: Record<string, unknown>;
}

export interface LessonWire {
  id: string;
  start: { componentId: string; pinName: string };
  end: { componentId: string; pinName: string };
  color: string;
  waypoints: { x: number; y: number }[];
}

export interface StepV2 {
  type: StepType;
  heading: string;
  content: string;
  /** v1 field: expected keywords for quiz scoring. */
  keywords?: string[];
  hints?: [string, string, string];
  solution?: string;
  circuit?: CircuitSpec;
  learnerWires?: string[];
  /** wire steps: 'build' = learner draws the wires; 'inspect' = circuit is pre-wired (trace and understand). */
  wireMode?: 'build' | 'inspect';
  quiz?: Quiz;
  example?: string;
}

export interface LessonV2 {
  id: string;
  num: number;
  level: 1 | 2 | 3 | 4 | 5;
  board: BoardKind;
  title: string;
  tagline: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  skills: SkillId[];
  contentVersion: number;
  isChallenge: boolean;
  illustration: IllustrationId;
  steps: StepV2[];
  code: string;
  components: LessonPart[];
  wires: LessonWire[];
}
