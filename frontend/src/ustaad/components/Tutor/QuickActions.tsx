// Quick help chips. Only actions that make sense for the current step are shown (see core/tutorActions.ts).
// They send teaching prompts to the tutor, or run the deterministic circuit check. None of them changes the
// learner's code or circuit, and none awards progress.
import { Bug, Lightbulb, MapPin, ShieldCheck, Sparkles, Trophy, Wand2 } from 'lucide-react';
import { memo } from 'react';
import type { QuickActionId } from '../../core/tutorActions';
import { useUstaadT } from '../../i18n/useUstaadT';

const ICON: Record<QuickActionId, typeof Bug> = {
  explainSimply: Sparkles,
  showWhere: MapPin,
  checkCircuit: ShieldCheck,
  explainCode: Wand2,
  hint: Lightbulb,
  why: Bug,
  challenge: Trophy,
};

/** Actions that need the AI tutor. `checkCircuit` is deterministic and always available. */
export const NEEDS_AI: Record<QuickActionId, boolean> = {
  explainSimply: true,
  showWhere: false,
  checkCircuit: false,
  explainCode: true,
  hint: true,
  why: true,
  challenge: true,
};

export interface QuickActionsProps {
  actions: QuickActionId[];
  /** An AI request is pending. */
  busy: boolean;
  /** The AI tutor is unreachable. */
  aiOff: boolean;
  aiOffTitle?: string;
  onAction: (id: QuickActionId) => void;
}

export const QuickActions = memo(function QuickActions({ actions, busy, aiOff, aiOffTitle, onAction }: QuickActionsProps) {
  const { t } = useUstaadT();
  if (actions.length === 0) return null;
  return (
    <div className="u-tutor__quick" role="group" aria-label={t('tutor.quick.region')} data-testid="quick-actions">
      {actions.map((id) => {
        const I = ICON[id];
        const off = NEEDS_AI[id] && (busy || aiOff);
        return (
          <button key={id} type="button" className="u-tutor__chip" data-action={id} onClick={() => onAction(id)} disabled={off} title={NEEDS_AI[id] && aiOff ? aiOffTitle : undefined}>
            <I size={14} aria-hidden="true" /> {t(`tutor.quick.${id}`)}
          </button>
        );
      })}
    </div>
  );
});
