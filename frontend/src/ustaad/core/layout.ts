// Workspace layout selection (design: Workspace layout). Pure: no React, DOM or I/O.
import type { LessonV2, StepType } from './types';

export type WorkspaceMode = 'beginner' | 'advanced';
export type ViewportClass = 'mobile' | 'tablet' | 'desktop';

export interface WorkspaceLayout {
  /** hidden: canvas gets the full width. split: editor 40 / canvas 60. narrow: editor shown in a reduced
   *  form (tablet column, or its own tab on mobile). */
  editor: 'hidden' | 'narrow' | 'split';
  console: 'collapsed' | 'open';
  /** docked: side panel. tab: a tab in the mobile tab bar (Canvas, Code, Tutor, Console). */
  tutor: 'docked' | 'tab';
  /** Which area gets focus / emphasis. 'run' means the Run button (next-action highlight). */
  focus: 'canvas' | 'editor' | 'tutor' | 'run';
}

/**
 * Layout for a step. Advanced mode returns null: the caller keeps Velxio's own layout with saved widths.
 * Beginner rules:
 *  - explain, wire: editor hidden, canvas full, focus canvas.
 *  - code: editor split 40/60, focus editor.
 *  - run: editor split, focus the Run button; the serial console is open (the output is the objective)
 *    except on mobile where it is its own tab.
 *  - quiz: editor hidden, tutor expanded, focus tutor.
 *  - tablet: the editor is `narrow`; mobile: panels are tabs, the tutor is `tab` and the editor is `narrow`.
 */
export function layoutFor(
  stepType: StepType,
  mode: WorkspaceMode,
  viewport: ViewportClass,
): WorkspaceLayout | null {
  if (mode === 'advanced') return null;
  const tutor: WorkspaceLayout['tutor'] = viewport === 'mobile' ? 'tab' : 'docked';
  const wide = viewport === 'desktop' ? 'split' : 'narrow';
  switch (stepType) {
    case 'explain':
    case 'wire':
      return { editor: 'hidden', console: 'collapsed', tutor, focus: 'canvas' };
    case 'code':
      return { editor: wide, console: 'collapsed', tutor, focus: 'editor' };
    case 'run':
      return {
        editor: wide,
        console: viewport === 'mobile' ? 'collapsed' : 'open',
        tutor,
        focus: 'run',
      };
    case 'quiz':
      return { editor: 'hidden', console: 'collapsed', tutor, focus: 'tutor' };
  }
}

// ---------------------------------------------------------------------------------------------
// Topic classification

export type TopicKind = 'theory' | 'practical' | 'programming' | 'assessment';

type ClassifiableTopic = Pick<LessonV2, 'steps' | 'code' | 'isChallenge'>;

/**
 * True when the sketch has no statements: after removing comments and empty `setup()`/`loop()`
 * definitions nothing is left.
 */
export function isTrivialCode(code: string): boolean {
  const noComments = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const rest = noComments.replace(/void\s+(setup|loop)\s*\(\s*(void)?\s*\)\s*\{\s*\}/g, '');
  return rest.trim().length === 0;
}

/**
 * Deterministic rules, applied in order:
 *  1. assessment: the topic is a challenge (module assessment), or at least half of its steps are quizzes.
 *  2. programming: it has a `code` step (the learner edits code) and the sketch is not trivial.
 *  3. practical: it has a `wire` step (the learner builds a circuit). This includes wire + run topics
 *     where the sketch is supplied and only run, and topics whose sketch is empty.
 *  4. theory: everything else (explain, quiz, and run-only steps without wiring or code editing).
 * Note: unlike the sketch-triviality-only wording in the task, a wire+run topic with a prepared sketch is
 * practical, because the learner's work is the circuit, not the code.
 */
export function classifyTopic(topic: ClassifiableTopic): TopicKind {
  const { steps } = topic;
  const quizzes = steps.filter((s) => s.type === 'quiz').length;
  if (topic.isChallenge || (steps.length > 0 && quizzes * 2 >= steps.length)) return 'assessment';
  if (steps.some((s) => s.type === 'code') && !isTrivialCode(topic.code)) return 'programming';
  if (steps.some((s) => s.type === 'wire')) return 'practical';
  return 'theory';
}

export interface InitialFocus {
  primary: 'tutor' | 'canvas' | 'editor';
  /** Area shown next to the primary one, if any. */
  secondary?: 'canvas';
  /** What the tutor panel leads with. */
  tutorView: 'explanation' | 'default' | 'assessment';
}

/**
 * Where a topic opens: theory -> explanation and illustration in the tutor; practical -> circuit canvas;
 * programming -> editor with the canvas beside it; assessment -> the tutor's assessment.
 */
export function initialFocusFor(kind: TopicKind): InitialFocus {
  switch (kind) {
    case 'theory':
      return { primary: 'tutor', tutorView: 'explanation' };
    case 'practical':
      return { primary: 'canvas', tutorView: 'default' };
    case 'programming':
      return { primary: 'editor', secondary: 'canvas', tutorView: 'default' };
    case 'assessment':
      return { primary: 'tutor', tutorView: 'assessment' };
  }
}

// ---------------------------------------------------------------------------------------------
// Topic-kind aware workspace defaults (task 7.9)

/**
 * Beginner layout for a step inside a topic of a given kind. Programming topics use `layoutFor` as is.
 * Theory, practical and assessment topics keep the editor hidden except on a code step, so the circuit
 * (practical) or the tutor (theory, assessment) gets the room.
 */
export function layoutForTopic(
  kind: TopicKind,
  stepType: StepType,
  mode: WorkspaceMode,
  viewport: ViewportClass,
): WorkspaceLayout | null {
  const base = layoutFor(stepType, mode, viewport);
  if (!base || kind === 'programming' || stepType === 'code') return base;
  return { ...base, editor: 'hidden', console: 'collapsed' };
}

export const TUTOR_WIDTH_WIDE = 520;
export const TUTOR_WIDTH_STANDARD = 380;

/**
 * Default tutor width in px. Theory and assessment topics lead with the tutor (explanation,
 * illustration, assessment), so it is wider; the learner's own saved width always wins.
 */
export function tutorWidthFor(kind: TopicKind, viewport: ViewportClass): number {
  if (viewport === 'mobile') return TUTOR_WIDTH_STANDARD;
  const wide = kind === 'theory' || kind === 'assessment';
  // Tablet (768-1023px): the main area keeps at least 360px, so the tutor starts narrower there.
  if (viewport === 'tablet') return wide ? 400 : 320;
  return wide ? TUTOR_WIDTH_WIDE : TUTOR_WIDTH_STANDARD;
}

export type MobileTab = 'canvas' | 'code' | 'tutor' | 'console';
export const MOBILE_TABS: readonly MobileTab[] = ['canvas', 'code', 'tutor', 'console'];

/** Tab a topic opens on below 768px. */
export function defaultMobileTab(kind: TopicKind): MobileTab {
  switch (kind) {
    case 'theory':
    case 'assessment':
      return 'tutor';
    case 'practical':
      return 'canvas';
    case 'programming':
      return 'code';
  }
}
