import { lazy } from 'react';

/** Lazy so the dashboard and editor bundles do not carry the onboarding screens. */
export const Onboarding = lazy(() => import('./Onboarding').then((m) => ({ default: m.Onboarding })));
