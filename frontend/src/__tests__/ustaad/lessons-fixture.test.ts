import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('lessons-v1 fixture', () => {
  const lessons = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'fixtures/lessons-v1.json'), 'utf8'),
  ) as { id: string; num: number }[];
  it('has 50 unique ids l1..l50', () => {
    expect(lessons).toHaveLength(50);
    expect(new Set(lessons.map((l) => l.id)).size).toBe(50);
    for (let i = 1; i <= 50; i++) expect(lessons.map((l) => l.id)).toContain(`l${i}`);
  });
  it('has nums 1..50', () => {
    expect(lessons.map((l) => l.num).sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });
});
