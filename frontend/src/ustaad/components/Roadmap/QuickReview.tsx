import { useState } from 'react';
import { ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LessonV2 } from '../../core/types';
import { grade } from '../../core/quizGrader';
import { Button, Dialog } from '../../design/components';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { QUIZZES } from '../../lessons/quizzes';
import { localizeQuiz } from '../../lessons/localizeQuiz';
import { QuizCard } from '../Quiz/QuizCard';

interface QuickReviewProps {
  progress: ProgressView;
  lessons: readonly LessonV2[];
  moduleNumber: number;
  resumeTo?: string;
}

export function QuickReview({ progress, lessons, moduleNumber, resumeTo }: QuickReviewProps) {
  const { t, lng } = useUstaadT();
  const [round, setRound] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState('');
  const [missed, setMissed] = useState(false);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const available = lessons.filter(lesson => progress.lessonState(lesson) === 'completed').map(l => l.id).filter(id => {
    const quiz = QUIZZES[id]?.quiz;
    return quiz?.options?.length && !quiz.questions && typeof quiz.answer === 'string';
  });
  if (!available.length) return null;
  const id = round[index];
  const quiz = id ? localizeQuiz(id, QUIZZES[id].quiz, lng) : null;
  function resetQuestion() {
    setAnswer('');
    setMissed(false);
    setCorrect(null);
  }
  function start() {
    const pool = [...available];
    const selected: string[] = [];
    while (pool.length && selected.length < 5) {
      selected.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
    }
    setRound(selected);
    setIndex(0);
    setScore(0);
    resetQuestion();
  }
  function submit() {
    if (!quiz || !answer || correct) return;
    const passed = grade(quiz, answer).correct;
    if (passed && !missed) setScore(score + 1);
    if (!passed) setMissed(true);
    setCorrect(passed);
  }
  const close = () => setRound([]);
  return (
    <>
      <Button className="u-mc__review" onClick={start} leadingIcon={<ListChecks size={16} aria-hidden="true" />}
        aria-label={t('quickReview.title') + ' - ' + t('path.mod.label', { n: moduleNumber })}>
        {t('quickReview.title')}
      </Button>
      <Dialog open={round.length > 0} title={t('path.mod.label', { n: moduleNumber }) + ' - ' + t(quiz ? 'quickReview.title' : 'quickReview.done')} onClose={close}
        description={quiz ? t('quickReview.question', { n: index + 1, total: round.length }) + ' / ' + t('quickReview.hint') : undefined}
        footer={quiz ? correct && <Button variant="primary" onClick={() => {
          resetQuestion();
          setIndex(index + 1);
        }}>{t('common.next')}</Button> : <>
          <Button onClick={close}>{t('common.close')}</Button>
          {resumeTo && <Link to={resumeTo} className="uc uc-btn uc-btn--primary">{t('path.mod.continue')}</Link>}
        </>}>
        {quiz ? <QuizCard key={id} quiz={quiz} value={answer} onChange={value => {
          setAnswer(value);
          setCorrect(null);
        }} onSubmit={submit} result={correct === null ? null : { correct }} showSubmit={!correct}
          feedback={correct !== null && <div className="u-review-feedback" role="status">
            {correct ? quiz.explanation : quiz.retryHint || quiz.explanation}
          </div>} /> : <p role="status">{t('quickReview.score', { score, total: round.length })}</p>}
      </Dialog>
    </>
  );
}
