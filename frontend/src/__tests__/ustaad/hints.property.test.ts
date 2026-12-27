import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  initialHintState,
  request,
  revealSolution,
  type HintState,
} from '../../ustaad/core/hintMachine';
import { initialLessonState, reduce, type LessonEvent, type LessonState, type ProgressEvent } from '../../ustaad/core/lessonMachine';
import { addEvent, xp } from '../../ustaad/core/progression';
import { createHintSession } from '../../ustaad/services/hintSession';
import type { SessionSnapshot } from '../../ustaad/services/lessonSession';
import { LESSONS } from '../../ustaad/lessons';
import type { ProgressDoc } from '../../ustaad/services/storage/types';

// Feature: ustaad-learning-platform, Property 19: Hints escalate and the solution is gated
// **Validates: Requirements 15.1, 15.2, 15.3, 15.4, 15.5, 15.7**

type Op = { op: 'request'; limit: number } | { op: 'reveal' };
const arbOp: fc.Arbitrary<Op> = fc.oneof(
  fc.integer({ min: 1, max: 3 }).map((limit) => ({ op: 'request', limit }) as Op),
  fc.constant({ op: 'reveal' } as Op),
);

const emptyDoc = (): ProgressDoc => ({
  schema: 2,
  events: [],
  unlockedLevels: [1],
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});

describe('Property 19: Hints escalate and the solution is gated', () => {
  it('hint machine matches a reference model', () => {
    fc.assert(
      fc.property(fc.array(arbOp, { maxLength: 40 }), (ops) => {
        let s: HintState = initialHintState;
        let level = 0;
        let shown = false;
        for (const o of ops) {
          if (o.op === 'request') {
            s = request(s, o.limit);
            if (level < o.limit) level += 1;
          } else {
            const r = revealSolution(s);
            s = r.state;
            const allowed = level === 3 && !shown;
            expect(r.revealed).toBe(allowed);
            if (allowed) shown = true;
          }
          expect(s.level).toBe(level);
          expect(s.solutionShown).toBe(shown);
          expect(s.level).toBeLessThanOrEqual(3);
        }
        // never revealed unless level 3 was reached
        if (s.solutionShown) expect(s.level).toBe(3);
      }),
      { numRuns: 100 },
    );
  });

  it('without a limit, the level equals the number of requests capped at 3', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 }), (n) => {
        let s = initialHintState;
        for (let i = 0; i < n; i++) s = request(s);
        expect(s.level).toBe(Math.min(n, 3));
      }),
      { numRuns: 100 },
    );
  });

  it('assisted marking and XP: 2 XP only when the solution was revealed through the session', () => {
    const lesson = LESSONS.find((l) => l.steps.some((s) => s.type === 'code'))!;
    const stepIdx = lesson.steps.findIndex((s) => s.type === 'code');
    const types = lesson.steps.map((s) => s.type);

    fc.assert(
      fc.property(fc.array(arbOp, { maxLength: 20 }), (ops) => {
        let machine: LessonState = reduce(initialLessonState, {
          t: 'start',
          lessonId: lesson.id,
          requestId: 1,
          stepTypes: types,
          step: stepIdx,
        }).state;
        machine = reduce(machine, { t: 'loaded', requestId: 1 }).state;
        const listeners = new Set<() => void>();
        let limit = 3;
        const snap = (): SessionSnapshot => ({ lesson, step: machine.step, machine, startId: 1 }) as unknown as SessionSnapshot;
        const session = createHintSession({
          subscribe: (cb) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
          },
          getSnapshot: snap,
          dispatch: (e: LessonEvent) => {
            machine = reduce(machine, e).state;
          },
          validate: () => undefined,
          hintLimit: () => limit,
        });

        let revealedBySession = false;
        for (const o of ops) {
          if (o.op === 'request') {
            limit = o.limit;
            session.request(lesson, stepIdx);
          } else if (session.reveal(lesson, stepIdx).revealed) {
            revealedBySession = true;
          }
        }
        const finalState = session.get(lesson.id, stepIdx);
        expect(finalState.solutionShown).toBe(revealedBySession);
        if (revealedBySession) expect(finalState.level).toBe(3);

        const res = reduce(machine, { t: 'compiled', ok: true });
        const stepEv = res.emitted.find((e): e is Extract<ProgressEvent, { k: 'step' }> => e.k === 'step');
        expect(stepEv).toBeDefined();
        expect(stepEv!.assisted).toBe(revealedBySession);

        let doc = emptyDoc();
        doc = addEvent(doc, { k: 'step', key: stepEv!.key as `${string}#${number}`, at: '2025-01-01T00:00:00.000Z', assisted: stepEv!.assisted });
        expect(xp(doc)).toBe(revealedBySession ? 2 : 5);
      }),
      { numRuns: 100 },
    );
  });
});
