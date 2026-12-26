import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { NUM_RUNS, assertProperty } from './setup';

describe('Ustaad test tooling', () => {
  it('runs fast-check properties with at least 100 runs', () => {
    let runs = 0;
    assertProperty(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        runs++;
        return a + b === b + a;
      }),
    );
    expect(runs).toBeGreaterThanOrEqual(NUM_RUNS);
  });
});
