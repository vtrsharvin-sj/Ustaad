// Hand-written Hindi and Tamil step text that ships with the app (task 11.16).
// Covers Module 1 (topics l1-l10). It works without the translation service, so these topics stay
// readable when the provider is out of credits or the learner is offline.
// Entry shape: { [lessonId]: { v: contentVersion the text was written for, steps: [{ heading, content }] } }
import hi from './i18n/steps.hi.json';
import ta from './i18n/steps.ta.json';

export interface BundledStep {
  heading: string;
  content: string;
}
export interface BundledLesson {
  v: number;
  steps: BundledStep[];
}
export type BundledTable = Record<string, BundledLesson | undefined>;

export const BUNDLED_STEPS: Record<'hi-IN' | 'ta-IN', BundledTable> = {
  'hi-IN': hi as BundledTable,
  'ta-IN': ta as BundledTable,
};

/**
 * The bundled translation of one step, or null when there is none for this language, topic and
 * step, the text was written for another contentVersion, or a field is empty.
 */
export function bundledStep(lessonId: string, step: number, contentVersion: number, lang: string): BundledStep | null {
  const table = (BUNDLED_STEPS as Record<string, BundledTable | undefined>)[lang];
  const entry = table?.[lessonId];
  if (!entry || entry.v !== contentVersion) return null;
  const s = entry.steps[step];
  if (!s || !s.heading?.trim() || !s.content?.trim()) return null;
  return s;
}
