// Task 13.1: deterministic quiz grading, the keyword fallback, the async grader's no-AI guarantee and assessments.
// Validates: Requirements 16.1, 16.2, 16.3, 16.4, 16.5
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../ustaad/services/api', async (orig) => {
  const real = await orig<typeof import('../../ustaad/services/api')>();
  return { ...real, scoreQuiz: vi.fn() };
});
import { gradeAssessment, grade, normalizeText, PASS_THRESHOLD } from '../../ustaad/core/quizGrader';
import type { Quiz } from '../../ustaad/core/types';
import * as api from '../../ustaad/services/api';
import { gradeQuiz } from '../../ustaad/services/quizGrading';
import { markAvailable, markUnavailable } from '../../ustaad/services/aiStatusStore';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
const base = { explanation: 'because', concept: 'c' };
const mcq: Quiz = { ...base, kind: 'mcq', prompt: 'Which?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'b' };
const tf: Quiz = { ...base, kind: 'truefalse', prompt: 'LED needs a resistor', answer: 'true' };
const ident: Quiz = { ...base, kind: 'identify', prompt: 'Name it', options: [{ id: 'led', text: 'LED' }, { id: 'resistor', text: 'Resistor' }], answer: 'led' };
const mistake: Quiz = { ...base, kind: 'findMistake', prompt: 'Find it', options: [{ id: 'w1', text: '5V -> LED' }, { id: 'w2', text: 'GND -> LED' }], answer: 'w1' };
const predict: Quiz = { ...base, kind: 'predict', prompt: 'Output?', answer: ['1', 'HIGH'] };
const fill: Quiz = { ...base, kind: 'fillCode', prompt: 'digitalWrite(13, ___);', answer: ['HIGH'] };
const open: Quiz = { ...base, kind: 'open', prompt: 'Why a resistor?', keywords: ['current', 'burn'] };
const practical: Quiz = { ...base, kind: 'practical', prompt: 'Wire it' };
beforeEach(() => {
  resetAiStatusForTests();
  markAvailable();
  vi.mocked(api.scoreQuiz).mockReset();
});
describe('grade: exact option ids', () => {
  it.each([[mcq, 'b', 'a'], [tf, 'true', 'false'], [ident, 'led', 'resistor'], [mistake, 'w1', 'w2']] as const)('%#: right id is correct, any other is not', (q, right, wrong) => {
    const ok = grade(q, right);
    expect(ok).toMatchObject({ correct: true, mode: 'deterministic', detail: 'exact' });
    expect(grade(q, wrong).correct).toBe(false);
    expect(grade(q, '').detail).toBe('no-answer');
  });
  it('is case-sensitive for ids and accepts any of several accepted ids', () => {
    expect(grade(mcq, 'B').correct).toBe(false);
    expect(grade({ ...mcq, answer: ['a', 'b'] }, 'a').correct).toBe(true);
  });
  it('find-the-mistake with several answers compares as a set', () => {
    const q: Quiz = { ...mistake, answer: ['w1', 'w2'] };
    expect(grade(q, ['w2', 'w1']).correct).toBe(true);
    expect(grade(q, ['w1']).correct).toBe(false);
  });
});
describe('grade: predict and fillCode', () => {
  it('ignores case, spacing and a trailing semicolon', () => {
    expect(grade(fill, '  high ;').correct).toBe(true);
    expect(grade(fill, 'HIGH;;').detail).toBe('normalized');
    expect(grade(predict, 'high').correct).toBe(true);
    expect(grade(fill, 'LOW').correct).toBe(false);
  });
  it('collapses internal whitespace and newlines', () => {
    const q: Quiz = { ...predict, answer: 'a b' };
    expect(grade(q, 'a\n  b').correct).toBe(true);
  });
  it('treats numerically equal answers as equal', () => {
    const q: Quiz = { ...predict, answer: '1' };
    expect(grade(q, '1.0')).toMatchObject({ correct: true, detail: 'numeric' });
    expect(grade(q, '1.50').correct).toBe(false);
    expect(grade({ ...predict, answer: '0.5' }, '.5').correct).toBe(true);
  });
  it('rejects an empty answer', () => {
    expect(grade(fill, '   ')).toMatchObject({ correct: false, detail: 'no-answer' });
  });
  it('normalizeText strips quotes and semicolons', () => {
    expect(normalizeText(' "Hi" ; ')).toBe('hi');
  });
});
describe('grade: practical', () => {
  it('is correct only when the validator result is complete', () => {
    expect(grade(practical, { complete: true })).toMatchObject({ correct: true, mode: 'deterministic', detail: 'validator' });
    expect(grade(practical, { complete: false }).correct).toBe(false);
    expect(grade(practical, 'complete').correct).toBe(false);
  });
});
describe('grade: open keywords', () => {
  it('matches any keyword case-insensitively and reports mode keyword', () => {
    expect(grade(open, 'It limits CURRENT')).toMatchObject({ correct: true, mode: 'keyword' });
    expect(grade(open, 'no idea')).toMatchObject({ correct: false, detail: 'keyword-miss' });
    expect(grade({ ...open, keywords: [] }, 'anything').correct).toBe(false);
  });
});
describe('gradeQuiz (async)', () => {
  it('never calls the AI for deterministic kinds', async () => {
    for (const [q, a] of [[mcq, 'b'], [tf, 'true'], [ident, 'led'], [mistake, 'w1'], [predict, '1'], [fill, 'HIGH'], [practical, { complete: true }]] as const) {
      expect((await gradeQuiz(q, a)).mode).toBe('deterministic');
    }
    expect(api.scoreQuiz).not.toHaveBeenCalled();
  });
  it('grades an open answer with Prism and reports mode ai', async () => {
    vi.mocked(api.scoreQuiz).mockResolvedValue({ correct: true, score: 0.9 });
    const r = await gradeQuiz(open, 'to protect the LED');
    expect(r).toMatchObject({ correct: true, mode: 'ai', response: 'to protect the LED' });
    expect(r.offline).toBeUndefined();
    expect(vi.mocked(api.scoreQuiz).mock.calls[0][0]).toMatchObject({ question: 'Why a resistor?', expected_keywords: ['current', 'burn'] });
  });
  it('falls back to keywords, flagged offline, when the AI call fails; the answer is kept', async () => {
    vi.mocked(api.scoreQuiz).mockRejectedValue(new Error('network'));
    const r = await gradeQuiz(open, 'limits current');
    expect(r).toMatchObject({ correct: true, mode: 'keyword', offline: true, response: 'limits current' });
  });
  it('uses keywords without calling the AI when it is blocked', async () => {
    markUnavailable('insufficient_credits');
    const r = await gradeQuiz(open, 'nothing relevant');
    expect(api.scoreQuiz).not.toHaveBeenCalled();
    expect(r).toMatchObject({ correct: false, mode: 'keyword', offline: true });
  });
  it('flags a backend keyword fallback as offline', async () => {
    vi.mocked(api.scoreQuiz).mockResolvedValue({ correct: true, score: 1, fallback: true });
    expect(await gradeQuiz(open, 'current')).toMatchObject({ mode: 'keyword', offline: true });
  });
});
describe('gradeAssessment', () => {
  const qs = [mcq, tf, ident, mistake, fill];
  it('requires correction at 60% and reports per-question results', () => {
    expect(PASS_THRESHOLD).toBe(1);
    const r = gradeAssessment(qs, ['b', 'true', 'led', 'w2', 'LOW']);
    expect(r).toMatchObject({ correctCount: 3, total: 5, passed: false, failedIndexes: [3, 4] });
    expect(r.score).toBeCloseTo(0.6);
    expect(r.results.map((x) => x.correct)).toEqual([true, true, true, false, false]);
  });
  it('fails below 60% and counts unanswered questions as wrong', () => {
    const r = gradeAssessment(qs, ['b', 'true']);
    expect(r).toMatchObject({ correctCount: 2, passed: false, failedIndexes: [2, 3, 4] });
  });
  it('uses pre-graded verdicts (AI or validator) over the answers', () => {
    const r = gradeAssessment([open, practical], { 0: 'x' }, { 0: { correct: true, mode: 'ai', detail: 'ai' }, 1: { correct: true, mode: 'deterministic', detail: 'validator' } });
    expect(r).toMatchObject({ correctCount: 2, passed: true });
  });
  it('an empty assessment does not pass', () => {
    expect(gradeAssessment([], [])).toMatchObject({ total: 0, score: 0, passed: false });
  });
});
