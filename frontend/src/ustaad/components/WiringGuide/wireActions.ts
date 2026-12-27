// Draws a wire from the guide's pins through the simulator store, the way a click on a pin does in
// SimulatorCanvas.handlePinClick: startWireCreation, then finishWireCreation and an undoable "Add wire" command.
// This gives keyboard and touch learners a way to wire without pointing at a 9px pin.
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { autoWireColor } from '../../../utils/wireUtils';
import type { ResolvedPin } from './pinPositions';

export type GuideWireResult = 'started' | 'finished' | 'cancelled' | 'blocked' | 'failed';

const endpoint = (p: ResolvedPin) => ({ componentId: p.ref.componentId, pinName: p.pinName, x: p.x, y: p.y });

/**
 * One activation of a guide pin. With no wire in the hand it starts one here. With a wire in the hand it
 * finishes it here, or puts it down when this is the pin it started from.
 */
export function activateGuidePin(p: ResolvedPin): GuideWireResult {
  const s = useSimulatorStore.getState();
  // Like the canvas: no editing connections while the simulation runs.
  if (s.running) return 'blocked';
  const inHand = s.wireInProgress;
  if (!inHand) {
    s.startWireCreation(endpoint(p), autoWireColor(p.pinName));
    return 'started';
  }
  if (inHand.startEndpoint.componentId === p.ref.componentId && inHand.startEndpoint.pinName === p.pinName) {
    s.cancelWireCreation();
    return 'cancelled';
  }
  const created = s.finishWireCreation(endpoint(p));
  if (!created) {
    s.cancelWireCreation();
    return 'failed';
  }
  useSimulatorStore.getState().pushCommand(
    {
      description: 'Add wire',
      execute: () => useSimulatorStore.getState().addWire(created),
      undo: () => useSimulatorStore.getState().removeWire(created.id),
    },
    { applyNow: false },
  );
  return 'finished';
}

/** The pin the wire in the hand started from, or null. */
export function wireStartOf(): { componentId: string; pinName: string } | null {
  const w = useSimulatorStore.getState().wireInProgress;
  return w ? { componentId: w.startEndpoint.componentId, pinName: w.startEndpoint.pinName } : null;
}
