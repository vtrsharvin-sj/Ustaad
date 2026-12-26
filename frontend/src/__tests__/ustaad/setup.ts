// Shared helpers for Ustaad tests.
// Property tests use fast-check with at least 100 runs (design: Testing Strategy).
import * as fc from 'fast-check';

export const NUM_RUNS = 100;

/** Run a property with the project-wide minimum number of runs. */
export function assertProperty(
  property: Parameters<typeof fc.assert>[0],
  params: Parameters<typeof fc.assert>[1] = {},
): void {
  fc.assert(property, { numRuns: NUM_RUNS, ...params });
}
