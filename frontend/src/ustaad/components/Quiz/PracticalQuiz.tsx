// Practical-circuit question: the learner builds the circuit in the simulator and presses "Check my circuit".
// Completion comes only from the circuit validator's result (no AI, no self-report). Each required connection is
// listed with a Connected / Missing icon and word.
import { Check, Circle, ShieldCheck } from 'lucide-react';
import type { ValidationResult } from '../../core/circuitValidator';
import type { Quiz } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { Verdict } from './shared';
export interface PracticalQuizProps {
  quiz: Quiz;
  promptId: string;
  /** Latest validator result, or null before the first check. */
  result: ValidationResult | null;
  onCheck: () => void;
  disabled?: boolean;
  verdict?: Verdict;
  /** Hide the button when the host (the tutor) offers the same check as its main action. */
  showCheck?: boolean;
}
export function PracticalQuiz({ quiz, promptId, result, onCheck, disabled, verdict, showCheck = true }: PracticalQuizProps) {
  const { t } = useUstaadT();
  const required = quiz.circuit?.required ?? [];
  const status = (id: string) => result?.connections.find((c) => c.id === id)?.status === 'satisfied';
  const missing = result ? result.connections.filter((c) => c.status !== 'satisfied').length + result.mistakes.length : 0;
  return (
    <div className="ustaad-practical" aria-describedby={promptId}>
      {required.length > 0 && (
        <ul className="ustaad-practical__list" aria-label={t('quiz.circuitCheck')}>
          {required.map((r) => {
            const ok = result !== null && status(r.id);
            const Icon = ok ? Check : Circle;
            return (
              <li key={r.id} className="ustaad-practical__item" data-state={ok ? 'done' : 'todo'}>
                <Icon size={16} aria-hidden="true" />
                <span className="ustaad-mono">{r.a.label} → {r.b.label}</span>
              </li>
            );
          })}
        </ul>
      )}
      {showCheck && (
        <button type="button" className="ustaad-quiz-btn" data-testid="practical-check" disabled={disabled} onClick={onCheck}>
          <ShieldCheck size={18} aria-hidden="true" /> {t('quiz.circuitCheck')}
        </button>
      )}
      <p className="ustaad-practical__status" role="status" data-verdict={verdict ?? undefined}>
        {result === null ? t('quiz.circuitNone') : result.complete ? t('quiz.circuitDone') : t('quiz.circuitMissing', { n: missing })}
      </p>
    </div>
  );
}
