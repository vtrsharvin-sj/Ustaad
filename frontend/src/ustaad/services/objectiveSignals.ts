// Compile and run signals for code and run steps (task 9.7, requirements 3.5, 3.6).
// The signals are Velxio's own: the compile result (useCompileProgressStore: a build finishes with
// 'success' or 'error') and the simulator's `running` flag flipping to true. Nothing is inferred or faked.
import type { LessonEvent, LessonState } from '../core/lessonMachine';

export interface ObjectiveDeps {
  getMachine(): LessonState;
  dispatch(event: LessonEvent): void;
  /** cb(true) when a build finishes cleanly, cb(false) when it fails. */
  subscribeCompile(cb: (ok: boolean) => void): () => void;
  /** cb() when the simulation goes from stopped to running. */
  subscribeRunStarted(cb: () => void): () => void;
  /** The active board holds a program from a clean build (a failed build clears it). */
  hasCompiledProgram(): boolean;
}

export function createObjectiveSignals(deps: ObjectiveDeps) {
  let stops: Array<() => void> = [];
  return {
    start(): () => void {
      if (stops.length) return () => {};
      stops = [
        deps.subscribeCompile((ok) => deps.dispatch({ t: 'compiled', ok })),
        deps.subscribeRunStarted(() => {
          const m = deps.getMachine();
          // Run skips the build when the program is already compiled, so no compile event arrives.
          // The board still holds a program only because an earlier build succeeded, so record that.
          if (m.stepTypes[m.step] === 'run' && !m.lastCompileOk && deps.hasCompiledProgram()) {
            deps.dispatch({ t: 'compiled', ok: true });
          }
          deps.dispatch({ t: 'runStarted' });
        }),
      ];
      return () => {
        stops.forEach((s) => s());
        stops = [];
      };
    },
  };
}
