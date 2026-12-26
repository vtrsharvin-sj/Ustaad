import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell/AppShell';
import { getLesson } from '../lessons';
import { startLesson } from '../services/lessonSession';
import { NotFound } from './NotFound';

/**
 * /learn/:lessonId. Until the lesson workspace route exists (Phase 3), this opens the editor
 * and starts the lesson there. `?step=n` selects the starting step. An unknown lesson id shows
 * NotFound inside the shell.
 */
export function LessonRedirect() {
  const { lessonId = '' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const lesson = getLesson(lessonId);
  const stepParam = Number(search.get('step'));
  const step = Number.isInteger(stepParam) && stepParam > 0 ? stepParam : 0;

  useEffect(() => {
    if (!lesson) return;
    navigate('/editor', { replace: true });
    void startLesson(lesson, step);
  }, [lesson, step, navigate]);

  return lesson ? null : (
    <AppShell>
      <NotFound />
    </AppShell>
  );
}
