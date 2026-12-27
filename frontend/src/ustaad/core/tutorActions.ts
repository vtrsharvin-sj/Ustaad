// Which tutor actions make sense right now. Pure: the panel passes in what it knows and renders the result.
//
//  - quick actions are optional help chips (several can show);
//  - the primary action is the single button the learner is expected to press next.
// Nothing here awards progress. XP comes only from the lesson reducer; the AI never completes a step.
import type { TopicKind } from './layout';
import type { StepType } from './types';
import type { RequestKind } from './tutorContext';

export type QuickActionId = 'explainSimply' | 'showWhere' | 'checkCircuit' | 'explainCode' | 'hint' | 'why' | 'challenge';

export interface QuickActionInput {
  /** Type of the current step; null when no topic is open. */
  stepType: StepType | null;
  topicKind?: TopicKind;
  /** The step's own objective is already met. */
  stepDone: boolean;
  /** The sketch has compile errors. */
  hasCompileError: boolean;
  /** The circuit validator currently reports at least one mistake. */
  hasMistakes: boolean;
  /** The step has authored hints (its own Hint card), so an AI hint chip would only duplicate it. */
  hasAuthoredHints: boolean;
  /** 'build' when the learner draws the wires, 'inspect' for a pre-wired circuit. */
  wireMode?: 'build' | 'inspect' | null;
  /** The topic is finished. */
  finished?: boolean;
}

/** Quick help chips relevant to this moment, in display order. */
export function quickActionsFor(i: QuickActionInput): QuickActionId[] {
  if (i.finished) return ['challenge'];
  const out: QuickActionId[] = [];
  switch (i.stepType) {
    case 'explain':
      out.push('explainSimply');
      break;
    case 'wire':
      out.push('explainSimply', 'showWhere');
      if (i.wireMode === 'build') out.push('checkCircuit');
      if (i.hasMistakes) out.push('why');
      break;
    case 'code':
      out.push('explainSimply', 'explainCode');
      if (!i.hasAuthoredHints) out.push('hint');
      if (i.hasCompileError) out.push('why');
      break;
    case 'run':
      out.push('explainCode', 'why', 'explainSimply');
      break;
    case 'quiz':
      out.push('explainSimply', 'hint');
      break;
    default:
      return [];
  }
  // Practice is offered once the step's own work is done, never as a way around it.
  if (i.stepDone && i.stepType !== 'quiz') out.push('challenge');
  // Assessments test the learner: only explanations of what went wrong, never extra help with the answer.
  if (i.topicKind === 'assessment') return out.filter((a) => a === 'explainSimply' || a === 'why' || a === 'explainCode');
  return out;
}

// ── Activity status ───────────────────────────────────────────────────────────

export type ActivityStatusKey = 'reading' | 'building' | 'writing' | 'readyToRun' | 'running' | 'answering' | 'assessing' | 'thinking' | 'done' | 'idle';

export interface ActivityInput {
  stepType: StepType | null;
  topicKind?: TopicKind;
  wireMode?: 'build' | 'inspect' | null;
  /** An AI request is pending. */
  busy: boolean;
  finished: boolean;
  running: boolean;
  satisfied: number;
  total: number;
}

/** What the learner is doing right now, for the status line ("Building circuit 2/3"). */
export function activityStatus(i: ActivityInput): { key: ActivityStatusKey; done?: number; total?: number } {
  if (i.finished) return { key: 'done' };
  if (i.busy) return { key: 'thinking' };
  switch (i.stepType) {
    case 'explain': return { key: 'reading' };
    case 'wire': return i.wireMode === 'build' ? { key: 'building', done: i.satisfied, total: i.total } : { key: 'reading' };
    case 'code': return { key: 'writing' };
    case 'run': return { key: i.running ? 'running' : 'readyToRun' };
    case 'quiz': return { key: i.topicKind === 'assessment' ? 'assessing' : 'answering' };
    default: return { key: 'idle' };
  }
}

// ── Prompts ───────────────────────────────────────────────────────────────────
// The prompts ask the model to teach: explain the idea, point at where to look, never hand over the solution
// and never change the learner's code or circuit. Replies are text only; the learner decides what to do.

const TEACH = 'Teach the idea. Do not give the complete solution, and do not rewrite my code or wiring.';

export interface PromptContext {
  num: number;
  title: string;
  heading: string;
  content: string;
}

export function quickActionPrompt(id: Exclude<QuickActionId, 'checkCircuit'>, c: PromptContext): string {
  const where = `Topic ${c.num} "${c.title}", step "${c.heading}"`;
  switch (id) {
    case 'explainSimply':
      return `I am a beginner on ${where}. Explain this step again in simple words with a real-life example from India. Step text: ${c.content}`;
    case 'showWhere':
      return `${where}. Tell me which parts and pins on the circuit canvas I should look at for this step, where they are, and what each does. ${TEACH}`;
    case 'explainCode':
      return `${where}. Explain the sketch in my editor line by line in simple words. ${TEACH}`;
    case 'hint':
      return `${where}. Give me one conceptual hint that helps me think. Do not give the final answer. ${TEACH}`;
    case 'why':
      return `${where}. Something is not working as I expect. Look at my circuit, my code, the compile errors and the circuit mistakes in the context, and explain why it may be happening and which idea to check. ${TEACH}`;
    case 'challenge':
      return `${where}. Give me one short optional practice task that is a small variation of what I just learned. Describe the goal only. ${TEACH}`;
  }
}

/** Code questions: the selected text when there is one, else the whole sketch with its key lines. */
export function explainCodePrompt(c: PromptContext, o: { selection?: boolean; keyLines?: readonly number[] }): string {
  const where = `Topic ${c.num} "${c.title}", step "${c.heading}"`;
  if (o.selection) {
    return `${where}. Explain the code I selected in the editor (it is in the context as selected_code): what each line does and why it is there. ${TEACH}`;
  }
  const keys = o.keyLines?.length ? `The lines that do the visible work are: ${o.keyLines.slice(0, 8).join(', ')}. ` : '';
  return `${where}. Explain the sketch in my editor line by line in simple words. ${keys}${TEACH}`;
}

/** What the learner is asking for, for the context payload. */
export const QUICK_KIND: Record<Exclude<QuickActionId, 'checkCircuit'>, RequestKind> = {
  explainSimply: 'explainSimply',
  showWhere: 'showWhere',
  explainCode: 'explainCode',
  hint: 'hint',
  why: 'why',
  challenge: 'challenge',
};

export type PrimaryActionId = 'gotIt' | 'checkCircuit' | 'checkAnswer' | 'run' | 'next';

export interface PrimaryActionInput {
  stepType: StepType | null;
  stepDone: boolean;
  /** The step is completed by the learner's explicit "Got it" (explain steps and pre-wired circuits). */
  needsAck: boolean;
  wireMode?: 'build' | 'inspect' | null;
  /** Quiz already answered correctly (or the learner may move on). */
  quizSettled?: boolean;
  /** The simulation is running right now. */
  running?: boolean;
}

/** The one action to emphasise. Next/Preview stays reachable as a secondary action whenever it is not primary. */
export function primaryActionFor(i: PrimaryActionInput): PrimaryActionId {
  if (i.stepType === null) return 'next';
  if (i.needsAck && !i.stepDone) return 'gotIt';
  if (i.stepType === 'wire' && i.wireMode === 'build' && !i.stepDone) return 'checkCircuit';
  if (i.stepType === 'quiz' && !i.quizSettled) return 'checkAnswer';
  if (i.stepType === 'run' && !i.stepDone && !i.running) return 'run';
  return 'next';
}
