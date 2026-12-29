import { describe, it, expect } from 'vitest';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';
import hiLessons from '../../ustaad/lessons/i18n/hi.json';
import taLessons from '../../ustaad/lessons/i18n/ta.json';

/**
 * Learner-facing terminology: the course is built from Modules, Topics and Module Assessments.
 * The old words (Level, Lesson, Challenge) must not appear in any learner-facing string.
 * Internal ids, key names and {{interpolation}} variable names (`level`, `lesson`, `l1`...) are unchanged and are not scanned: only the visible text of each value.
 *
 * Allow-list: the top-level `developer` and `teacher` namespaces are developer-only (the dev-only
 * Teacher mode toggle and its badge). They are exempt from the scan because learners never see them
 * in production builds (see AccessPolicy), but they currently use the new terms anyway.
 */
// `wiringMode.` and `hint.offChallenge` name the Challenge wiring difficulty (requirement 13.12), which is not a Module Assessment.
const ALLOWED_PREFIXES = ['developer.', 'teacher.', 'wiringMode.', 'hint.offChallenge'];

function flatten(o: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

const OLD_TERMS: Array<[string, Record<string, unknown>, RegExp]> = [
  ['en', en, /\b(Level|Lessons?|Challenges?)\b/i],
  ['hi', hi, /स्तर|पाठ|लेवल/],
  ['ta', ta, /நிலை|பாடம்|பாடங்கள்|சவால்/],
];

// In these technical phrases நிலை means state, condition or position, not a course level.
const physicalTerms: Record<string, RegExp> = {
  'conceptLab.items.switch.detail': /தேர்ந்த நிலையை/,
  'conceptLab.items.sensor.summary': /வெப்பநிலை|நிஜ உலக நிலையை/g,
  'conceptLab.items.servo.summary': /கட்டளையிட்ட நிலைக்கு/,
  'conceptLab.items.servo.detail': /நிலைக் கட்டுப்பாடும்/,
  'templates.servo-sweep.name': /செர்வோ நிலை/,
};

describe.each(OLD_TERMS)('learner-facing terminology: %s', (_lang, res, re) => {
  it('uses Module / Topic / Module Assessment, not Level / Lesson / Challenge', () => {
    const offenders = Object.entries(flatten(res))
      .filter(([k]) => !ALLOWED_PREFIXES.some((p) => k.startsWith(p)))
      .filter(([key, value]) => {
        const text = value.replace(/\{\{[^}]*\}\}/g, '');
        return re.test(_lang === 'ta' && physicalTerms[key] ? text.replace(physicalTerms[key], '') : text);
      })
      .map(([k, v]) => `${k}: ${v}`);
    expect(offenders).toEqual([]);
  });
});

// Localised topic titles and taglines (task 19.3) follow the same rule.
const LESSON_TEXT: Array<[string, Record<string, unknown>, RegExp]> = [
  ['hi', hiLessons, OLD_TERMS[1][2]],
  ['ta', taLessons, OLD_TERMS[2][2]],
];
describe.each(LESSON_TEXT)('learner-facing terminology in topic titles: %s', (_lang, res, re) => {
  it('does not use the old Level / Lesson / Challenge words', () => {
    const offenders = Object.entries(flatten(res))
      .filter(([k]) => !k.endsWith('.v'))
      .filter(([, v]) => re.test(v))
      .map(([k, v]) => `${k}: ${v}`);
    expect(offenders).toEqual([]);
  });
});
describe('course name', () => {
  it('is defined in every language', () => {
    expect(en.course.name).toBe('Electronics & Arduino');
    expect(hi.course.name).toBe('इलेक्ट्रॉनिक्स और Arduino');
    expect(ta.course.name).toBe('எலக்ட்ரானிக்ஸ் & Arduino');
  });
});
