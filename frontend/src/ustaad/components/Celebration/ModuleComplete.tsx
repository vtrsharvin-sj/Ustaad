// Module and course milestones (task 13.9), as a restrained dialog. It opens only when the learner
// reaches the topic-complete screen of a topic that NEWLY unlocked a module or finished one, so it
// never appears on a reload, a review or a topic that earned nothing new.
//   unlocked  names Module N+1 with its title and objectives
//   complete  the last topic of a module is done (may also unlock the next one)
//   course    all topics are done; links to /certificate only when that route exists
import { ArrowRight, Award } from 'lucide-react';
import { firstTopicOfModule } from '../../core/celebration';
import { Illustration } from '../../design/illustrations';
import { Button } from '../../design/components/Button';
import { Dialog } from '../../design/components/Dialog';
import { useSafeNavigate, useTopicCompletion } from '../../hooks/useTopicCompletion';
import { useLessonSession } from '../../hooks/useLessonSession';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LESSONS } from '../../lessons';
import { getModule } from '../../lessons/modules';
import { CERTIFICATE_ROUTE } from '../../services/appRoutes';
import { topicCompletion } from '../../services/topicCompletionLive';
import type { TopicCompletion } from '../../services/topicCompletion';
import './celebration.css';

export type MilestoneKind = 'course' | 'unlocked' | 'complete';

export function milestoneKind(c: Pick<TopicCompletion, 'courseCompleted' | 'levelsUnlocked' | 'moduleCompleted'>): MilestoneKind | null {
  if (c.courseCompleted) return 'course';
  if (c.levelsUnlocked.length > 0) return 'unlocked';
  if (c.moduleCompleted !== null) return 'complete';
  return null;
}

export interface ModuleCompleteViewProps {
  completion: TopicCompletion;
  onClose(): void;
  onStart(topicId: string): void;
  onCertificate(): void;
  onModuleCertificate?(): void;
  /** Route of the certificate page, or null while it does not exist. */
  certificateRoute: string | null;
}

export function ModuleCompleteView({ completion: c, onClose, onStart, onCertificate, onModuleCertificate, certificateRoute }: ModuleCompleteViewProps) {
  const { t } = useUstaadT();
  const kind = milestoneKind(c);
  if (!kind) return null;
  // The module the dialog is about: the one just unlocked, otherwise the one just finished.
  const unlockedModule = c.levelsUnlocked.length > 0 ? Math.min(...c.levelsUnlocked) : null;
  const finishedModule = c.moduleCompleted;
  const focus = kind === 'unlocked' ? unlockedModule! : kind === 'complete' ? finishedModule! : (finishedModule ?? 5);
  const info = getModule(focus);
  const target = unlockedModule !== null ? firstTopicOfModule(LESSONS, unlockedModule) : null;
  const objectives = unlockedModule !== null ? Array.from({ length: getModule(unlockedModule)?.objectiveCount ?? 0 }, (_, i) => t(`module.${unlockedModule}.objectives.${i}`)) : [];
  const title =
    kind === 'course'
      ? t('complete.module.courseTitle')
      : kind === 'unlocked'
        ? t('complete.module.unlockedTitle', { n: unlockedModule })
        : t('complete.module.completeTitle', { n: finishedModule });
  const total = finishedModule !== null ? LESSONS.filter((l) => l.level === finishedModule).length : 0;
  const canCertificate = (kind === 'course' || finishedModule !== null) && certificateRoute !== null;

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} data-testid="module-complete-close">{t('complete.module.close')}</Button>
      {canCertificate && kind === 'course' ? (
        <Button variant="primary" onClick={onCertificate} trailingIcon={<ArrowRight size={16} />} data-testid="module-complete-certificate">
          {t('complete.module.certificate')}
        </Button>
      ) : target ? (
        <Button variant="primary" onClick={() => onStart(target.id)} trailingIcon={<ArrowRight size={16} />} data-testid="module-complete-start">
          {t('complete.module.start', { n: unlockedModule })}
        </Button>
      ) : null}
      {canCertificate && finishedModule !== null && onModuleCertificate && kind === 'course' && (
        <Button onClick={onModuleCertificate} data-testid="final-module-certificate">
          {t('moduleCertificate', { n: finishedModule })}
        </Button>
      )}
      {canCertificate && kind !== 'course' && (
        <Button variant="primary" onClick={onCertificate} data-testid="module-complete-certificate">
          {t('moduleCertificate', { n: finishedModule })}
        </Button>
      )}
    </>
  );

  return (
    <Dialog open onClose={onClose} title={title} footer={footer} size="md">
      <div className="u-module-finish" data-testid="module-complete" data-kind={kind} data-unlocked={unlockedModule ?? ''} data-completed={finishedModule ?? ''}>
        <div className="u-module-finish__art" aria-hidden="true">
          {info ? <Illustration id={info.illustration} size={88} /> : <Award size={48} />}
        </div>
        <div className="u-module-finish__body">
          {kind === 'course' && <p className="u-module-finish__lead">{t('complete.module.courseBody', { total: LESSONS.length })}</p>}
          {finishedModule !== null && kind !== 'course' && (
            <p className="u-module-finish__lead">{t('complete.module.completeBody', { n: finishedModule, total, title: t(`levels.${finishedModule}`) })}</p>
          )}
          {unlockedModule !== null && (
            <>
              <p className="u-module-finish__lead">{t('complete.module.unlockedBody', { n: unlockedModule, title: t(`levels.${unlockedModule}`) })}</p>
              {objectives.length > 0 && (
                <>
                  <h3 className="u-module-finish__h">{t('complete.module.objectives', { n: unlockedModule })}</h3>
                  <ul className="u-module-finish__list" data-testid="module-complete-objectives">
                    {objectives.map((o, i) => <li key={i}>{o}</li>)}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** Connected dialog. Mount once, next to the topic-complete screen. */
export function ModuleComplete() {
  const state = useTopicCompletion();
  const session = useLessonSession();
  const navigate = useSafeNavigate();
  const c = state.completion;
  // Only at the end of the topic the completion belongs to, never mid-lesson or after a restart.
  if (!c || !c.dialogPending || !session.finished || session.lesson?.id !== c.lessonId) return null;
  return (
    <ModuleCompleteView
      completion={c}
      certificateRoute={CERTIFICATE_ROUTE}
      onClose={() => topicCompletion.dismissDialog()}
      onStart={(id) => { topicCompletion.dismissDialog(); navigate(`/learn/${id}`); }}
      onModuleCertificate={() => {
        topicCompletion.dismissDialog();
        navigate(`/certificate?module=${c.moduleCompleted}`);
      }}
      onCertificate={() => {
        topicCompletion.dismissDialog();
        if (CERTIFICATE_ROUTE) navigate(c.courseCompleted || c.moduleCompleted === null
          ? CERTIFICATE_ROUTE : `${CERTIFICATE_ROUTE}?module=${c.moduleCompleted}`);
      }}
    />
  );
}
