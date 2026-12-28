// @vitest-environment jsdom
// Task 15.8: progress export/import and the full backup bundle. Malformed input never throws and never changes stored data.
import { describe, expect, it } from 'vitest';
import { xp } from '../../ustaad/core/progression';
import {
  buildBackup,
  parseBackupFile,
  restoreBackupData,
  summarizeBackup,
} from '../../ustaad/services/backupFile';
import {
  buildProgressFile,
  compareImport,
  MAX_PROGRESS_FILE_BYTES,
  parseProgressFile,
  progressFileName,
  serializeProgressFile,
  summarizeProgress,
} from '../../ustaad/services/progressFile';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import type { ProgressDoc, ProjectDoc } from '../../ustaad/services/storage/types';

const AT = '2026-03-04T10:00:00.000Z';
function sampleDoc(): ProgressDoc {
  return {
    schema: 2,
    events: [
      { k: 'step', key: 'l1#0', at: AT, assisted: false },
      { k: 'step', key: 'l1#1', at: AT, assisted: true },
      { k: 'quiz', key: 'l1#3', at: AT },
      { k: 'lesson', key: 'l1', at: AT },
      { k: 'lesson', key: 'l2', at: AT, imported: true },
    ],
    unlockedLevels: [1],
    profile: { displayName: 'Priya', experience: 'some', preference: 'voice' },
    onboardedAt: AT,
    weeklyGoal: 4,
  };
}

describe('progress file', () => {
  it('round trips: export then parse gives an equal document', () => {
    const doc = sampleDoc();
    const text = serializeProgressFile(buildProgressFile(doc, new Date(AT)));
    const res = parseProgressFile(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.file.data).toEqual(doc);
      expect(res.file.exportedAt).toBe(AT);
    }
    expect(JSON.parse(text)).toMatchObject({ app: 'ustaad', kind: 'progress', schema: 2 });
  });

  it('round trips a document with an empty profile name and no onboarding date', () => {
    const doc = defaultProgressDoc();
    const res = parseProgressFile(serializeProgressFile(buildProgressFile(doc)));
    expect(res.ok && res.file.data).toEqual(doc);
  });

  it('names the file by date', () => {
    expect(progressFileName(new Date(AT))).toBe('ustaad-progress-2026-03-04.json');
  });

  it('accepts a byte-order mark', () => {
    const text = '\uFEFF' + serializeProgressFile(buildProgressFile(sampleDoc()));
    expect(parseProgressFile(text).ok).toBe(true);
  });

  const wrap = (data: unknown, over: Record<string, unknown> = {}) =>
    JSON.stringify({ app: 'ustaad', kind: 'progress', schema: 2, exportedAt: AT, data, ...over });

  it.each<[string, unknown, string]>([
    ['non-string input', 42, 'notJson'],
    ['empty text', '', 'notJson'],
    ['not JSON', 'hello {', 'notJson'],
    ['JSON array', '[]', 'wrongKind'],
    ['JSON null', 'null', 'wrongKind'],
    ['another app', JSON.stringify({ app: 'other', kind: 'progress', schema: 2, data: {} }), 'wrongKind'],
    ['the backup kind', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 1 }), 'wrongKind'],
    ['a newer schema', wrap({}, { schema: 3 }), 'wrongSchema'],
    ['a string schema', wrap({}, { schema: '2' }), 'wrongSchema'],
    ['missing data', JSON.stringify({ app: 'ustaad', kind: 'progress', schema: 2 }), 'invalid'],
    ['data of the wrong type', wrap('nope'), 'invalid'],
    ['events that are not an array', wrap({ ...sampleDoc(), events: 'x' }), 'invalid'],
    ['an unknown event kind', wrap({ ...sampleDoc(), events: [{ k: 'cheat', key: 'a', at: AT }] }), 'invalid'],
    ['a step key without an index', wrap({ ...sampleDoc(), events: [{ k: 'step', key: 'l1', at: AT, assisted: false }] }), 'invalid'],
    ['a bad date', wrap({ ...sampleDoc(), events: [{ k: 'lesson', key: 'l1', at: 'yesterday' }] }), 'invalid'],
    ['an assisted flag of the wrong type', wrap({ ...sampleDoc(), events: [{ k: 'step', key: 'l1#0', at: AT, assisted: 'yes' }] }), 'invalid'],
    ['a weekly goal out of range', wrap({ ...sampleDoc(), weeklyGoal: 0 }), 'invalid'],
    ['a fractional weekly goal', wrap({ ...sampleDoc(), weeklyGoal: 2.5 }), 'invalid'],
    ['a level that does not exist', wrap({ ...sampleDoc(), unlockedLevels: [1, 9] }), 'invalid'],
    ['an unknown experience', wrap({ ...sampleDoc(), profile: { experience: 'wizard', preference: 'text' } }), 'invalid'],
    ['a name that is too long', wrap({ ...sampleDoc(), profile: { displayName: 'x'.repeat(61), experience: 'some', preference: 'text' } }), 'invalid'],
    ['the wrong document schema', wrap({ ...sampleDoc(), schema: 1 }), 'invalid'],
  ])('rejects %s without throwing', (_name, input, code) => {
    const res = parseProgressFile(input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe(code);
  });

  it('rejects a file over the size limit', () => {
    const res = parseProgressFile('x'.repeat(MAX_PROGRESS_FILE_BYTES + 1));
    expect(res).toMatchObject({ ok: false, code: 'tooLarge' });
  });

  it('rejects an event list over the limit', () => {
    const events = Array.from({ length: 20_001 }, (_, i) => ({ k: 'quiz', key: `l1#${i % 100}`, at: AT }));
    const res = parseProgressFile(wrap({ ...sampleDoc(), events }));
    expect(res.ok).toBe(false);
  });

  it('never throws on prototype-pollution style input', () => {
    const res = parseProgressFile('{"__proto__":{"polluted":1},"app":"ustaad","kind":"progress","schema":2,"data":{"__proto__":{"x":1}}}');
    expect(res.ok).toBe(false);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
  });

  it('summarises topics, XP and modules, ignoring unknown topic ids', () => {
    const doc = sampleDoc();
    doc.events.push({ k: 'lesson', key: 'not-a-topic', at: AT });
    expect(summarizeProgress(doc)).toEqual({ topics: 2, xp: xp(doc), modules: 1 });
  });

  it('flags an import that would lower XP or topics, and not one that raises them', () => {
    const big = sampleDoc();
    const small = defaultProgressDoc();
    expect(compareImport(big, small).lowers).toBe(true);
    expect(compareImport(small, big).lowers).toBe(false);
    expect(compareImport(big, big).lowers).toBe(false);
    expect(compareImport(big, small).before.xp).toBe(xp(big));
    expect(compareImport(big, small).after.xp).toBe(0);
  });
});

describe('backup bundle', () => {
  const project = (id: string): ProjectDoc => ({
    id,
    name: `Project ${id}`,
    board: 'arduino-uno',
    createdAt: AT,
    updatedAt: AT,
    payload: { files: [], components: [], wires: [], boards: [] },
  });

  it('exports progress, projects and topic workspaces and parses them back equal', async () => {
    const repos = createMemoryRepos();
    await repos.projects.put(project('a'));
    await repos.projects.put(project('b'));
    await repos.lessonWorkspaces.put({
      lessonId: 'l2', contentVersion: 1, step: 1, files: [{ name: 'sketch.ino', content: 'void loop(){}' }],
      components: [], wires: [], boards: [], savedAt: AT,
    });
    const file = await buildBackup(repos, sampleDoc(), new Date(AT));
    const res = parseBackupFile(JSON.stringify(file));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.file.progress).toEqual(sampleDoc());
      expect(res.file.projects.map((p) => p.id).sort()).toEqual(['a', 'b']);
      expect(res.file.lessonWorkspaces).toHaveLength(1);
      expect(summarizeBackup(res.file)).toMatchObject({ projects: 2, workspaces: 1, topics: 2 });
    }
  });

  it('restores by adding or overwriting by id and never deletes other projects', async () => {
    const source = createMemoryRepos();
    await source.projects.put({ ...project('a'), name: 'From backup' });
    const res = parseBackupFile(JSON.stringify(await buildBackup(source, sampleDoc())));
    if (!res.ok) throw new Error('parse failed');

    const target = createMemoryRepos();
    await target.projects.put({ ...project('a'), name: 'Local' });
    await target.projects.put(project('keep'));
    await restoreBackupData(target, res.file);
    expect((await target.projects.get('a'))?.name).toBe('From backup');
    expect(await target.projects.get('keep')).toBeDefined();
  });

  it.each<[string, unknown, string]>([
    ['not JSON', '{{', 'notJson'],
    ['a progress file', JSON.stringify({ app: 'ustaad', kind: 'progress', schema: 2 }), 'wrongKind'],
    ['an unknown schema', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 9 }), 'wrongSchema'],
    ['missing projects', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 1, progress: sampleDoc() }), 'invalid'],
    ['a project without an id', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 1, progress: sampleDoc(), projects: [{ name: 'x' }] }), 'invalid'],
    ['a project payload of the wrong type', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 1, progress: sampleDoc(), projects: [{ ...project('a'), payload: 'x' }] }), 'invalid'],
    ['a workspace for an unknown topic id', JSON.stringify({ app: 'ustaad', kind: 'ustaad-backup', schema: 1, progress: sampleDoc(), projects: [], lessonWorkspaces: [{ lessonId: '../x', contentVersion: 1, step: 0, files: [], components: [], wires: [], boards: [], savedAt: AT }] }), 'invalid'],
  ])('rejects %s without throwing', (_n, input, code) => {
    const res = parseBackupFile(input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe(code);
  });
});
