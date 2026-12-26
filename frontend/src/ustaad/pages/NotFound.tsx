import { Link } from 'react-router-dom';
import { useUstaadT } from '../i18n/useUstaadT';

export function NotFound() {
  const { t } = useUstaadT();
  return (
    <div className="u-page">
      <h1>{t('notFound.title')}</h1>
      <p className="u-page__lead">{t('notFound.body')}</p>
      <div className="u-page__actions">
        <Link to="/" className="uc uc-btn uc-btn--primary">
          {t('notFound.home')}
        </Link>
        <Link to="/editor" className="uc uc-btn uc-btn--secondary">
          {t('nav.openSimulator')}
        </Link>
      </div>
    </div>
  );
}
