// @vitest-environment jsdom
// Feature: ustaad-learning-platform, Property 27: Project repository matches a reference model
// **Validates: Requirements 20.1, 20.4**
import { beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { NUM_RUNS } from './setup';
import { ALL_BOARDS, filterProjects } from '../../ustaad/core/projectList';
import { projectsStore, resetProjectsStoreForTests } from '../../ustaad/services/projectsStore';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { ProjectDoc } from '../../ustaad/services/storage/types';

const MAX = 60;
const SUFFIX = ' copy';
const BOARDS = ['arduino-uno', 'arduino-nano', 'arduino-mega', 'esp32'] as const;

// ---- Reference model (written independently of projectList.ts) ----
interface ModelProject { name: string; board: string; payload: unknown }
const lower = (s: string) => s.trim().toLocaleLowerCase();
const clip = (s: string, n: number) => Array.from(s).slice(0, n).join('');
function modelUnique(base: string, existing: string[]): string {
  const used = new Set(existing.map(lower));
  const root = clip(base.trim(), MAX);
  if (!used.has(lower(root))) return root;
  for (let i = 2; ; i++) {
    const c = `${clip(root, MAX - String(i).length - 1)} ${i}`;
    if (!used.has(lower(c))) return c;
  }
}

type Op =
  | { k: 'create'; name: string; board: string; marker: number }
  | { k: 'rename'; at: number; name: string }
  | { k: 'duplicate'; at: number }
  | { k: 'delete'; at: number };

const arbName = fc.oneof(
  fc.constantFrom('Blink', 'blink', 'Traffic light', 'Sensor', 'Doorbell'),
  fc.string({ minLength: 1, maxLength: 70 }).filter((s) => s.trim().length > 0),
);
const arbOp: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ k: fc.constant('create' as const), name: arbName, board: fc.constantFrom(...BOARDS), marker: fc.nat() }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('rename' as const), at: fc.nat(), name: arbName }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('duplicate' as const), at: fc.nat() }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('delete' as const), at: fc.nat() }) },
);

const comparable = (p: Pick<ProjectDoc, 'name' | 'board' | 'payload'>) => ({ name: p.name, board: p.board, payload: p.payload });

beforeEach(() => {
  resetStorageForTests();
  resetProjectsStoreForTests();
});

describe('Property 27: project repository matches a reference model', () => {
  it('create, rename, duplicate and delete agree with a reference map, and search/filter is exact', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(arbOp, { minLength: 1, maxLength: 14 }),
        fc.string({ maxLength: 4 }),
        fc.constantFrom(ALL_BOARDS, ...BOARDS),
        async (ops, query, board) => {
          resetStorageForTests();
          resetProjectsStoreForTests();
          const repos = await initStorage();
          await projectsStore.load();
          const model = new Map<string, ModelProject>();
          const order: string[] = [];

          for (const op of ops) {
            if (op.k === 'create') {
              const payload = { files: {}, components: [], wires: [], boards: [], marker: op.marker };
              const expectedName = modelUnique(op.name, [...model.values()].map((m) => m.name));
              const doc = await projectsStore.create({ name: op.name, board: op.board, payload });
              expect(doc.name).toBe(expectedName);
              model.set(doc.id, { name: expectedName, board: op.board, payload });
              order.push(doc.id);
              continue;
            }
            if (!order.length) continue;
            const id = order[op.at % order.length];
            if (op.k === 'rename') {
              await projectsStore.rename(id, op.name);
              model.get(id)!.name = op.name.trim();
            } else if (op.k === 'duplicate') {
              const src = model.get(id)!;
              const expectedName = modelUnique(
                `${clip(src.name, Math.max(1, MAX - SUFFIX.length - 3))}${SUFFIX}`,
                [...model.values()].map((m) => m.name),
              );
              const copy = await projectsStore.duplicate(id, SUFFIX);
              expect(copy).toBeDefined();
              expect(copy!.id).not.toBe(id);
              expect(copy!.name).toBe(expectedName);
              model.set(copy!.id, { name: expectedName, board: src.board, payload: structuredClone(src.payload) });
              order.push(copy!.id);
            } else {
              await projectsStore.remove(id);
              model.delete(id);
              order.splice(order.indexOf(id), 1);
            }
          }

          // The repository holds exactly the model's projects.
          const stored = await repos.projects.list();
          const storedMap = new Map(stored.map((p) => [p.id, comparable(p)]));
          expect(new Set(storedMap.keys())).toEqual(new Set(model.keys()));
          for (const [id, m] of model) expect(storedMap.get(id)).toEqual(comparable({ ...m, payload: m.payload as ProjectDoc['payload'] }));
          // The page's list mirrors the repository.
          const listed = projectsStore.getSnapshot().projects;
          expect(new Set(listed.map((p) => p.id))).toEqual(new Set(model.keys()));

          // Search and board filter return exactly the matching projects.
          const needle = query.trim().toLocaleLowerCase();
          const want = [...model.entries()]
            .filter(([, m]) => (board === ALL_BOARDS || m.board === board) && (!needle || m.name.toLocaleLowerCase().includes(needle)))
            .map(([id]) => id)
            .sort();
          const got = filterProjects(stored, { query, board }).map((p) => p.id).sort();
          expect(got).toEqual(want);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
