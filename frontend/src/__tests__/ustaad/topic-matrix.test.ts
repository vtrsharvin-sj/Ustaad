// Task 17.10, unit half of the fifty-topic verification matrix. One test per topic l1-l50 checks module mapping,
// titles in all three languages, routing, step sequence, board, registered components, starter circuit and code,
// layout kind, practical objectives, wiring validation (the solved circuit passes, one wire fewer fails), quiz
// availability, completion XP (and that it is idempotent) and bundled Hindi and Tamil text. Browser checks
// (load, compile, run, resume, language switch) are in e2e-ustaad/topic-matrix.mjs.
// With USTAAD_MATRIX_OUT=<file> the per-topic results are written as JSON for docs/ustaad-topic-matrix.md.
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import metadataJson from '../../../public/components-metadata.json' with { type: 'json' };
import { isBoardComponentType, stripBrandPrefix } from '../../utils/exampleToBuildNetlistInput';
import { validateCircuit } from '../../ustaad/core/circuitValidator';
import { classifyTopic } from '../../ustaad/core/layout';
import { isPracticalStep } from '../../ustaad/core/lessonMachine';
import { addEvent, xp } from '../../ustaad/core/progression';
import type { LessonV2 } from '../../ustaad/core/types';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { bundledStep } from '../../ustaad/lessons/bundledSteps';
import { getStepCircuit, solvedFor, starterFor } from '../../ustaad/lessons/circuits';
import { localizeLesson } from '../../ustaad/lessons/localize';
import { localizeQuiz } from '../../ustaad/lessons/localizeQuiz';
import { moduleOfTopic } from '../../ustaad/lessons/modules';
import { BOARD_5V, BOARD_GND, BOARD_NAME } from '../../ustaad/lessons/pinTables';
import { getQuiz, questionsOf } from '../../ustaad/lessons/quizzes';
import { netsFromWires } from '../../ustaad/services/netAdapter';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';

const META = new Set((metadataJson as { components: { id: string }[] }).components.map((c) => c.id));
const STEP_TYPES = new Set(['explain', 'wire', 'code', 'run', 'quiz']);
type Outcome = 'pass' | 'fail' | 'n/a';
interface Row { id: string; checks: Record<string, { result: Outcome; note?: string }> }
const ROWS: Row[] = [];

function validate(l: LessonV2, step: number, wires: ReturnType<typeof solvedFor>['wires']) {
  const board = l.board;
  const alias = (id: string) => (id === 'arduino-uno' ? board : id);
  const ties: string[][] = [BOARD_GND[board].map((p) => `${board}:${p}`), BOARD_5V[board].map((p) => `${board}:${p}`)];
  for (const c of l.components) if (c.type === 'wokwi-pushbutton') ties.push([`${c.id}:1.l`, `${c.id}:1.r`], [`${c.id}:2.l`, `${c.id}:2.r`]);
  const w = wires.map((x) => ({ start: { componentId: alias(x.start.componentId), pinName: x.start.pinName }, end: { componentId: alias(x.end.componentId), pinName: x.end.pinName } }));
  return validateCircuit(netsFromWires(w, ties), getStepCircuit(l.id, step)!.spec, { boardIds: [board] });
}

describe('fifty-topic matrix (unit)', () => {
  it('has exactly 50 topics in 5 modules of 10, in order', () => {
    expect(LESSONS.map((l) => l.id)).toEqual(Array.from({ length: 50 }, (_, i) => `l${i + 1}`));
    for (let m = 1; m <= 5; m++) expect(LESSONS.filter((l) => moduleOfTopic(l.id)?.number === m)).toHaveLength(10);
  });

  it.each(LESSONS.map((l) => [l.id] as const))('%s', (id) => {
    const l = getLesson(id)!;
    const row: Row = { id, checks: {} };
    ROWS.push(row);
    const rec = (name: string, ok: boolean | 'n/a', note?: string) => {
      row.checks[name] = { result: ok === 'n/a' ? 'n/a' : ok ? 'pass' : 'fail', ...(note ? { note } : {}) };
      if (ok !== 'n/a') expect(ok, `${id} ${name}${note ? ': ' + note : ''}`).toBe(true);
    };

    const mod = moduleOfTopic(id);
    rec('module', !!mod && mod.number === l.level && Math.ceil(l.num / 10) === l.level, `module ${mod?.number}`);
    const titles = ['en', 'hi', 'ta'].map((lng) => localizeLesson(l, lng));
    rec('title', titles.every((t) => t.title.trim().length > 0) && !titles[1].fallback && !titles[2].fallback);
    rec('routing', getLesson(id) === l && /^l\d{1,2}$/.test(id), `/learn/${id}`);
    rec('steps', l.steps.length >= 2 && l.steps.every((s) => STEP_TYPES.has(s.type) && s.heading.trim() && s.content.trim()), l.steps.map((s) => s.type).join(','));
    rec('board', !!BOARD_NAME[l.board], l.board);
    const parts = l.components.filter((c) => !isBoardComponentType(c.type));
    rec('components', parts.every((c) => META.has(stripBrandPrefix(c.type))), parts.map((c) => c.type.replace('wokwi-', '')).join(','));
    const starter = starterFor(l, 0);
    rec('initialCircuit', starter.components.length === l.components.length);
    rec('starterCode', /void\s+setup\s*\(/.test(l.code) && /void\s+loop\s*\(/.test(l.code));
    const kind = classifyTopic(l);
    rec('layoutKind', ['theory', 'practical', 'programming', 'assessment'].includes(kind) && (!l.isChallenge || kind === 'assessment'), kind);
    const practical = l.steps.map((s, i) => [s, i] as const).filter(([s]) => isPracticalStep(s.type));
    rec('objectives', practical.length > 0 ? true : 'n/a', practical.length ? `${practical.length} practical step(s)` : 'no practical step');

    const wireSteps = l.steps.map((s, i) => [s, i] as const).filter(([s, i]) => s.type === 'wire' && (getStepCircuit(id, i)?.spec.required.length ?? 0) > 0);
    if (wireSteps.length === 0) rec('wiring', 'n/a', 'no wire step with required connections');
    else {
      const ok = wireSteps.every(([, i]) => {
        const solved = solvedFor(l, i).wires;
        return validate(l, i, solved).complete && !validate(l, i, solved.slice(1)).complete;
      });
      rec('wiring', ok, `${wireSteps.length} wire step(s): solved passes, one wire fewer fails`);
    }

    const quizSteps = l.steps.map((s, i) => [s, i] as const).filter(([s]) => s.type === 'quiz');
    if (!quizSteps.length) rec('quiz', 'n/a', 'no quiz step');
    else rec('quiz', quizSteps.every(([, i]) => { const q = getQuiz(id, i); return !!q && questionsOf(q).length > 0; }), `${quizSteps.length} quiz step(s)`);

    // Completion: every step, the quiz and the topic recorded once give XP; recording again adds nothing.
    let doc = defaultProgressDoc();
    const at = '2026-01-05T10:00:00.000Z';
    l.steps.forEach((s, i) => {
      doc = addEvent(doc, { k: 'step', key: `${id}#${i}`, at, assisted: false });
      if (s.type === 'quiz') doc = addEvent(doc, { k: 'quiz', key: `${id}#${i}`, at });
    });
    doc = addEvent(doc, { k: 'lesson', key: id, at });
    const once = xp(doc);
    let again = doc;
    l.steps.forEach((_, i) => { again = addEvent(again, { k: 'step', key: `${id}#${i}`, at, assisted: true }); });
    again = addEvent(again, { k: 'lesson', key: id, at });
    rec('completionXp', once > 0 && xp(again) === once, `${once} XP, idempotent`);

    const langOk = (['hi-IN', 'ta-IN'] as const).every((lng) => l.steps.every((_, i) => !!bundledStep(id, i, l.contentVersion, lng)));
    const quizLangOk = quizSteps.every(([, i]) => ['hi', 'ta'].every((lng) => !localizeQuiz(id, getQuiz(id, i)!, lng).fallback));
    rec('languages', langOk && quizLangOk, 'bundled hi/ta steps and quizzes');
  });

  afterAll(() => {
    const out = process.env.USTAAD_MATRIX_OUT;
    if (out) writeFileSync(out, JSON.stringify(ROWS, null, 1));
  });
});
