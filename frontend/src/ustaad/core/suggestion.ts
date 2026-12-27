// Code suggestions in tutor replies (task 11.12).
// The tutor may include one fenced block marked "suggestion". It is shown as a preview card with explicit
// Apply / Dismiss actions and is never applied automatically. Wiring is never suggested as an action:
// the tutor describes wires in words only.

export const MAX_SUGGESTION_CHARS = 4000;

const BLOCK = /```suggestion[^\n]*\n([\s\S]*?)\n?```/;

export interface ParsedReply {
  /** The reply text without the suggestion block. */
  text: string;
  /** The suggested code, or null when the reply has none (or it is empty or too long). */
  code: string | null;
}

export function extractSuggestion(reply: string): ParsedReply {
  const m = BLOCK.exec(reply);
  if (!m) return { text: reply, code: null };
  const code = m[1].replace(/\s+$/, '');
  const text = (reply.slice(0, m.index) + reply.slice(m.index + m[0].length)).replace(/\n{3,}/g, '\n\n').trim();
  if (code.trim().length === 0 || code.length > MAX_SUGGESTION_CHARS) return { text: reply, code: null };
  return { text, code };
}

const norm = (s: string) => s.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();

/** True when applying would replace code the learner has changed from the topic's starter. */
export function needsApplyConfirm(current: string, starter: string): boolean {
  return norm(current) !== norm(starter);
}
