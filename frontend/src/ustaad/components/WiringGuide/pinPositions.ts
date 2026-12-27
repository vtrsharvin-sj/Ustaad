// World position of a pin, computed the way Velxio computes the end of a wire (recalculateAllWirePositions):
// the same calculatePinPosition, the same wrapper offsets, rotation and board scale. A ring drawn here is
// therefore exactly where a wire to that pin would end, through zoom, pan, rotation and dragging.
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { boardSize, normalizeRotation, normalizeScale } from '../../../utils/boardGeometry';
import { calculatePinPosition, findPin } from '../../../utils/pinPositionCalculator';
import { readPinInfo } from '../../../utils/readPinInfo';
import type { PinRef } from '../../core/types';
import type { Pt } from './geometry';

export interface ResolvedPin extends Pt {
  ref: PinRef;
  /** The pin's real name on the element (for example `GND.1` for a request for `GND`). */
  pinName: string;
  /** `wokwi-led`, `arduino-uno`, ...: what describes the part for labels. */
  kind: string;
  isBoard: boolean;
}

export function resolvePinWorld(ref: PinRef): ResolvedPin | null {
  const s = useSimulatorStore.getState();
  const comp = s.components.find((c) => c.id === ref.componentId);
  const board = comp ? undefined : s.boards.find((b) => b.id === ref.componentId);
  if (!comp && !board) return null;
  const el = document.getElementById(ref.componentId);
  const info = el ? readPinInfo<{ name: string }>(el) : null;
  if (!el || !info) return null;
  const pin = findPin(info, ref.pin);
  if (!pin) return null;
  const x0 = comp ? comp.x + 6 : board!.x;
  const y0 = comp ? comp.y + 6 : board!.y;
  const rotation = comp ? Number(comp.properties?.rotation) || 0 : normalizeRotation(board!.rotation);
  const pos = calculatePinPosition(
    ref.componentId,
    pin.name,
    x0,
    y0,
    rotation,
    board ? boardSize(board.boardKind) : undefined,
    board ? normalizeScale(board.scale) : 1,
  );
  if (!pos) return null;
  return {
    x: pos.x,
    y: pos.y,
    ref,
    pinName: pin.name,
    kind: comp ? comp.metadataId : board!.boardKind,
    isBoard: !comp,
  };
}
