// Turns the plain text of a lesson step into structured blocks (paragraphs, bullet and numbered lists,
// answer choices, code) so the tutor can show short, scannable sections instead of one dense wall of text.
// Pure and deterministic: the lesson text itself is never changed, only grouped.

export type TextBlock =
  | { kind: 'p'; text: string }
  | { kind: 'question'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'choices'; items: string[] }
  | { kind: 'code'; text: string };

const BULLET = /^\s*[•*-]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const CHOICE = /^\s*[A-D]\)\s+\S/;
const FENCE = /^```/;
// Lines that are almost certainly Arduino/C++ source.
const CODE_LINE = /^\s*(void\s+\w+\s*\(|int\s+\w+|float\s+\w+|long\s+\w+|const\s+\w+|byte\s+\w+|#include|#define|pinMode\s*\(|digitalWrite\s*\(|analogWrite\s*\(|Serial\.\w+|delay\s*\(|if\s*\(|else\b|for\s*\(|while\s*\(|return\b|\}|\/\/)/;

function looksLikeCode(lines: string[]): boolean {
  const trimmed = lines.filter((l) => l.trim() !== '');
  if (trimmed.length === 0) return false;
  const codeLines = trimmed.filter((l) => CODE_LINE.test(l) || /[;{}]\s*$/.test(l)).length;
  if (trimmed.length === 1) return CODE_LINE.test(trimmed[0]) && /[;{})]\s*$/.test(trimmed[0]);
  return codeLines / trimmed.length >= 0.6 && codeLines >= 2;
}

/** Splits one blank-line separated paragraph into blocks (a paragraph can hold an intro line plus a list). */
function paragraphBlocks(lines: string[]): TextBlock[] {
  const out: TextBlock[] = [];
  let text: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let choices: string[] | null = null;
  const flushText = () => {
    if (text.length) out.push({ kind: 'p', text: text.join('\n') });
    text = [];
  };
  const flushList = () => {
    if (list) out.push({ kind: 'list', ordered: list.ordered, items: list.items });
    list = null;
  };
  const flushChoices = () => {
    if (choices) out.push({ kind: 'choices', items: choices });
    choices = null;
  };
  for (const line of lines) {
    const b = BULLET.exec(line);
    const n = NUMBERED.exec(line);
    if (CHOICE.test(line)) {
      flushText();
      flushList();
      (choices ??= []).push(line.trim());
    } else if (b || n) {
      const ordered = !b;
      flushText();
      flushChoices();
      if (list && list.ordered !== ordered) flushList();
      (list ??= { ordered, items: [] }).items.push((b ?? n)![1].trim());
    } else if (line.trim() === '') {
      continue;
    } else {
      flushList();
      flushChoices();
      text.push(line.trimEnd());
    }
  }
  flushText();
  flushList();
  flushChoices();
  return out;
}

export function parseStepText(source: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length === 0) return;
    if (looksLikeCode(para)) {
      blocks.push({ kind: 'code', text: para.join('\n').replace(/\s+$/, '') });
    } else {
      for (const b of paragraphBlocks(para)) {
        if (b.kind === 'p' && /^Question:/i.test(b.text)) blocks.push({ kind: 'question', text: b.text.replace(/^Question:\s*/i, '') });
        else blocks.push(b);
      }
    }
    para = [];
  };
  while (i < lines.length) {
    const line = lines[i];
    if (FENCE.test(line.trim())) {
      flushPara();
      const code: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i].trim())) code.push(lines[i++]);
      i++; // closing fence
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    // A code block keeps its own blank lines: a blank line inside braces does not split it.
    if (line.trim() === '') {
      const insideBraces = para.length > 0 && looksLikeCode(para) && para.join('\n').split('{').length > para.join('\n').split('}').length;
      if (insideBraces) para.push(line);
      else flushPara();
    } else {
      para.push(line);
    }
    i++;
  }
  flushPara();
  return blocks;
}

/** Splits text into plain and inline-code pieces: calls such as `setup()` or `digitalWrite(13, HIGH)`. */
export function splitInlineCode(text: string): { code: boolean; text: string }[] {
  const re = /\b[A-Za-z_]\w*\([^()\n]*\)/g;
  const out: { code: boolean; text: string }[] = [];
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ code: false, text: text.slice(last, m.index) });
    out.push({ code: true, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ code: false, text: text.slice(last) });
  return out;
}
