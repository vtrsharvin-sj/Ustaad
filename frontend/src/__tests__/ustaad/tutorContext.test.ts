// Task 11.12: the tutor context payload, and the code-suggestion parser.
// Validates: Requirements 14.4
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { buildTutorContext, CONTEXT_LIMITS, COURSE_NAME, type TutorContextInput } from '../../ustaad/core/tutorContext';
import { extractSuggestion, MAX_SUGGESTION_CHARS, needsApplyConfirm } from '../../ustaad/core/suggestion';
import { explainCodePrompt } from '../../ustaad/core/tutorActions';

const base: TutorContextInput = {
  lesson: { num: 4, title: 'setup() and loop()', module: { num: 1, title: 'First Circuit' } },
  step: { type: 'code', heading: 'Write the sketch', content: 'Make the LED blink.' },
  board: 'arduino-uno',
  components: [{ id: 'led1', metadataId: 'wokwi-led' }],
  wires: [{ start: { componentId: 'uno', pinName: '13' }, end: { componentId: 'led1', pinName: 'A' } }],
  sketch: 'void setup() {}',
  compileErrors: [],
  running: false,
  previousAnswers: [],
  lang: 'ta-IN',
};

describe('buildTutorContext', () => {
  it('names the course, module, topic and step', () => {
    const c = buildTutorContext(base);
    expect(c.course).toBe(COURSE_NAME);
    expect(c.module).toBe('Module 1: First Circuit');
    expect(c.lesson_title).toBe('Topic 4: setup() and loop()');
    expect(c.step_heading).toBe('Write the sketch');
    expect(c.step_type).toBe('code');
    expect(c.step_objective).toBe('Make the LED blink.');
    expect(c.board).toBe('arduino-uno');
    expect(c.components).toEqual(['led1(wokwi-led)']);
    expect(c.wires).toEqual(['uno:13→led1:A']);
    expect(c.running).toBe(false);
    expect(c.request_kind).toBe('question');
    expect(c.compile_error).toBeUndefined();
    expect(c.selected_code).toBeUndefined();
  });

  it('truncates components, wires and the sketch', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, metadataId: 'x' }));
    const wires = Array.from({ length: 80 }, (_, i) => ({ start: { componentId: `a${i}`, pinName: 'p' }, end: { componentId: `b${i}`, pinName: 'q' } }));
    const c = buildTutorContext({ ...base, components: many, wires, sketch: 'x'.repeat(9000) });
    expect(c.components).toHaveLength(CONTEXT_LIMITS.components);
    expect(c.wires).toHaveLength(CONTEXT_LIMITS.wires);
    expect(c.sketch).toHaveLength(CONTEXT_LIMITS.sketch);
    expect(c.components[0]).toBe('c0(x)'); // the first ones are kept
  });

  it('keeps the last 3 compile errors and the last 5 answers, each clipped', () => {
    const errors = ['e1', 'e2', 'e3', 'e4', 'e5'].map((e) => e + 'z'.repeat(1000));
    const answers = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((a) => a + 'q'.repeat(500));
    const c = buildTutorContext({ ...base, compileErrors: errors, previousAnswers: answers });
    const lines = c.compile_error!.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines.map((l) => l.slice(0, 2))).toEqual(['e3', 'e4', 'e5']);
    expect(lines.every((l) => l.length <= CONTEXT_LIMITS.compileErrorChars)).toBe(true);
    expect(c.previous_answers).toHaveLength(5);
    expect(c.previous_answers.map((a) => a.slice(0, 2))).toEqual(['a3', 'a4', 'a5', 'a6', 'a7']);
    expect(c.previous_answers.every((a) => a.length <= CONTEXT_LIMITS.answerChars)).toBe(true);
  });

  it('reports validator mistakes by kind and component or pin names only', () => {
    const c = buildTutorContext({
      ...base,
      validation: {
        complete: false,
        connections: [],
        mistakes: [
          { kind: 'reversed', componentId: 'led1' },
          { kind: 'wrongPin', componentId: 'led1', expected: '13', actual: '12' },
        ],
      },
    });
    expect(c.mistakes).toEqual(['reversed led1', 'wrongPin led1 (expected 13, found 12)']);
  });

  it('carries the running flag, the selected code and the request kind', () => {
    const c = buildTutorContext({ ...base, running: true, selection: '  digitalWrite(13, HIGH);  ', requestKind: 'explainSelection' });
    expect(c.running).toBe(true);
    expect(c.selected_code).toBe('digitalWrite(13, HIGH);');
    expect(c.request_kind).toBe('explainSelection');
    expect(buildTutorContext({ ...base, selection: 's'.repeat(5000) }).selected_code).toHaveLength(CONTEXT_LIMITS.selection);
  });

  it('sends no personal data: only the documented fields', () => {
    const keys = Object.keys(buildTutorContext({ ...base, compileErrors: ['x'], selection: 'y' })).sort();
    expect(keys).toEqual([
      'board', 'compile_error', 'components', 'course', 'current_step', 'lang', 'lesson_title', 'mistakes', 'module',
      'previous_answers', 'request_kind', 'running', 'selected_code', 'sketch', 'step_heading', 'step_objective', 'step_type', 'wires',
    ]);
  });

  it('works with no topic open', () => {
    const c = buildTutorContext({ ...base, lesson: null, step: null });
    expect(c.lesson_title).toBe('');
    expect(c.step_type).toBe('');
  });

  it('property: every list and text stays within its limit', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 40 }), { maxLength: 60 }),
        fc.array(fc.string({ maxLength: 800 }), { maxLength: 12 }),
        fc.array(fc.string({ maxLength: 900 }), { maxLength: 12 }),
        fc.string({ maxLength: 5000 }),
        (ids, errors, answers, sketch) => {
          const comps = ids.map((id) => ({ id, metadataId: 'm' }));
          const c = buildTutorContext({ ...base, components: comps, sketch, compileErrors: errors, previousAnswers: answers });
          expect(c.components.length).toBeLessThanOrEqual(CONTEXT_LIMITS.components);
          expect(c.sketch.length).toBeLessThanOrEqual(CONTEXT_LIMITS.sketch);
          expect((c.compile_error ?? '').length).toBeLessThanOrEqual(CONTEXT_LIMITS.compileErrors * CONTEXT_LIMITS.compileErrorChars + 2);
          expect(c.previous_answers.length).toBeLessThanOrEqual(CONTEXT_LIMITS.answers);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('extractSuggestion', () => {
  it('splits the reply text from the suggested code', () => {
    const r = extractSuggestion('Add a delay so you can see it blink.\n\n```suggestion\nvoid loop() {\n  delay(500);\n}\n```\n\nThen press Run.');
    expect(r.code).toBe('void loop() {\n  delay(500);\n}');
    expect(r.text).toContain('Add a delay');
    expect(r.text).toContain('Then press Run.');
    expect(r.text).not.toContain('```');
  });

  it('returns the reply unchanged when there is no suggestion block, or it is empty or too long', () => {
    expect(extractSuggestion('Just words.')).toEqual({ text: 'Just words.', code: null });
    expect(extractSuggestion('x\n```cpp\nint a;\n```').code).toBeNull(); // an ordinary code block is not a suggestion
    expect(extractSuggestion('x\n```suggestion\n\n```').code).toBeNull();
    expect(extractSuggestion('```suggestion\n' + 'a'.repeat(MAX_SUGGESTION_CHARS + 1) + '\n```').code).toBeNull();
  });

  it('property: a well-formed block always round-trips its code', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 200 }).filter((s) => !s.includes('`') && s.trim().length > 0),
        fc.string({ maxLength: 80 }).filter((s) => !s.includes('`')),
        (code, intro) => {
          const r = extractSuggestion(`${intro}\n\`\`\`suggestion\n${code}\n\`\`\``);
          expect(r.code).toBe(code.replace(/\s+$/, ''));
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('needsApplyConfirm', () => {
  it('ignores line-ending and trailing-space differences only', () => {
    expect(needsApplyConfirm('a\r\nb  \n', 'a\nb')).toBe(false);
    expect(needsApplyConfirm('a\nb2', 'a\nb')).toBe(true);
  });
});

describe('explainCodePrompt', () => {
  const pc = { num: 4, title: 'T', heading: 'H', content: 'c' };
  it('asks about the selection when there is one, else the sketch and its key lines', () => {
    expect(explainCodePrompt(pc, { selection: true })).toContain('selected_code');
    const whole = explainCodePrompt(pc, { keyLines: [3, 7] });
    expect(whole).toContain('3, 7');
    expect(whole).toContain('do not rewrite my code');
  });
});
