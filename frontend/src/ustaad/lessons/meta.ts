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
  l2: m('beginner', 'led', 'leds'),
  l3: m('beginner', 'uno', 'digital-output'),
  l4: m('beginner', 'led', 'leds', 'digital-output'),
  l5: m('beginner', 'uno', 'digital-output'),
  l6: m('beginner', 'led', 'leds', 'digital-output'),
  l7: m('beginner', 'led', 'digital-output'),
  l8: m('beginner', 'led', 'leds', 'pwm'),
  l9: m('beginner', 'uno', 'debugging'),
  l10: m('beginner', 'led', 'leds', 'digital-output'),
  // Level 2: Push Button
  l11: m('beginner', 'button', 'digital-input'),
  l12: m('beginner', 'button', 'digital-input'),
  l13: m('beginner', 'button', 'digital-input'),
  l14: m('beginner', 'button', 'digital-input', 'digital-output'),
  l15: m('beginner', 'led', 'digital-output'),
  l16: m('beginner', 'led', 'leds', 'digital-output'),
  l17: m('beginner', 'led', 'digital-output'),
  l18: m('beginner', 'button', 'digital-input', 'planning'),
  l19: m('beginner', 'potentiometer', 'analog-input'),
  l20: m('beginner', 'led', 'leds', 'digital-output', 'planning'),
  // Level 3: Buzzer, sound and motion
  l21: m('intermediate', 'buzzer', 'sound'),
  l22: m('intermediate', 'buzzer', 'sound'),
  l23: m('intermediate', 'buzzer', 'sound', 'digital-input'),
  l24: m('intermediate', 'potentiometer', 'analog-input'),
  l25: m('intermediate', 'led', 'pwm', 'leds'),
  l26: m('intermediate', 'potentiometer', 'analog-input', 'pwm'),
  l27: m('intermediate', 'buzzer', 'analog-input', 'sound'),
  l28: m('intermediate', 'rgb', 'pwm', 'leds'),
  l29: m('intermediate', 'servo', 'motors'),
  l30: m('intermediate', 'servo', 'motors', 'analog-input'),
  // Level 4: Sensors on the Arduino Nano
  l31: m('intermediate', 'nano-mega', 'leds', 'digital-output'),
  l32: m('intermediate', 'sensor', 'sensors', 'analog-input'),
  l33: m('intermediate', 'sensor', 'sensors', 'sound'),
  l34: m('intermediate', 'sensor', 'sensors', 'analog-input'),
  l35: m('intermediate', 'sensor', 'sensors', 'leds'),
  l36: m('intermediate', 'sensor', 'sensors', 'pwm'),
  l37: m('intermediate', 'ultrasonic', 'sensors'),
  l38: m('intermediate', 'ultrasonic', 'sensors', 'sound'),
  l39: m('intermediate', 'sensor', 'sensors', 'digital-input'),
  l40: m('intermediate', 'sensor', 'sensors'),
  // Level 5: Final projects
  l41: m('advanced', 'button', 'planning'),
  l42: m('advanced', 'button', 'digital-input', 'sound', 'leds'),
  l43: m('advanced', 'uno', 'planning'),
  l44: m('advanced', 'nano-mega', 'digital-output'),
  l45: m('advanced', 'nano-mega', 'leds', 'planning'),
  l46: m('advanced', 'esp32', 'digital-output'),
  l47: m('advanced', 'esp32', 'digital-input'),
  l48: m('advanced', 'led', 'debugging'),
  l49: m('advanced', 'uno', 'planning', 'sensors'),
  l50: m('advanced', 'uno', 'sensors', 'planning', 'debugging'),
};
