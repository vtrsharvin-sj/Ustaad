// Task 11.11: pure rules behind the tutor panel (structured step text, quick-action relevance, main action, activity).
// Validates: Requirements 14.1, 14.2, 14.3
import { describe, expect, it } from 'vitest';
import { parseStepText, splitInlineCode } from '../../ustaad/core/stepText';
import { activityStatus, primaryActionFor, quickActionPrompt, quickActionsFor, type QuickActionInput } from '../../ustaad/core/tutorActions';
import { LESSONS } from '../../ustaad/lessons';

describe('parseStepText', () => {
  it('splits an intro line from its bullet list', () => {
    const blocks = parseStepText('It has two legs:\n• ANODE (A): longer leg\n• CATHODE (C): shorter leg\n\nCurrent flows from A to C.');
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'list', 'p']);
    expect(blocks[1]).toEqual({ kind: 'list', ordered: false, items: ['ANODE (A): longer leg', 'CATHODE (C): shorter leg'] });
  });

  it('turns numbered lines into an ordered list and keeps A) B) C) answers as choices', () => {
    const blocks = parseStepText('Draw these wires:\n1. 5V to resistor\n2. Resistor to LED\n\nA) cathode\nB) anode');
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'list', 'choices']);
    expect(blocks[1]).toMatchObject({ ordered: true, items: ['5V to resistor', 'Resistor to LED'] });
    expect(blocks[2]).toEqual({ kind: 'choices', items: ['A) cathode', 'B) anode'] });
  });

  it('shows source code as a code block and never as a paragraph', () => {
    const blocks = parseStepText('Every sketch has two functions:\n\nvoid setup() {\n  // runs once\n}\n\nvoid loop() {\n  // runs forever\n}\n\nsetup() finishes first.');
    const code = blocks.filter((b) => b.kind === 'code');
    expect(code).toHaveLength(2);
    expect(code[0]).toMatchObject({ text: 'void setup() {\n  // runs once\n}' });
    expect(blocks[blocks.length - 1]).toEqual({ kind: 'p', text: 'setup() finishes first.' });
  });

  it('keeps fenced code, and marks a leading "Question:" as the question', () => {
    expect(parseStepText('```\nint x = 1;\n```')).toEqual([{ kind: 'code', text: 'int x = 1;' }]);
    expect(parseStepText('Question: What is an LED?')).toEqual([{ kind: 'question', text: 'What is an LED?' }]);
  });

  it('does not treat maths or wiring lines as code', () => {
    const blocks = parseStepText("Ohm's Law: V = I × R\nResistor voltage = 5V − 2V = 3V");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe('p');
  });

  it('never loses or rewrites the lesson text (every word of every step is still in a block)', () => {
    const squash = (s: string) => s.replace(/[\s•*\-`]+/g, '');
    for (const lesson of LESSONS) {
      for (const step of lesson.steps) {
        const out = parseStepText(step.content)
          .map((b) => (b.kind === 'list' || b.kind === 'choices' ? b.items.join('') : b.text))
          .join('');
        // List numbering and the "Question:" label are re-formatted; everything else is preserved in order.
        const source = step.content.replace(/^\s*\d+[.)]\s+/gm, '').replace(/^Question:\s*/gim, '');
        expect(squash(out)).toBe(squash(source));
      }
    }
  });
});

describe('splitInlineCode', () => {
  it('marks calls such as setup() and digitalWrite(13, HIGH)', () => {
    expect(splitInlineCode('Call digitalWrite(13, HIGH) inside loop().')).toEqual([
      { code: false, text: 'Call ' },
      { code: true, text: 'digitalWrite(13, HIGH)' },
      { code: false, text: ' inside ' },
      { code: true, text: 'loop()' },
      { code: false, text: '.' },
    ]);
  });
  it('leaves ordinary parentheses alone', () => {
    expect(splitInlineCode('An LED (Light Emitting Diode)')).toEqual([{ code: false, text: 'An LED (Light Emitting Diode)' }]);
  });
});

const base: QuickActionInput = { stepType: 'explain', stepDone: false, hasCompileError: false, hasMistakes: false, hasAuthoredHints: false, wireMode: null };

describe('quickActionsFor', () => {
  it('offers "Check my circuit" only on wire steps where the learner draws the wires', () => {
    expect(quickActionsFor({ ...base, stepType: 'wire', wireMode: 'build' })).toContain('checkCircuit');
    expect(quickActionsFor({ ...base, stepType: 'wire', wireMode: 'inspect' })).not.toContain('checkCircuit');
    for (const stepType of ['explain', 'code', 'run', 'quiz'] as const) {
      expect(quickActionsFor({ ...base, stepType })).not.toContain('checkCircuit');
    }
  });

  it('offers "Explain this code" only on code and run steps', () => {
    for (const stepType of ['code', 'run'] as const) expect(quickActionsFor({ ...base, stepType })).toContain('explainCode');
    for (const stepType of ['explain', 'wire', 'quiz'] as const) expect(quickActionsFor({ ...base, stepType, wireMode: 'build' })).not.toContain('explainCode');
  });

  it('offers "Show me where" only on wire steps', () => {
    expect(quickActionsFor({ ...base, stepType: 'wire', wireMode: 'build' })).toContain('showWhere');
    expect(quickActionsFor({ ...base, stepType: 'code' })).not.toContain('showWhere');
  });

  it('offers "Why is this happening?" when something is wrong, and always on run steps', () => {
    expect(quickActionsFor({ ...base, stepType: 'wire', wireMode: 'build' })).not.toContain('why');
    expect(quickActionsFor({ ...base, stepType: 'wire', wireMode: 'build', hasMistakes: true })).toContain('why');
    expect(quickActionsFor({ ...base, stepType: 'code', hasCompileError: true })).toContain('why');
    expect(quickActionsFor({ ...base, stepType: 'run' })).toContain('why');
  });

  it('offers an AI hint only where the step has no authored hints of its own', () => {
    expect(quickActionsFor({ ...base, stepType: 'code' })).toContain('hint');
    expect(quickActionsFor({ ...base, stepType: 'code', hasAuthoredHints: true })).not.toContain('hint');
    expect(quickActionsFor({ ...base, stepType: 'quiz' })).toContain('hint');
  });

  it('offers a practice task only after the step is done, never on a quiz', () => {
    expect(quickActionsFor({ ...base, stepType: 'explain' })).not.toContain('challenge');
    expect(quickActionsFor({ ...base, stepType: 'explain', stepDone: true })).toContain('challenge');
    expect(quickActionsFor({ ...base, stepType: 'quiz', stepDone: true })).not.toContain('challenge');
    expect(quickActionsFor({ ...base, stepType: null, finished: true })).toEqual(['challenge']);
  });

  it('shows nothing when no topic is open, and gives no extra help in an assessment', () => {
    expect(quickActionsFor({ ...base, stepType: null })).toEqual([]);
    const a = quickActionsFor({ ...base, stepType: 'quiz', topicKind: 'assessment', stepDone: true });
    expect(a).not.toContain('hint');
    expect(a).not.toContain('challenge');
  });
});

describe('primaryActionFor', () => {
  const p = { stepDone: false, needsAck: false, wireMode: null as 'build' | 'inspect' | null, quizSettled: false, running: false };
  it('picks the one action each step type is waiting for', () => {
    expect(primaryActionFor({ ...p, stepType: 'explain', needsAck: true })).toBe('gotIt');
    expect(primaryActionFor({ ...p, stepType: 'wire', wireMode: 'inspect', needsAck: true })).toBe('gotIt');
    expect(primaryActionFor({ ...p, stepType: 'wire', wireMode: 'build' })).toBe('checkCircuit');
    expect(primaryActionFor({ ...p, stepType: 'quiz' })).toBe('checkAnswer');
    expect(primaryActionFor({ ...p, stepType: 'run' })).toBe('run');
    expect(primaryActionFor({ ...p, stepType: 'code' })).toBe('next');
  });
  it('moves on to Next once the objective is met', () => {
    expect(primaryActionFor({ ...p, stepType: 'explain', needsAck: true, stepDone: true })).toBe('next');
    expect(primaryActionFor({ ...p, stepType: 'wire', wireMode: 'build', stepDone: true })).toBe('next');
    expect(primaryActionFor({ ...p, stepType: 'quiz', quizSettled: true })).toBe('next');
    expect(primaryActionFor({ ...p, stepType: 'run', running: true })).toBe('next');
  });
});

describe('activityStatus and prompts', () => {
  const a = { stepType: 'wire' as const, wireMode: 'build' as const, busy: false, finished: false, running: false, satisfied: 2, total: 3 };
  it('names what the learner is doing', () => {
    expect(activityStatus(a)).toEqual({ key: 'building', done: 2, total: 3 });
    expect(activityStatus({ ...a, stepType: 'explain' }).key).toBe('reading');
    expect(activityStatus({ ...a, stepType: 'code' }).key).toBe('writing');
    expect(activityStatus({ ...a, stepType: 'run', running: true }).key).toBe('running');
    expect(activityStatus({ ...a, stepType: 'quiz' }).key).toBe('answering');
    expect(activityStatus({ ...a, stepType: 'quiz', topicKind: 'assessment' }).key).toBe('assessing');
    expect(activityStatus({ ...a, busy: true }).key).toBe('thinking');
    expect(activityStatus({ ...a, finished: true }).key).toBe('done');
  });
  it('asks the tutor to teach, not to hand over the solution or change the learner\'s work', () => {
    for (const id of ['explainSimply', 'showWhere', 'explainCode', 'hint', 'why', 'challenge'] as const) {
      const prompt = quickActionPrompt(id, { num: 2, title: 'Wire LED', heading: 'Wire it', content: 'x' });
      if (id !== 'explainSimply') expect(prompt).toMatch(/do not give the complete solution|do not give the final answer/i);
      if (id !== 'explainSimply') expect(prompt).toMatch(/do not rewrite my code or wiring/i);
    }
  });
});
