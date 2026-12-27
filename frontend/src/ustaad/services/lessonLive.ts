// Wires a lesson session to Velxio's real signals: wiring changes (circuit validation),
// compile results and the simulation starting. Importing this module starts the watchers once
// for the shared session.
import { useCompileProgressStore } from '../../store/useCompileProgressStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { netsFromSimulator } from './netAdapter';
import { createLiveCircuit, validateSimulatorCircuit, type LiveSessionLike } from './liveCircuit';
import { createObjectiveSignals } from './objectiveSignals';
import { lessonSession } from './lessonSession';

/** The live circuit validator and the compile/run signals for a session, bound to Velxio's stores. */
export function createLiveBindings(session: LiveSessionLike) {
  const boardMapCache: { key: string; map: Record<string, string> | undefined } = { key: '', map: undefined };
  const liveCircuit = createLiveCircuit({
    session,
    subscribeSimulator(cb) {
      // Wires, components and boards are replaced (not mutated) on every change, so identity is enough.
      return useSimulatorStore.subscribe((s, prev) => {
        if (s.wires !== prev.wires || s.components !== prev.components || s.boards !== prev.boards) cb();
      });
    },
    validate: (lesson, step) =>
      validateSimulatorCircuit(
        lesson,
        step,
        { ...useSimulatorStore.getState(), nets: (map) => netsFromSimulator(map) },
        boardMapCache,
      ),
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  const objectiveSignals = createObjectiveSignals({
    getMachine: () => session.getSnapshot().machine,
    dispatch: (e) => session.dispatch(e),
    subscribeCompile(cb) {
      // A finished build keeps its entry for a moment, stamped with finishedAt; report each build once.
      const seen = new Map<string, number>();
      for (const [id, e] of Object.entries(useCompileProgressStore.getState().entries)) {
        if (e.finishedAt) seen.set(id, e.finishedAt);
      }
      return useCompileProgressStore.subscribe((s) => {
        for (const [id, e] of Object.entries(s.entries)) {
          if (e.outcome === null || e.finishedAt === null || seen.get(id) === e.finishedAt) continue;
          seen.set(id, e.finishedAt);
          cb(e.outcome === 'success');
        }
      });
    },
    subscribeRunStarted(cb) {
      return useSimulatorStore.subscribe((s, prev) => {
        if (s.running && !prev.running) cb();
      });
    },
    hasCompiledProgram() {
      const s = useSimulatorStore.getState();
      const board = s.boards.find((b) => b.id === s.activeBoardId);
      return !!board?.compiledProgram && board.compiledProgram !== 'micropython-loaded';
    },
  });
  return { liveCircuit, objectiveSignals };
}

const shared = createLiveBindings(lessonSession);
export const liveCircuit = shared.liveCircuit;
export const objectiveSignals = shared.objectiveSignals;

let started = false;
/** Start the watchers once. Called when this module's consumers mount; harmless to call again. */
export function ensureLiveBindings(): void {
  if (started) return;
  started = true;
  liveCircuit.start();
  objectiveSignals.start();
}
ensureLiveBindings();
