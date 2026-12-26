// Lesson schema v2. The type definitions live in core/types.ts; this module
// re-exports them and adds the runtime constants and the v1 -> v2 decorator.
import type {
  IllustrationId,
  LessonPart,
  LessonV2,
  LessonWire,
  SkillId,
  StepV2,
} from '../core/types';

export type {
  BoardKind,
  CircuitSpec,
  IllustrationId,
  LessonPart,
  LessonV2,
  LessonWire,
  Quiz,
  SkillId,
  StepType,
  StepV2,
} from '../core/types';

export const SKILL_IDS: readonly SkillId[] = [
  'leds', 'digital-output', 'digital-input', 'analog-input', 'pwm',
  'sound', 'sensors', 'motors', 'debugging', 'planning',
];

export const ILLUSTRATION_IDS: readonly IllustrationId[] = [
  'led', 'resistor', 'button', 'buzzer', 'potentiometer', 'servo',
  'sensor', 'ultrasonic', 'rgb', 'uno', 'nano-mega', 'esp32',
  'breadboard-circuit', 'code-serial', 'loop-timing', 'button-pullup', 'sound-wave', 'analog-dial',
  'pwm-wave', 'servo-arm', 'temp-light-sensor', 'sonar', 'debug', 'smart-home', 'variables',
  'functions', 'for-loop', 'led-array', 'state-machine', 'traffic-light',
];

export const CHALLENGE_NUMS: readonly number[] = [10, 20, 30, 40, 50];
export const CURRENT_CONTENT_VERSION = 1;

/** The v1 lesson shape: everything a lesson had before schema v2. */
export interface LessonV1 {
  id: string;
  num: number;
  level: 1 | 2 | 3 | 4 | 5;
  board: LessonV2['board'];
  title: string;
  tagline: string;
  steps: StepV2[];
  code: string;
  components: LessonPart[];
  wires: LessonWire[];
}

export type LessonMeta = Pick<LessonV2, 'difficulty' | 'skills' | 'illustration'>;

/** Add the v2 fields to a v1 lesson. Every v1 field is passed through untouched. */
export function toV2(lesson: LessonV1, meta: LessonMeta): LessonV2 {
  return {
    ...lesson,
    difficulty: meta.difficulty,
    skills: meta.skills,
    contentVersion: CURRENT_CONTENT_VERSION,
    isChallenge: CHALLENGE_NUMS.includes(lesson.num),
    illustration: meta.illustration,
  };
}
