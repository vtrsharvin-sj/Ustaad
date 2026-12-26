import { Link, useNavigate } from 'react-router-dom';
import { getLesson } from '../lessons';
import { useUstaadT } from '../i18n/useUstaadT';
import { startLesson } from '../services/lessonSession';

/**
 * Temporary Ustaad home. The Dashboard (Phase 2) replaces it. It only offers actions that
 * work today: open the editor, or start lesson 1 in it. Renders inside the AppShell.
 */
export function Home() {
  const navigate = useNavigate();
  const { t } = useUstaadT();
  const lesson = getLesson('l1');
  const start = () => {
    if (!lesson) return;
    navigate('/editor');
    void startLesson(lesson);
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
        <Link to="/editor" className="uc uc-btn uc-btn--secondary uc-btn--lg">
          {t('home.openEditor')}
        </Link>
      </div>
    </div>
  );
}
