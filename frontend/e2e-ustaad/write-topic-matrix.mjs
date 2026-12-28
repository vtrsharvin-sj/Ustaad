// Task 17.10: writes docs/ustaad-topic-matrix.md from the two result files:
//   review/final/topic-matrix-unit.json     (USTAAD_MATRIX_OUT=... npx vitest run src/__tests__/ustaad/topic-matrix.test.ts)
//   review/final/topic-matrix-browser.json  (node e2e-ustaad/topic-matrix.mjs)
// Nothing is marked pass without a recorded result: a missing result is written as "not run".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []);
const unit = new Map(read(path.join(here, 'review/final/topic-matrix-unit.json')).map((r) => [r.id, r.checks]));
const browser = new Map(read(path.join(here, 'review/final/topic-matrix-browser.json')).map((r) => [r.id, r]));
const titles = JSON.parse(fs.readFileSync(path.join(here, 'review/final/topic-titles.json'), 'utf8'));

const UNIT = ['module', 'title', 'routing', 'steps', 'board', 'components', 'initialCircuit', 'starterCode', 'layoutKind', 'objectives', 'wiring', 'quiz', 'completionXp', 'languages'];
const BROWSER = ['load', 'compile', 'simulate', 'resume', 'language'];
const mark = (v) => (v === 'pass' ? 'pass' : v === 'fail' ? '**FAIL**' : v === 'n/a' ? 'n/a' : 'not run');
const total = { pass: 0, fail: 0, 'n/a': 0, 'not run': 0 };
const count = (v) => { total[v ?? 'not run'] = (total[v ?? 'not run'] ?? 0) + 1; };

const lines = [];
lines.push('# Ustaad fifty-topic verification matrix', '');
lines.push('Task 17.10. Each cell is the result of an automated check. `n/a` means the check does not apply to that topic (reason in the notes); `not run` means no result was recorded.', '');
lines.push('- Unit checks: `src/__tests__/ustaad/topic-matrix.test.ts` (module mapping, titles in en/hi/ta, routing, step sequence, board, registered components, initial circuit, starter code, layout kind, objectives, wiring validation, quiz availability, completion XP and idempotence, bundled Hindi and Tamil).');
lines.push('- Browser checks: `e2e-ustaad/topic-matrix.mjs` (workspace load with board, parts and code; the real build through `/api/compile/start` and its job result; the simulator running; resume at the saved step after a reload; switching to Hindi and Tamil mid-topic).', '');

lines.push('## Unit checks', '', `| Topic | Title | ${UNIT.join(' | ')} |`, `|---|---|${UNIT.map(() => '---').join('|')}|`);
for (const id of Array.from({ length: 50 }, (_, i) => `l${i + 1}`)) {
  const c = unit.get(id);
  const cells = UNIT.map((k) => { const v = c?.[k]?.result; count(v); return mark(v); });
  lines.push(`| ${id} | ${titles[id] ?? ''} | ${cells.join(' | ')} |`);
}
lines.push('', '## Browser checks', '', `| Topic | ${BROWSER.join(' | ')} | Notes |`, `|---|${BROWSER.map(() => '---').join('|')}|---|`);
for (const id of Array.from({ length: 50 }, (_, i) => `l${i + 1}`)) {
  const b = browser.get(id);
  const cells = BROWSER.map((k) => { const v = b?.[k]; count(v); return mark(v); });
  lines.push(`| ${id} | ${cells.join(' | ')} | ${(b?.notes ?? []).join('; ').replace(/\|/g, '/')} |`);
}
const notes = [];
for (const [id, c] of unit) for (const [k, v] of Object.entries(c)) if (v.result === 'n/a' && v.note) notes.push(`- ${id} ${k}: ${v.note}`);
if (notes.length) lines.push('', '## Not applicable, with reasons', '', ...notes);
lines.push('', '## Totals', '', `pass ${total.pass}, fail ${total.fail}, n/a ${total['n/a']}, not run ${total['not run']} (cells across both tables)`, '');

const out = path.resolve(here, '..', '..', 'docs', 'ustaad-topic-matrix.md');
fs.writeFileSync(out, lines.join('\n'));
console.log(`wrote ${out}: ${JSON.stringify(total)}`);
process.exit(total.fail || total['not run'] ? 1 : 0);
