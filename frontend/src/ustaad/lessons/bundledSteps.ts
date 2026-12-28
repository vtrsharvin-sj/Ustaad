// Hand-written Hindi and Tamil step text that ships with the app (task 11.16).
// Covers Module 1 (topics l1-l10). It works without the translation service, so these topics stay
// readable when the provider is out of credits or the learner is offline.
// Entry shape: { [lessonId]: { v: contentVersion the text was written for, steps: [{ heading, content }] } }
// Every file matching i18n/steps*.hi.json or steps*.ta.json is merged (steps.*.json = Module 1,
// steps.m2.*.json = Module 2, and so on).

export interface BundledStep {
  heading: string;
  content: string;
}
export interface BundledLesson {
  v: number;
  steps: BundledStep[];
}
export type BundledTable = Record<string, BundledLesson | undefined>;

type Mod = { default: BundledTable };

function merge(files: Record<string, unknown>): BundledTable {
  const out: BundledTable = {};
  for (const path of Object.keys(files).sort()) {
    const mod = files[path] as Mod | BundledTable;
    const table = ((mod as Mod).default ?? mod) as BundledTable;
    for (const [id, entry] of Object.entries(table)) {
      if (!(id in out)) out[id] = entry;
    }
  }
  return out;
}

const hiFiles = import.meta.glob('./i18n/steps*.hi.json', { eager: true });
const taFiles = import.meta.glob('./i18n/steps*.ta.json', { eager: true });

export const BUNDLED_STEPS: Record<'hi-IN' | 'ta-IN', BundledTable> = {
  'hi-IN': merge(hiFiles),
  'ta-IN': merge(taFiles),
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
