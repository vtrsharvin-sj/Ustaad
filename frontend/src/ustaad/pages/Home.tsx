import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Link, useNavigate } from 'react-router-dom';
import { getLesson } from '../lessons';
import { useUstaadT } from '../i18n/useUstaadT';
import { learningSimulatorPath } from '../services/learningSimulator';

/**
 * Temporary Ustaad home. The Dashboard (Phase 2) replaces it. It only offers actions that
 * work today: open the editor, or start topic 1 in the lesson workspace. Renders inside the AppShell.
 */
export function Home() {
  const navigate = useNavigate();
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.dashboard'));
  const lesson = getLesson('l1');
  const start = () => {
    if (!lesson) return;
    navigate(`/learn/${lesson.id}`);
  };
  return (
    <div className="u-page">
      <h1>{t('home.title')}</h1>
      <p className="u-page__lead">{t('home.body')}</p>
      <div className="u-page__actions">
        {lesson && (
          <button type="button" onClick={start} className="uc uc-btn uc-btn--primary uc-btn--lg">
            {t('dashboard.startLesson1')}
          </button>
        )}
        <Link to={learningSimulatorPath()} className="uc uc-btn uc-btn--secondary uc-btn--lg">
          {t('home.openEditor')}
        </Link>
      </div>
    </div>
  );
}
