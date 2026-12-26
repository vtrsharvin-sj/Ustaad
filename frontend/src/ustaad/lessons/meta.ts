// Per-lesson v2 metadata: difficulty, skills and illustration.
import type { LessonMeta } from './schema';

type D = LessonMeta['difficulty'];
const m = (
  difficulty: D,
  illustration: LessonMeta['illustration'],
  ...skills: LessonMeta['skills']
): LessonMeta => ({ difficulty, illustration, skills });

export const LESSON_META: Record<string, LessonMeta> = {
  // Level 1: First Circuit
  l1: m('beginner', 'led', 'leds'),
  l2: m('beginner', 'breadboard-circuit', 'leds'),
  l3: m('beginner', 'loop-timing', 'digital-output'),
  l4: m('beginner', 'led', 'leds', 'digital-output'),
  l5: m('beginner', 'variables', 'digital-output'),
  l6: m('beginner', 'for-loop', 'leds', 'digital-output'),
  l7: m('beginner', 'functions', 'digital-output'),
  l8: m('beginner', 'pwm-wave', 'leds', 'pwm'),
  l9: m('beginner', 'code-serial', 'debugging'),
  l10: m('beginner', 'breadboard-circuit', 'leds', 'digital-output'),
  // Level 2: Push Button
  l11: m('beginner', 'button', 'digital-input'),
  l12: m('beginner', 'button-pullup', 'digital-input'),
  l13: m('beginner', 'button', 'digital-input'),
  l14: m('beginner', 'state-machine', 'digital-input', 'digital-output'),
  l15: m('beginner', 'loop-timing', 'digital-output'),
  l16: m('beginner', 'led-array', 'leds', 'digital-output'),
  l17: m('beginner', 'for-loop', 'digital-output'),
  l18: m('beginner', 'state-machine', 'digital-input', 'planning'),
  l19: m('beginner', 'potentiometer', 'analog-input'),
  l20: m('beginner', 'traffic-light', 'leds', 'digital-output', 'planning'),
  // Level 3: Buzzer, sound and motion
  l21: m('intermediate', 'buzzer', 'sound'),
  l22: m('intermediate', 'sound-wave', 'sound'),
  l23: m('intermediate', 'button', 'sound', 'digital-input'),
  l24: m('intermediate', 'analog-dial', 'analog-input'),
  l25: m('intermediate', 'pwm-wave', 'pwm', 'leds'),
  l26: m('intermediate', 'potentiometer', 'analog-input', 'pwm'),
  l27: m('intermediate', 'sound-wave', 'analog-input', 'sound'),
  l28: m('intermediate', 'rgb', 'pwm', 'leds'),
  l29: m('intermediate', 'servo-arm', 'motors'),
  l30: m('intermediate', 'servo', 'motors', 'analog-input'),
  // Level 4: Sensors on the Arduino Nano
  l31: m('intermediate', 'nano-mega', 'leds', 'digital-output'),
  l32: m('intermediate', 'temp-light-sensor', 'sensors', 'analog-input'),
  l33: m('intermediate', 'sensor', 'sensors', 'sound'),
  l34: m('intermediate', 'temp-light-sensor', 'sensors', 'analog-input'),
  l35: m('intermediate', 'led', 'sensors', 'leds'),
  l36: m('intermediate', 'pwm-wave', 'sensors', 'pwm'),
  l37: m('intermediate', 'sonar', 'sensors'),
  l38: m('intermediate', 'ultrasonic', 'sensors', 'sound'),
  l39: m('intermediate', 'sensor', 'sensors', 'digital-input'),
  l40: m('intermediate', 'temp-light-sensor', 'sensors'),
  // Level 5: Final projects
  l41: m('advanced', 'state-machine', 'planning'),
  l42: m('advanced', 'button-pullup', 'digital-input', 'sound', 'leds'),
  l43: m('advanced', 'uno', 'planning'),
  l44: m('advanced', 'nano-mega', 'digital-output'),
  l45: m('advanced', 'traffic-light', 'leds', 'planning'),
  l46: m('advanced', 'esp32', 'digital-output'),
  l47: m('advanced', 'button-pullup', 'digital-input'),
  l48: m('advanced', 'debug', 'debugging'),
  l49: m('advanced', 'state-machine', 'planning', 'sensors'),
  l50: m('advanced', 'smart-home', 'sensors', 'planning', 'debugging'),
};
