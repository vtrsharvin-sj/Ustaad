import { Dialog } from '../../design/components/Dialog';
import { Button } from '../../design/components/Button';
import { Kbd } from '../../design/components/Kbd';
import { classifyTopic } from '../../core/layout';
import { estimateMinutes } from '../../core/duration';
import type { LessonV2 } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import { localizeLesson } from '../../lessons/localize';
import { moduleOfTopic } from '../../lessons/modules';
import { activityAt } from './activity';

export interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
  lesson: LessonV2 | null;
  step: number;
}

const SHORTCUTS: { keys: string[]; labelKey: string }[] = [
  { keys: ['R'], labelKey: 'scRotate' },
  { keys: ['Delete'], labelKey: 'scDelete' },
  { keys: ['Esc'], labelKey: 'scCancel' },
  { keys: ['Ctrl', 'C', '/', 'Ctrl', 'V'], labelKey: 'scCopy' },
  { keys: ['↑', '↓'], labelKey: 'scMenu' },
  { keys: ['Esc'], labelKey: 'scClose' },
];

/** Help for the open topic (what it is, its steps) plus how the workspace and keyboard work. */
export function HelpDialog({ open, onClose, lesson, step }: HelpDialogProps) {
  const { t, lng } = useUstaadT();
  const loc = lesson ? localizeLesson(lesson, lng) : null;
  const mod = lesson ? moduleOfTopic(lesson.id) : undefined;
  const title = loc ? t('workspace.help.title', { title: loc.title }) : t('workspace.helpLabel');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      footer={<Button variant="primary" onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="u-help">
        {lesson && loc && (
          <section aria-labelledby="u-help-about">
            <h3 id="u-help-about" className="u-help__h">{t('workspace.help.about')}</h3>
            <p className="u-help__lead">{loc.tagline}</p>
            <p className="u-help__meta">
              {mod && <span>{t('workspace.help.module', { n: mod.number, title: t(`levels.${mod.number}`) })}</span>}
              <span>{t(`workspace.help.kind.${classifyTopic(lesson)}`)}</span>
              <span>{t('lesson.minutes', { min: estimateMinutes(lesson) })}</span>
              <span>{t('lesson.steps', { count: lesson.steps.length })}</span>
            </p>
            <ol className="u-help__steps">
              {lesson.steps.map((_, i) => (
                <li key={i} aria-current={i === step ? 'step' : undefined} className={i === step ? 'is-current' : undefined}>
                  {t(`workspace.activity.${activityAt(lesson, i)}`)}
                </li>
              ))}
            </ol>
          </section>
        )}
        <section aria-labelledby="u-help-how">
          <h3 id="u-help-how" className="u-help__h">{t('workspace.help.how')}</h3>
          <ul className="u-help__list">
            <li>{t('workspace.help.howRun')}</li>
            <li>{t('workspace.help.howProgress')}</li>
            <li>{t('profile.storedOnDevice')}</li>
          </ul>
        </section>
        <section aria-labelledby="u-help-keys">
          <h3 id="u-help-keys" className="u-help__h">{t('workspace.help.shortcuts')}</h3>
          <dl className="u-help__keys">
            {SHORTCUTS.map((s) => (
              <div key={s.labelKey} className="u-help__key">
                <dt>
                  {s.keys.map((k, i) => (k === '/' ? <span key={i} aria-hidden="true"> / </span> : <Kbd key={i}>{k}</Kbd>))}
                </dt>
                <dd>{t(`workspace.help.${s.labelKey}`)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Dialog>
  );
}
