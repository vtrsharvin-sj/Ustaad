// Wiring difficulty selector for the open wire step (task 9.14; requirements 13.12 to 13.16).
//
// Guided, Practice or Challenge for this topic. The choice is kept for the browser session and changes only what
// help is shown: it never touches the simulator, so the learner's wires, parts, code and the current hint level
// stay as they are. "Use as my default" saves the mode as the learner's default (prefs.wiringDifficulty).
// Module assessment topics are fixed to Challenge and say so.
import { Lock } from 'lucide-react';
import { WIRING_DIFFICULTIES, type WiringDifficulty } from '../../core/guidance';
import type { LessonV2 } from '../../core/types';
import { SegmentedControl } from '../../design/components';
import { usePrefs } from '../../hooks/usePrefs';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getStepCircuit } from '../../lessons/circuits';
import { setOverride, useWiringDifficulty } from '../../services/wiringGuidance';
import './DifficultySelect.css';

export function DifficultySelect({ lesson, step }: { lesson: LessonV2; step: number }) {
  const { t } = useUstaadT();
  const st = useWiringDifficulty(lesson.id, step);
  const [, setPrefs] = usePrefs();
  if (lesson.steps[step]?.type !== 'wire' || getStepCircuit(lesson.id, step)?.mode !== 'build') return null;

  const options = WIRING_DIFFICULTIES.map((d) => ({
    value: d,
    label: t(`wiringMode.${d}`),
    disabled: st.forced && d !== 'challenge',
  }));
  const canSaveDefault = !st.forced && st.difficulty !== st.preferred;

  return (
    <div className="u-wm" data-testid="difficulty-select" data-mode={st.difficulty} data-forced={st.forced || undefined}>
      <div className="u-wm__label">{t('wiringMode.label')}</div>
      <SegmentedControl<WiringDifficulty>
        options={options}
        value={st.difficulty}
        onChange={st.set}
        label={t('wiringMode.label')}
        block
      />
      <p className="u-wm__desc" data-testid="difficulty-desc">
        {t(`wiringMode.${st.difficulty}Desc`)}
      </p>
      {st.forced && (
        <p className="u-wm__forced" data-testid="difficulty-forced">
          <Lock size={14} aria-hidden="true" /> {t('wiringMode.forced')}
        </p>
      )}
      {canSaveDefault && (
        <button
          type="button"
          className="ustaad-chip-btn u-wm__default"
          data-testid="difficulty-default"
          onClick={() => {
            setPrefs({ wiringDifficulty: st.difficulty });
            setOverride(lesson.id, null);
          }}
        >
          {t('wiringMode.setDefault')}
        </button>
      )}
    </div>
  );
}
