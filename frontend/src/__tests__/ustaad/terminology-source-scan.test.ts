import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan (task 21.4). Learner-facing string literals, template text, JSX text and
 * aria-labels in src/ustaad and src/components/ustaad must say Module / Topic / Module
 * Assessment / XP, never Level / Lesson / Challenge / Points.
 *
 * What is scanned: string literals, static parts of template literals and JSX text.
 * What is ignored: comments, identifiers, import/export paths, and literals that look like
 * internal identifiers (a single lower-case token such as 'lesson', 'lessonId', 'ustaad:lesson-loaded',
 * 'lesson.englishMarker'). A literal is treated as prose when it has a space or starts with a capital.
 * Lesson data files (src/ustaad/lessons/level*.ts, schema, circuits...) and i18n JSON are not scanned
 * here: lesson data is unchanged by design and localize.ts maps its titles; JSON is covered by
 * i18n-terminology.test.ts.
 */
const ROOT = join(__dirname, '..', '..');
const FOLDERS = [join(ROOT, 'ustaad'), join(ROOT, 'components', 'ustaad')];

const BAD = /\b(levels?|lessons?|challenges?|points)\b/i;

/** Files exempt from the scan, with the reason. */
const SKIP_FILES: Array<[RegExp, string]> = [
  [/ustaad[\\/]lessons[\\/](level\d|extra|schema|circuits|index|meta|modules|quizParse|localize)\b/, 'lesson data / mapping layer (internal ids and legacy titles that localize.ts maps)'],
  [/components[\\/]ustaad[\\/]lessonsExtra/, 'lesson data'],
  [/\.test\.tsx?$/, 'tests'],
];

/** Exact literals (per file suffix) that are internal and allowed. */
const ALLOW: Array<[string, RegExp]> = [
  // The legacy-title regexes inside the presentation layer are the mapping itself.
  ['ustaad/lessons/localize.ts', /.*/],
  // Developer-only (Teacher mode) strings are never shown to learners.
  ['ustaad/components/AppShell/TeacherBadge.tsx', /.*/],
];

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

interface Lit {
  jsx?: boolean;
  text: string;
  line: number;
}

/** Minimal TS/TSX scanner: returns learner-visible text candidates. */
export function extractLiterals(src: string): Lit[] {
  const out: Lit[] = [];
  let i = 0;
  let line = 1;
  const n = src.length;
  const jsxStack: number[] = [];
  void jsxStack;
  let prevSig = ''; // last significant non-space char/token context
  let lastWord = '';
  const nl = (s: string) => (s.match(/\n/g) ?? []).length;

  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      line += nl(src.slice(i, end));
      i = end;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = '';
      while (j < n && src[j] !== c && src[j] !== '\n') {
        if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++];
      }
      const isPath = lastWord === 'from' || lastWord === 'import' || lastWord === 'require' || prevSig === '(' && lastWord === 'import';
      if (!isPath) out.push({ text: s, line });
      i = j + 1;
      prevSig = c;
      lastWord = '';
      continue;
    }
    if (c === '`') {
      let j = i + 1;
      let s = '';
      let startLine = line;
      let depth = 0;
      while (j < n) {
        if (depth === 0 && src[j] === '`') break;
        if (src[j] === '\n') line++;
        if (depth === 0 && src[j] === '\\') { s += src[j + 1]; j += 2; continue; }
        if (depth === 0 && src[j] === '$' && src[j + 1] === '{') { depth = 1; s += ' '; j += 2; continue; }
        if (depth > 0) {
          if (src[j] === '{') depth++;
          else if (src[j] === '}') depth--;
          j++;
          continue;
        }
        s += src[j++];
      }
      out.push({ text: s, line: startLine });
      i = j + 1;
      prevSig = '`';
      lastWord = '';
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < n && /[\w$]/.test(src[j])) j++;
      lastWord = src.slice(i, j);
      i = j;
      prevSig = 'w';
      continue;
    }
    // JSX text: `>` followed by text up to `<` or `{`, when not part of `=>`, `>=`, generics.
    if ((c === '>' && src[i - 1] !== '=') || c === '}') {
      let j = i + 1;
      while (j < n && !'<{>};()=/`"\''.includes(src[j])) j++;
      if (src[j] === '<' || src[j] === '{') {
        const seg = src.slice(i + 1, j);
        if (/[A-Za-z]{3,}/.test(seg)) out.push({ jsx: true, text: seg.replace(/\s+/g, ' ').trim(), line: line + nl(seg.split(/\S/)[0] ?? '') });
        line += nl(seg);
        i = j;
        continue;
      }
    }
    if (!/\s/.test(c)) { prevSig = c; lastWord = ''; }
    i++;
  }
  return out;
}

function isProse(t: string): boolean {
  return /\s/.test(t.trim()) || /^[A-Z]/.test(t.trim());
}

export function offendersIn(file: string, src: string): string[] {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (SKIP_FILES.some(([re]) => re.test(file))) return [];
  if (ALLOW.some(([f, re]) => rel.endsWith(f) && re.test(''))) return [];
  return extractLiterals(src)
    // A sensor's light level is a physical quantity. Still scan the rest of the formula.
    .filter((l) => BAD.test(rel.endsWith('ustaad/pages/ConceptExperiment.tsx')
      ? l.text.replace(/\blight level\b/gi, '') : l.text) && (l.jsx || isProse(l.text)))
    .map((l) => `${rel}:${l.line}: ${l.text.slice(0, 100)}`);
}

describe('terminology source scan', () => {
  it('extractor flags prose and ignores identifiers, comments and import paths', () => {
    const src = [
      "import { LESSONS } from '../lessons';",
      '// a Lesson comment',
      '/* Level comment */',
      "const a = 'lessonId'; const b = 'ustaad:lesson-loaded'; const c = 'lesson.englishMarker';",
      "const d = 'Lesson picker'; const e = `You have ${n} points`;",
      'const f = <p>Challenge accepted</p>;',
      'const g = <button aria-label="Next lesson" />;',
    ].join('\n');
    const hits = extractLiterals(src).filter((l) => BAD.test(l.text) && isProse(l.text)).map((l) => l.text);
    expect(hits).toEqual(['Lesson picker', 'You have   points', 'Challenge accepted', 'Next lesson']);
  });

  it('has no Level / Lesson / Challenge / Points wording in learner-facing source strings', () => {
    const files = FOLDERS.flatMap((f) => walk(f));
    const offenders = files.flatMap((f) => offendersIn(f, readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

