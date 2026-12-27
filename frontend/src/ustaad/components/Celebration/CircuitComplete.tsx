// Connected circuit-complete celebration (task 9.15). See CircuitCompleteView for the visuals.
import { useCircuitCelebration } from '../../hooks/useCircuitCelebration';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { burstAnchor, circuitCelebration } from '../../services/circuitCelebrationLive';
import { CircuitCompleteView } from './CircuitCompleteView';

export function CircuitComplete({ lessonId, step }: { lessonId: string; step: number }) {
  const celebration = useCircuitCelebration();
  const reducedMotion = useReducedMotion();
  return (
    <CircuitCompleteView
      celebration={celebration}
      lessonId={lessonId}
      step={step}
      reducedMotion={reducedMotion}
      anchor={burstAnchor}
      onRun={() => circuitCelebration.run()}
      onDismiss={() => circuitCelebration.dismiss()}
    />
  );
}
