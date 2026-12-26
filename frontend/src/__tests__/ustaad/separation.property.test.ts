// @vitest-environment jsdom
// Feature: ustaad-learning-platform, Property 13: Lesson operations never modify personal projects
// **Validates: Requirements 11.1**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createTopicWorkspace, QUIET_AFTER_LOAD_MS, type TopicWorkspaceDeps } from '../../ustaad/services/topicWorkspace';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import type { ProjectDoc } from '../../ustaad/services/storage/types';
import { getLesson } from '../../ustaad/lessons';
import type { WorkspaceSnapshot } from '../../ustaad/services/workspaceSnapshot';

const lessonIds = ['l1', 'l2', 'l3', 'l4', 'l5'];

const snapshot = (code: string): WorkspaceSnapshot => ({
  files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: code }] },
  activeGroupId: 'group-arduino-uno',
  components: [{ id: 'led1' }],
  wires: [{ id: 'w1' }],
  boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 0, y: 0 }],
  activeBoardId: 'arduino-uno',
});

type Op =
  | { t: 'pcreate'; id: string; name: string }
  | { t: 'prename'; id: string; name: string }
  | { t: 'pdelete'; id: string }
  | { t: 'lstart'; lesson: string }
  | { t: 'lautosave'; lesson: string; code: string }
  | { t: 'lreset'; lesson: string };

const arbId = fc.constantFrom('p1', 'p2', 'p3', 'p4');
const arbOp: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ t: fc.constant('pcreate' as const), id: arbId, name: fc.string({ maxLength: 12 }) }),
  fc.record({ t: fc.constant('prename' as const), id: arbId, name: fc.string({ maxLength: 12 }) }),
  fc.record({ t: fc.constant('pdelete' as const), id: arbId }),
  fc.record({ t: fc.constant('lstart' as const), lesson: fc.constantFrom(...lessonIds) }),
  fc.record({ t: fc.constant('lautosave' as const), lesson: fc.constantFrom(...lessonIds), code: fc.string({ maxLength: 20 }) }),
  fc.record({ t: fc.constant('lreset' as const), lesson: fc.constantFrom(...lessonIds) }),
);

const mkProject = (id: string, name: string): ProjectDoc =>
  ({
    id,
    name,
    board: 'arduino-uno',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    payload: snapshot(`// ${id}`),
  }) as unknown as ProjectDoc;

const sorted = (docs: ProjectDoc[]) => [...docs].sort((a, b) => a.id.localeCompare(b.id));

describe('Feature: ustaad-learning-platform, Property 13: Lesson operations never modify personal projects', () => {
  it('project store equals the reference after every interleaved operation', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(arbOp, { maxLength: 30 }), async (ops) => {
        const repos = createMemoryRepos();
        const reference = new Map<string, ProjectDoc>();
        let current = snapshot('// starter');
        let nowMs = 1_000_000;
        const deps: TopicWorkspaceDeps = {
          getRepo: async () => repos.lessonWorkspaces,
          capture: () => structuredClone(current),
          apply: (s) => {
            current = structuredClone(s);
          },
          loadStarter: async () => {
            current = snapshot('// starter');
            return true;
          },
          now: () => new Date(nowMs).toISOString(),
          nowMs: () => nowMs,
          setTimer: () => 0,
          clearTimer: () => undefined,
        };
        const tw = createTopicWorkspace(deps);

        for (const op of ops) {
          nowMs += QUIET_AFTER_LOAD_MS + 1;
          switch (op.t) {
            case 'pcreate': {
              const doc = mkProject(op.id, op.name);
              await repos.projects.put(doc);
              reference.set(op.id, structuredClone(doc));
              break;
            }
            case 'prename': {
              const existing = await repos.projects.get(op.id);
              const ref = reference.get(op.id);
              if (existing && ref) {
                await repos.projects.put({ ...existing, name: op.name });
                reference.set(op.id, { ...ref, name: op.name });
              }
              break;
            }
            case 'pdelete':
              await repos.projects.delete(op.id);
              reference.delete(op.id);
              break;
            case 'lstart':
              await tw.load(getLesson(op.lesson)!);
              break;
            case 'lautosave': {
              const lesson = getLesson(op.lesson)!;
              current = snapshot(op.code);
              tw.markDirty(lesson, 0);
              await tw.flush();
              break;
            }
            case 'lreset':
              await tw.reset(getLesson(op.lesson)!);
              break;
          }
          expect(sorted(await repos.projects.list())).toEqual(sorted([...reference.values()]));
        }
      }),
      { numRuns: 100 },
    );
  });
});
