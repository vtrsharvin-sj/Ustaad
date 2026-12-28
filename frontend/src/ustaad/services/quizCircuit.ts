// Validates the circuit in the live simulator against a practical quiz question's own spec (no AI involved).
import { validateCircuit, type ValidationContext, type ValidationResult } from '../core/circuitValidator';
import type { CircuitSpec } from '../core/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { netsFromSimulator } from './netAdapter';
export function validateQuizCircuit(spec: CircuitSpec, board: string): ValidationResult {
  const s = useSimulatorStore.getState();
  const live = s.boards.find((b) => b.boardKind === board) ?? s.boards[0];
  const map = live && live.id !== board ? { [live.id]: board } : undefined;
  const ctx: ValidationContext = {
    boardIds: [board],
    breadboardIds: s.components.filter((c) => /breadboard/i.test(c.metadataId)).map((c) => c.id),
  };
  return validateCircuit(netsFromSimulator(map), spec, ctx);
}
