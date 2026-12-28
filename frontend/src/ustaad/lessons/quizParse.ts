// Turns the v1 quiz step text into a Quiz. Pure; no lesson data is edited.
// A step whose text lists lettered options ("A) ...") becomes a multiple-choice
// question whose answer is derived from the step's existing keywords. Anything
// else stays an open question with those keywords.
import type { Quiz, StepV2 } from '../core/types';

const OPTION_RE = /^\s*([A-Za-z])\)\s*(.+?)\s*$/;

/** Lowercase, trim and collapse white space, so that " 440 Hz " matches "440 hz". */
export function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface ParsedLettered {
  prompt: string;
  options: { id: string; text: string }[];
}

/** Extracts the prompt and the lettered options, or undefined when there are fewer than two. */
export function parseLetteredOptions(content: string): ParsedLettered | undefined {
  const lines = content.split(/\r?\n/);
  const options: { id: string; text: string }[] = [];
  const promptLines: string[] = [];
  let seenOption = false;
  for (const line of lines) {
    const m = OPTION_RE.exec(line);
    if (m) {
      seenOption = true;
      options.push({ id: m[1].toLowerCase(), text: m[2] });
    } else if (!seenOption) {
      promptLines.push(line);
    }
  }
  if (options.length < 2) return undefined;
  const ids = new Set(options.map((o) => o.id));
  if (ids.size !== options.length) return undefined;
  const prompt = promptLines.join('\n').replace(/^\s*Question:\s*/i, '').trim();
  return { prompt, options };
}

/** The option the keywords point at: a single-letter keyword naming an option, else a unique text match. */
export function deriveAnswer(options: { id: string; text: string }[], keywords: string[] = []): string | undefined {
  const kws = keywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
  const byLetter = kws.filter((k) => k.length === 1 && options.some((o) => o.id === k));
  if (byLetter.length === 1) return byLetter[0];
  if (byLetter.length > 1) return undefined;
  const hits = options.filter((o) => {
    const text = o.text.toLowerCase();
    return kws.some((k) => k.length > 1 && text.includes(k));
  });
  return hits.length === 1 ? hits[0].id : undefined;
}

export function parseOpenPrompt(content: string): string {
  const body = content.split(/\r?\n/).filter(line => !/^\s*type your (answer|output)\b/i.test(line)).join('\n').split(/\r?\n\s*\r?\n/)[0] ?? content;
  return body.replace(/^\s*Question:\s*/i, '').trim();
}

/** Parses one v1 quiz step. Never throws; unparsable text gives an open question. */
export function parseQuizStep(step: Pick<StepV2, 'heading' | 'content' | 'keywords'>): Quiz {
  const keywords = step.keywords ?? [];
  const lettered = parseLetteredOptions(step.content);
  if (lettered) {
    const answer = deriveAnswer(lettered.options, keywords);
    if (answer) {
      return {
        kind: 'mcq',
        prompt: lettered.prompt,
        options: lettered.options,
        answer,
        explanation: `The correct choice is ${answer.toUpperCase()}.`,
        concept: step.heading,
      };
    }
  }
  return {
    kind: 'open',
    prompt: parseOpenPrompt(step.content),
    keywords,
    explanation: 'A good answer mentions: ' + keywords.join(', ') + '.',
    concept: step.heading,
  };
}
