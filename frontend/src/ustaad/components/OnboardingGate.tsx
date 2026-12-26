import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Monogram } from '../design/brand/Monogram';
import { useUstaadT } from '../i18n/useUstaadT';
import { useProgressSnapshot } from '../hooks/useProgress';
import type { ProgressDoc } from '../services/storage/types';
import './OnboardingGate.css';

/**
 * A learner counts as onboarded when onboarding was finished or skipped. Progress that already
 * exists (for example migrated from `ustaad-progress-v1`) also counts, so returning learners are
 * not sent through setup.
 */
export function isOnboarded(doc: Pick<ProgressDoc, 'onboardedAt' | 'events'>): boolean {
  return Boolean(doc.onboardedAt) || doc.events.length > 0;
}

/**
 * First-run gate for `/`. Until progress has loaded it shows a branded loading screen that covers
 * the page (so neither the dashboard nor the shell flashes), then redirects to `/onboarding` when
 * the learner has not been onboarded.
 */
export function OnboardingGate({ children }: { children?: ReactNode }) {
  const { t } = useUstaadT();
  const { doc, loading } = useProgressSnapshot();
  if (loading) {
    return (
      <div className="u-root u-gate" role="status" aria-label={t('common.loading')}>
        <Monogram size={56} />
      </div>
    );
  }
  if (!isOnboarded(doc)) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

export default OnboardingGate;
