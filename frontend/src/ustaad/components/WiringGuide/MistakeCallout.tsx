// Mistake callouts for the open wire step (task 9.9; requirement 13.5). One sentence per mistake, with an icon
// and a label so the meaning never depends on colour. The announcement to screen readers is made by the
// Checklist's live region (debounced), not here, so a callout never shouts on every wire.
import { AlertTriangle, Info } from 'lucide-react';
import type { Mistake } from '../../core/circuitValidator';
import type { CircuitSpec, LessonV2 } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import { describeMistake } from './feedback';
import './Checklist.css';

export const MAX_CALLOUTS = 3;

export interface MistakeCalloutProps {
  lesson: LessonV2;
  spec: CircuitSpec;
  mistakes: readonly Mistake[];
}

export function MistakeCallout({ lesson, spec, mistakes }: MistakeCalloutProps) {
  const { t } = useUstaadT();
  if (mistakes.length === 0) return null;
  const shown = mistakes.slice(0, MAX_CALLOUTS);
  return (
    <ul className="u-wf-mistakes" data-testid="wiring-mistakes" aria-label={t('wiringGuide.mistake.region')}>
      {shown.map((m, i) => {
        const soft = m.kind === 'disconnected';
        const Icon = soft ? Info : AlertTriangle;
        return (
          <li
            key={`${m.kind}:${m.componentId}:${m.actual ?? ''}:${i}`}
            className={`u-wf-mistake${soft ? ' u-wf-mistake--soft' : ''}`}
            data-testid={`mistake-${m.kind}`}
          >
            <Icon className="u-wf-mistake__icon" size={18} aria-hidden="true" />
            <span>
              <strong className="u-wf-mistake__label">{t(soft ? 'wiringGuide.mistake.noteLabel' : 'wiringGuide.mistake.label')}</strong>{' '}
              {describeMistake(t, lesson, spec, m)}
            </span>
          </li>
        );
      })}
      {mistakes.length > shown.length && (
        <li className="u-wf-mistakes__more">{t('wiringGuide.mistake.more', { count: mistakes.length - shown.length })}</li>
      )}
    </ul>
  );
}
