import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Printer } from 'lucide-react';
import { SKILL_IDS, certificateEligibility } from '../core/gamification';
import { Logo } from '../design/brand/Logo';
import { Button, Card, ErrorCard, ProgressBar, Skeleton } from '../design/components';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useProgress, type ProgressView } from '../hooks/useProgress';
import { useUstaadT } from '../i18n/useUstaadT';
import { LESSONS } from '../lessons';
import { MODULES } from '../lessons/modules';
import { progressStore } from '../services/progressStore';
import { useAccountProfile } from '../components/AuthRoot';
import './Certificate.css';
import './certificate.print.css';

/** /certificate: printable course-completion certificate, built only from real progress. */
export function Certificate() {
  const { t } = useUstaadT();
  useDocumentTitle(t('certPage.pageTitle'));
  return <CertificateView progress={useProgress()} />;
}

function formatDate(iso: string, lng: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lng, { dateStyle: 'long' }).format(d);
}

/** The page for a given progress view. Split out so tests can render each state. */
export function CertificateView({ progress }: { progress: ProgressView }) {
  const { t, lng } = useUstaadT();
  const account = useAccountProfile();
  const [params] = useSearchParams();
  const requested = params.get('module');
  const module = MODULES.find(m => String(m.number) === requested);
  const { doc } = progress;
  const cert = useMemo(() => certificateEligibility(
    doc, module ? LESSONS.filter(l => l.level === module.number) : LESSONS,
  ), [doc, module]);
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);

  if (progress.loading) {
    return (
      <div className="u-certpage" role="status" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={320} />
      </div>
    );
  }
  if (progress.error) {
    return (
      <div className="u-certpage">
        <ErrorCard title={t('dashboard.errorTitle')} message={progress.error} onRetry={() => void progressStore.retry()} />
      </div>
    );
  }

  if (!cert.eligible || (requested !== null && !module)) {
    return (
      <div className="u-certpage">
        <Card className="u-certpage__notready" data-testid="cert-not-ready">
          <h1 className="u-certpage__h1">{t('certPage.notReadyTitle')}</h1>
          <p className="u-certpage__muted">{t('achPage.certRemaining', { count: cert.remaining.length })}</p>
          <ProgressBar
            tone="accent"
            size="sm"
            value={cert.completed}
            max={Math.max(cert.total, 1)}
            label={t('achPage.certificate')}
            valueText={t('path.overall', { done: cert.completed, total: cert.total })}
          />
          <Link className="u-certpage__link" to="/learn">{t('certPage.toPath')}</Link>
        </Card>
      </div>
    );
  }

  const name = (account.signedIn ? account.name : doc.profile.displayName)?.trim() ?? '';
  const skills = SKILL_IDS.filter((s) => progress.mastery[s] === 1);

  const saveName = (e: FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (!v) return;
    void progressStore.updateProfile({ displayName: v }).then(() => setSaved(true));
  };

  return (
    <div className="u-certpage">
      <div className="u-certpage__bar u-noprint">
        <h1 className="u-certpage__h1">{t('certPage.title')}</h1>
        <Button variant="primary" disabled={!name} leadingIcon={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>
          {t('certPage.print')}
        </Button>
      </div>
      <p className="u-certpage__muted u-noprint">{t('certPage.pdfHint')}</p>

      {!name && account.signedIn && <Button onClick={account.editProfile}>{t('accountSetup.editProfile')}</Button>}
      {!name && !account.signedIn && (
        <form className="u-certpage__name u-noprint" onSubmit={saveName} data-testid="cert-name-form">
          <label className="u-certpage__label" htmlFor="cert-name">{t('certPage.nameLabel')}</label>
          <div className="u-certpage__name-row">
            <input
              id="cert-name"
              className="u-certpage__input"
              type="text"
              value={draft}
              maxLength={80}
              autoComplete="name"
              aria-describedby="cert-name-hint"
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={!draft.trim()}>{t('certPage.nameSave')}</Button>
          </div>
          <span id="cert-name-hint" className="u-certpage__muted">{t('certPage.nameHint')}</span>
        </form>
      )}
      {saved && name && <p className="u-certpage__muted u-noprint" role="status">{t('certPage.nameSaved')}</p>}

      <article className="u-cert" data-testid="certificate" aria-label={t('certPage.title')}>
        <svg className="u-cert__corner u-cert__corner--tl" viewBox="0 0 120 100" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M0 15H50L78 43H112M0 32H35L65 62H92M0 51H20L48 79H70" />
            <circle cx="112" cy="43" r="4" /><circle cx="92" cy="62" r="4" /><circle cx="70" cy="79" r="4" />
          </g>
        </svg>
        <svg className="u-cert__corner u-cert__corner--br" viewBox="0 0 120 100" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M0 15H50L78 43H112M0 32H35L65 62H92M0 51H20L48 79H70" />
            <circle cx="112" cy="43" r="4" /><circle cx="92" cy="62" r="4" /><circle cx="70" cy="79" r="4" />
          </g>
        </svg>
        <header className="u-cert__brand">
          <Logo size={44} />
        </header>
        <h2 className="u-cert__title">{t('certPage.title')}</h2>
        <p className="u-cert__lead">{t('certPage.presents')}</p>
        <p
          className={`u-cert__name${name.length > 28 ? ' u-cert__name--long' : ''}${name ? '' : ' u-cert__name--blank'}`}
          data-testid="cert-name"
        >
          {name || '\u00A0'}
        </p>
        <p className="u-cert__lead">
          {module
            ? t('certPage.moduleCompleted', { n: module.number, topics: module.topicIds.length })
            : t('certPage.completed', { modules: MODULES.length, topics: LESSONS.length })}
        </p>
        <p className="u-cert__course">{module ? t(`levels.${module.number}`) : t('certPage.courseTitle')}</p>
        {!module && <p className="u-cert__lead">{t('course.name')}</p>}
        <div className="u-cert__facts">
          {cert.dateKnown && cert.completedAt && (
            <p className="u-cert__fact" data-testid="cert-date">{t('certPage.completedOn', { date: formatDate(cert.completedAt, lng) })}</p>
          )}
          <p className="u-cert__fact">
            {t('certPage.xp')}: <strong data-testid="cert-xp">{progress.xp}</strong>
          </p>
        </div>
        {!cert.dateKnown && <p className="u-cert__note" data-testid="cert-date-unknown">{t('certPage.dateUnknown')}</p>}
        {skills.length > 0 && (
          <section className="u-cert__skills" aria-label={t('certPage.skills')}>
            <h3 className="u-cert__skills-title">{t('certPage.skills')}</h3>
            <ul className="u-cert__chips" role="list" data-testid="cert-skills">
              {skills.map((s) => <li key={s} className="u-cert__chip">{t(`skills.${s}`)}</li>)}
            </ul>
          </section>
        )}
        <footer className="u-cert__footer">{t('certPage.footer')}</footer>
        <div className="u-cert__seal" aria-hidden="true"><Award size={28} /></div>
      </article>
    </div>
  );
}

export default Certificate;
