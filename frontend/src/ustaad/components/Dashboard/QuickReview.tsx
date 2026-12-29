import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { grade } from '../../core/quizGrader';
import { Button, Dialog } from '../../design/components';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { QUIZZES } from '../../lessons/quizzes';
import { localizeQuiz } from '../../lessons/localizeQuiz';
import { QuizCard } from '../Quiz/QuizCard';

export function QuickReview({ progress }: { progress: ProgressView }) {
  const { t, lng } = useUstaadT();
  const [round, setRound] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState('');
  const [missed, setMissed] = useState(false);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const available = [...progress.completed].filter(id => {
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
    <section className="u-review">
      <div><h2>{t('quickReview.title')}</h2><p>{t('quickReview.hint')}</p></div>
      <Button onClick={start} leadingIcon={<RotateCcw size={16} aria-hidden="true" />}>{t('quickReview.start')}</Button>
      <Dialog open={round.length > 0} title={t(quiz ? 'quickReview.title' : 'quickReview.done')} onClose={close}
        description={quiz ? t('quickReview.question', { n: index + 1, total: round.length }) : undefined}
        footer={quiz ? correct && <Button variant="primary" onClick={() => {
          resetQuestion();
          setIndex(index + 1);
        }}>{t('common.next')}</Button> : <Button onClick={close}>{t('common.close')}</Button>}>
        {quiz ? <QuizCard key={id} quiz={quiz} value={answer} onChange={value => {
          setAnswer(value);
          setCorrect(null);
        }} onSubmit={submit} result={correct === null ? null : { correct }} showSubmit={!correct}
          feedback={correct !== null && <div className="u-review-feedback" role="status">
            {correct ? quiz.explanation : quiz.retryHint || quiz.explanation}
          </div>} /> : <p role="status">{t('quickReview.score', { score, total: round.length })}</p>}
      </Dialog>
    </section>
  );
}
