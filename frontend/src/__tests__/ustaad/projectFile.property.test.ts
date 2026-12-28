// @vitest-environment jsdom
// Feature: ustaad-learning-platform, Property 28: Project export and import round trip
// **Validates: Requirements 20.5**
import { beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { NUM_RUNS } from './setup';
import {
  importProjectFile,
  payloadToVlx,
  readVlxFile,
  serializeVlx,
  vlxFileName,
  vlxToPayload,
} from '../../ustaad/services/projectFile';
import { projectsStore, resetProjectsStoreForTests } from '../../ustaad/services/projectsStore';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { WorkspacePayload } from '../../ustaad/services/storage/types';

const id = fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/);
const coord = fc.integer({ min: -2000, max: 4000 });
const BOARD_KINDS = ['arduino-uno', 'arduino-nano', 'arduino-mega', 'esp32'];

const arbPayload: fc.Arbitrary<WorkspacePayload> = fc
  .record({
    boardIds: fc.uniqueArray(id, { minLength: 0, maxLength: 3 }),
    extraGroups: fc.uniqueArray(id.map((s) => `group-chip-${s}`), { maxLength: 2 }),
    files: fc.array(fc.record({ name: fc.stringMatching(/^[a-z]{1,8}\.(ino|h|cpp)$/), content: fc.string({ maxLength: 120 }) }), { minLength: 1, maxLength: 3 }),
    components: fc.array(
      fc.record({ id, metadataId: fc.constantFrom('led', 'resistor', 'pushbutton', 'buzzer'), x: coord, y: coord, properties: fc.dictionary(id, fc.oneof(fc.string({ maxLength: 8 }), fc.integer())) }),
      { maxLength: 6 },
    ),
    wires: fc.array(
      fc.record({
        id,
        start: fc.record({ componentId: id, pinName: id, x: coord, y: coord }),
        end: fc.record({ componentId: id, pinName: id, x: coord, y: coord }),
        waypoints: fc.array(fc.record({ x: coord, y: coord }), { maxLength: 3 }),
        color: fc.constantFrom('#ef4444', '#22c55e', 'black'),
      }),
      { maxLength: 8 },
    ),
    kinds: fc.array(fc.constantFrom(...BOARD_KINDS), { minLength: 3, maxLength: 3 }),
    rotation: fc.option(fc.integer({ min: 1, max: 3 }), { nil: undefined }),
    activePick: fc.nat(),
  })
  .map((r) => {
    const boards = r.boardIds.map((bid, i) => ({
      id: bid,
      boardKind: r.kinds[i],
      x: i * 300,
      y: 40,
      activeFileGroupId: `group-${bid}`,
      ...(i === 0 && r.rotation ? { rotation: r.rotation } : {}),
    }));
    const groups = [...boards.map((b) => b.activeFileGroupId), ...r.extraGroups];
    const files: Record<string, { name: string; content: string }[]> = {};
    for (const g of groups) files[g] = r.files.map((f) => ({ ...f }));
    const activeBoardId = boards.length ? boards[r.activePick % boards.length].id : null;
    const activeGroupId = groups.length ? groups[r.activePick % groups.length] : '';
    return { files, activeGroupId, components: r.components, wires: r.wires, boards, activeBoardId };
  });

const roundTrip = async (p: WorkspacePayload) => {
  const text = serializeVlx(payloadToVlx(p, 'Round trip'));
  const vlx = await readVlxFile(new File([text], 'round-trip.vlx', { type: 'application/json' }));
  return vlxToPayload(vlx);
};

beforeEach(() => {
  resetStorageForTests();
  resetProjectsStoreForTests();
});

describe('Property 28: project export and import round trip', () => {
  it('exporting to .vlx and importing again yields an equal payload', async () => {
    await fc.assert(
      fc.asyncProperty(arbPayload, async (p) => {
        expect(await roundTrip(p)).toEqual(p);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('writes a standard velxio-project v1 file without runtime board state', () => {
    const vlx = payloadToVlx(
      {
        files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: 'void setup(){}' }] },
        activeGroupId: 'group-arduino-uno',
        components: [],
        wires: [],
        boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 1, y: 2, activeFileGroupId: 'group-arduino-uno', compiledProgram: 'AAAA', serialOutput: 'hi', running: true }],
        activeBoardId: 'arduino-uno',
      },
      'Blink',
    );
    expect(vlx.format).toBe('velxio-project');
    expect(vlx.version).toBe(1);
    expect(vlx.name).toBe('Blink');
    expect(vlx.boards[0]).toEqual({ id: 'arduino-uno', boardKind: 'arduino-uno', x: 1, y: 2, activeFileGroupId: 'group-arduino-uno' });
  });

  it('import creates a new project and never overwrites; a bad file is rejected and nothing is stored', async () => {
    const repos = await initStorage();
    await projectsStore.load();
    const payload: WorkspacePayload = {
      files: { 'group-esp32': [{ name: 'sketch.ino', content: 'void loop(){}' }] },
      activeGroupId: 'group-esp32',
      components: [],
      wires: [],
      boards: [{ id: 'esp32', boardKind: 'esp32', x: 0, y: 0, activeFileGroupId: 'group-esp32' }],
      activeBoardId: 'esp32',
    };
    const text = serializeVlx(payloadToVlx(payload, 'Weather'));
    const a = await importProjectFile(new File([text], 'weather.vlx'));
    const b = await importProjectFile(new File([text], 'weather.vlx'));
    expect(a.id).not.toBe(b.id);
    expect([a.name, b.name]).toEqual(['Weather', 'Weather 2']);
    expect(a.board).toBe('esp32');
    expect(a.payload).toEqual(payload);

    await expect(importProjectFile(new File(['{"format":"nope"}'], 'x.vlx'))).rejects.toThrow(/Not a Velxio project/);
    await expect(importProjectFile(new File(['not json'], 'x.vlx'))).rejects.toThrow(/Invalid JSON/);
    expect((await repos.projects.list()).length).toBe(2);
  });

  it('makes safe file names', () => {
    expect(vlxFileName('My Blink / v2')).toBe('My-Blink-v2.vlx');
    expect(vlxFileName('   ')).toBe('ustaad-project.vlx');
    expect(vlxFileName('मेरा सर्किट')).toBe('ustaad-project.vlx');
  });
});
