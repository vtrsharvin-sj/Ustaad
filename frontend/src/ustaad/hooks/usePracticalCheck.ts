// "Check my circuit" for a practical quiz question. The verdict comes only from the circuit validator: against the
// question's own spec when it has one, otherwise against the open wire step's spec (the live circuit status).
import { useCallback, useState } from 'react';
import type { ValidationResult } from '../core/circuitValidator';
import type { Quiz } from '../core/types';
import { validateQuizCircuit } from '../services/quizCircuit';
import { useCircuitStatus } from './useCircuitStatus';
export interface PracticalCheck {
  /** The latest check, or null before the first one. */
  result: ValidationResult | null;
  /** Validate now and return the result (null when there is no circuit to check). */
  check: () => ValidationResult | null;
  reset: () => void;
}
export function usePracticalCheck(quiz: Quiz | null, board: string | undefined): PracticalCheck {
  const { validateNow } = useCircuitStatus();
  const [result, setResult] = useState<ValidationResult | null>(null);
  const check = useCallback((): ValidationResult | null => {
    let r: ValidationResult | null = null;
    if (quiz?.circuit && board) r = validateQuizCircuit(quiz.circuit, board);
    else r = validateNow()?.result ?? null;
    setResult(r);
    return r;
  }, [quiz, board, validateNow]);
  const reset = useCallback(() => setResult(null), []);
  return { result, check, reset };
}
