import { describe, it, expect, vi } from 'vitest';
import { prodAccessPolicy, devAccessPolicy, getAccessPolicy, type AccessPolicy } from '../../ustaad/services/accessPolicy';
import { createTeacherModeStore, TEACHER_SESSION_KEY } from '../../ustaad/services/teacherMode';
import { createMemoryProgressRepo } from '../../ustaad/services/storage/memoryRepo';

function fakeStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    map: m,
  };
}
const allow: AccessPolicy = { canUseTeacherMode: () => true };

describe('AccessPolicy', () => {
  it('production policy always denies', () => {
    expect(prodAccessPolicy.canUseTeacherMode()).toBe(false);
  });
  it('dev policy allows only in dev builds; getAccessPolicy follows DEV', () => {
    expect(devAccessPolicy.canUseTeacherMode()).toBe(import.meta.env.DEV === true);
    expect(getAccessPolicy().canUseTeacherMode()).toBe(import.meta.env.DEV === true);
  });
});

describe('teacher mode store', () => {
  it('refuses to turn on under the production policy and writes nothing', () => {
    const st = fakeStorage();
    const s = createTeacherModeStore(prodAccessPolicy, st);
    const listener = vi.fn();
    s.subscribe(listener);
    expect(s.setTeacherMode(true)).toBe(false);
    expect(s.isTeacherMode()).toBe(false);
    expect(st.map.size).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it('ignores a stored flag when the policy denies', () => {
    const s = createTeacherModeStore(prodAccessPolicy, fakeStorage({ [TEACHER_SESSION_KEY]: '1' }));
    expect(s.isTeacherMode()).toBe(false);
  });

  it('toggles and notifies when the policy allows', () => {
    const st = fakeStorage();
    const s = createTeacherModeStore(allow, st);
    const listener = vi.fn();
    s.subscribe(listener);
    expect(s.setTeacherMode(true)).toBe(true);
    expect(s.isTeacherMode()).toBe(true);
    expect(st.map.get(TEACHER_SESSION_KEY)).toBe('1');
    expect(s.setTeacherMode(false)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('toggling never touches the progress repository', async () => {
    const repo = createMemoryProgressRepo();
    const before = JSON.stringify(await repo.get());
    const get = vi.spyOn(repo, 'get');
    const put = vi.spyOn(repo, 'put');
    const s = createTeacherModeStore(allow, fakeStorage());
    s.setTeacherMode(true);
    s.setTeacherMode(false);
    expect(get).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(JSON.stringify(await repo.get())).toBe(before);
  });
});

