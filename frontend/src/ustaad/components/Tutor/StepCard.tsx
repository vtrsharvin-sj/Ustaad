// The current step: kind badge and heading, structured explanation, the topic illustration for theory,
// narration, then whatever the step type needs (wiring difficulty and checklist, hints, quiz answer).
// The step's main button (Got it, Check my circuit, ...) is not here: it lives in StepActions, pinned below.
import { memo, type ReactNode } from 'react';
import { BookOpen, CircleHelp, Code, Play, Plug } from 'lucide-react';
import type { LessonV2, StepType } from '../../core/types';
import type { TopicKind } from '../../core/layout';
import { Illustration } from '../../design/illustrations';
import { NarrationControls } from './NarrationControls';
import { TranslationNotice } from './TranslationNotice';
import { HintCard } from './HintCard';
import { DifficultySelect } from '../WiringGuide/DifficultySelect';
import { Checklist } from '../WiringGuide/Checklist';
import { CircuitComplete } from '../Celebration/CircuitComplete';
import { StructuredText } from './StructuredText';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { TranslationStatus } from '../../hooks/useStepTranslation';
import type { Lang } from '../../hooks/tutorTypes';

const KIND_ICON: Record<StepType, typeof BookOpen> = { explain: BookOpen, wire: Plug, code: Code, run: Play, quiz: CircleHelp };

export interface StepCardProps {
  lesson: LessonV2;
  step: number;
  heading: string;
  content: string;
  translation: { status: TranslationStatus; error?: string; retry: () => void };
  lang: Lang;
  narrationId: string;
  topicKind: TopicKind;
  /** Wider layout: the workspace's tutor column (bigger illustration). */
  fill?: boolean;
  stepDone: boolean;
  sessionReady: boolean;
  /** The quiz answer box, when this is an unanswered quiz step. */
  quizSlot?: ReactNode;
  /** The question actually shown by the quiz control. */
  quizPrompt?: string;
}

export const StepCard = memo(function StepCard(p: StepCardProps) {
  const { t } = useUstaadT();
  const cur = p.lesson.steps[p.step];
  if (!cur) return null;
  const Icon = KIND_ICON[cur.type];
  return (
    <article className="ustaad-step-card u-tutor__card" data-step-type={cur.type} data-testid="step-card" aria-labelledby="u-tutor-step-heading">
      {cur.type === 'explain' && p.topicKind === 'theory' && (
        <div className="ustaad-step-illustration" data-testid="step-illustration">
          <Illustration id={p.lesson.illustration} size={p.fill ? 120 : 96} />
        </div>
      )}
      <div className="ustaad-step-head u-tutor__cardhead">
        <span className="ustaad-step-badge u-tutor__badge">
          <Icon size={14} aria-hidden="true" /> {t(`tutor.stepKind.${cur.type}`)}
        </span>
        <h2 id="u-tutor-step-heading" className="ustaad-step-heading u-tutor__heading">{p.heading}</h2>
      </div>
      <TranslationNotice status={p.translation.status} error={p.translation.error} onRetry={p.translation.retry} />
      {/* QuizCard and AssessmentRunner render the authored question and its controls.
          The legacy step body can contain a different question and input instructions. */}
      {cur.type !== 'quiz' && <StructuredText text={p.content} />}
      {p.quizSlot}

      <div className="ustaad-step-tools">
        <NarrationControls text={`${p.heading}. ${cur.type === 'quiz' ? p.quizPrompt ?? '' : p.content}`} lang={p.lang} id={p.narrationId} />
      </div>

      {cur.type === 'wire' && <DifficultySelect lesson={p.lesson} step={p.step} />}
      {cur.type === 'wire' && <Checklist lesson={p.lesson} step={p.step} showCheck={false} />}
      {cur.type === 'wire' && <CircuitComplete lessonId={p.lesson.id} step={p.step} />}
      <HintCard lesson={p.lesson} step={p.step} done={p.stepDone} disabled={!p.sessionReady} />

      {p.stepDone && (
        <div className="ustaad-step-complete u-tutor__complete" data-testid="step-complete" role="status">
          {t('lesson.stepComplete')}
        </div>
      )}
    </article>
  );
});
