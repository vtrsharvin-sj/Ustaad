import { describe, expect, it } from 'vitest';
import {
  classifyTopic,
  initialFocusFor,
  isTrivialCode,
  layoutFor,
  type TopicKind,
  type ViewportClass,
  type WorkspaceLayout,
} from '../../ustaad/core/layout';
import { LESSONS } from '../../ustaad/lessons';
import type { StepType } from '../../ustaad/core/types';

const STEPS: StepType[] = ['explain', 'wire', 'code', 'run', 'quiz'];
const VIEWPORTS: ViewportClass[] = ['mobile', 'tablet', 'desktop'];

function expected(step: StepType, vp: ViewportClass): WorkspaceLayout {
  const tutor = vp === 'mobile' ? 'tab' : 'docked';
  const wide = vp === 'desktop' ? 'split' : 'narrow';
  const table: Record<StepType, WorkspaceLayout> = {
    explain: { editor: 'hidden', console: 'collapsed', tutor, focus: 'canvas' },
    wire: { editor: 'hidden', console: 'collapsed', tutor, focus: 'canvas' },
    code: { editor: wide, console: 'collapsed', tutor, focus: 'editor' },
    run: { editor: wide, console: vp === 'mobile' ? 'collapsed' : 'open', tutor, focus: 'run' },
    quiz: { editor: 'hidden', console: 'collapsed', tutor, focus: 'tutor' },
  };
  return table[step];
}

describe('layoutFor', () => {
  for (const step of STEPS) {
    for (const vp of VIEWPORTS) {
      it(`beginner ${step} on ${vp}`, () => {
        expect(layoutFor(step, 'beginner', vp)).toEqual(expected(step, vp));
      });
      it(`advanced ${step} on ${vp} keeps the Velxio layout`, () => {
        expect(layoutFor(step, 'advanced', vp)).toBeNull();
      });
    }
  }

  it('matches the design table on desktop', () => {
    expect(layoutFor('wire', 'beginner', 'desktop')).toMatchObject({ editor: 'hidden', focus: 'canvas' });
    expect(layoutFor('code', 'beginner', 'desktop')).toMatchObject({ editor: 'split', focus: 'editor' });
    expect(layoutFor('quiz', 'beginner', 'desktop')).toMatchObject({ editor: 'hidden', focus: 'tutor' });
  });
});

describe('isTrivialCode', () => {
  it('treats comments plus empty setup/loop as trivial', () => {
    expect(isTrivialCode('// No code\nvoid setup() {}\nvoid loop() {}')).toBe(true);
    expect(isTrivialCode('/* x */ void setup() { }\nvoid loop(){ }')).toBe(true);
    expect(isTrivialCode('')).toBe(true);
  });
  it('treats any statement as non-trivial', () => {
    expect(isTrivialCode('void setup() { pinMode(13, OUTPUT); }\nvoid loop() {}')).toBe(false);
  });
});

describe('classifyTopic', () => {
  const step = (type: StepType) => ({ type, heading: '', content: '' });
  it('rules on synthetic topics', () => {
    const real = 'void setup() { pinMode(13, OUTPUT); }\nvoid loop() {}';
    expect(classifyTopic({ steps: [step('explain')], code: '', isChallenge: true })).toBe('assessment');
    expect(classifyTopic({ steps: [step('explain'), step('quiz')], code: '', isChallenge: false })).toBe('assessment');
    expect(classifyTopic({ steps: [step('explain'), step('code'), step('run'), step('quiz'), step('explain')], code: real, isChallenge: false })).toBe('programming');
    expect(classifyTopic({ steps: [step('explain'), step('wire'), step('run'), step('explain')], code: 'void setup() {}\nvoid loop() {}', isChallenge: false })).toBe('practical');
    expect(classifyTopic({ steps: [step('explain'), step('explain'), step('explain'), step('quiz')], code: '', isChallenge: false })).toBe('theory');
  });

  it('initialFocusFor per kind', () => {
    expect(initialFocusFor('theory')).toMatchObject({ primary: 'tutor', tutorView: 'explanation' });
    expect(initialFocusFor('practical')).toMatchObject({ primary: 'canvas' });
    expect(initialFocusFor('programming')).toMatchObject({ primary: 'editor', secondary: 'canvas' });
    expect(initialFocusFor('assessment')).toMatchObject({ primary: 'tutor', tutorView: 'assessment' });
  });

  describe('all 50 topics', () => {
    const kinds = new Map<string, TopicKind>(LESSONS.map((l) => [l.id, classifyTopic(l)]));

    it('prints the full classification', () => {
      const lines = LESSONS.map(
        (l) => `${l.id} [${l.steps.map((s) => s.type[0]).join('')}] ${kinds.get(l.id)} - ${l.title}`,
      );
      process.stdout.write('\n' + lines.join('\n') + '\n');
      expect(lines).toHaveLength(50);
    });

    it('spot checks', () => {
      expect(kinds.get('l1')).toBe('practical'); // wire step, no code
      expect(kinds.get('l2')).toBe('practical');
      expect(kinds.get('l4')).toBe('programming');
      expect(kinds.get('l41')).toBe('theory'); // plan only
      for (const id of ['l10', 'l20', 'l30', 'l40', 'l50']) expect(kinds.get(id)).toBe('assessment');
    });

    it('counts per kind', () => {
      const counts: Record<TopicKind, number> = { theory: 0, practical: 0, programming: 0, assessment: 0 };
      for (const k of kinds.values()) counts[k]++;
      expect(counts).toMatchSnapshot();
      expect(counts.theory + counts.practical + counts.programming + counts.assessment).toBe(50);
    });
  });
});
