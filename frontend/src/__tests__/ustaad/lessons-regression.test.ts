import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { LESSONS, getLesson } from '../../ustaad/lessons';

/**
 * Canonical regression check: every v1 field of every lesson must equal the
 * snapshot taken in task 1.1 (fixtures/lessons-v1.json). One test per lesson,
 * so a failure names the lesson that changed.
 *
 * Validates: Requirements 2.7, 25.1
 */
interface V1Lesson {
  id: string;
  num: number;
  level: number;
  board: string;
  title: string;
  tagline: string;
  steps: { type: string; heading: string; content: string; keywords?: string[] }[];
  code: string;
  components: unknown[];
  wires: unknown[];
}

const fixture: V1Lesson[] = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'fixtures/lessons-v1.json'), 'utf8'),
);

/** Project a lesson down to its v1 fields, normalised through JSON. */
function toV1(l: NonNullable<ReturnType<typeof getLesson>>) {
  return JSON.parse(
    JSON.stringify({
      id: l.id,
      num: l.num,
      level: l.level,
      board: l.board,
      title: l.title,
      tagline: l.tagline,
      steps: l.steps,
      code: l.code,
      components: l.components,
      wires: l.wires,
    }),
  );
}

describe('lessons v1 regression', () => {
  it('fixture and LESSONS cover the same 50 lessons', () => {
    expect(fixture).toHaveLength(50);
    expect(LESSONS.map((l) => l.id).sort()).toEqual(fixture.map((f) => f.id).sort());
  });

  describe.each(fixture.map((f) => [f.id, f.title, f] as const))('%s (%s)', (id, _title, f) => {
    it('is reachable via getLesson', () => {
      expect(getLesson(id)).toBeDefined();
    });

    it('top-level fields are unchanged', () => {
      const v1 = toV1(getLesson(id)!);
      expect({
        id: v1.id,
        num: v1.num,
        level: v1.level,
        board: v1.board,
        title: v1.title,
        tagline: v1.tagline,
        code: v1.code,
      }).toEqual({
        id: f.id,
        num: f.num,
        level: f.level,
        board: f.board,
        title: f.title,
        tagline: f.tagline,
        code: f.code,
      });
    });

    it('steps (type, heading, content, keywords) are unchanged', () => {
      expect(toV1(getLesson(id)!).steps).toEqual(f.steps);
    });

    it('components and wires are unchanged', () => {
      const v1 = toV1(getLesson(id)!);
      expect(v1.components).toEqual(f.components);
      expect(v1.wires).toEqual(f.wires);
    });
  });
});
