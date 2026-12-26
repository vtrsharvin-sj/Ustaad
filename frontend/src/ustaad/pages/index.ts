import { lazy } from 'react';

// Route components are lazy so the Ustaad home does not pull in the editor or simulator.
export const Home = lazy(() => import('./Home').then((m) => ({ default: m.Home })));
export const Dashboard = lazy(() => import('./Dashboard').then((m) => ({ default: m.Dashboard })));
export const LearningPath = lazy(() =>
  import('./LearningPath').then((m) => ({ default: m.LearningPath })),
);
export const About = lazy(() => import('./About').then((m) => ({ default: m.About })));
export const NotFound = lazy(() => import('./NotFound').then((m) => ({ default: m.NotFound })));
export const LessonRedirect = lazy(() =>
  import('./LessonRedirect').then((m) => ({ default: m.LessonRedirect })),
);

/**
 * Ustaad route table. Only routes with real content are registered in App.tsx today.
 * Wire the rest when their page exists (design.md, Routing and navigation):
 *
 *   /onboarding            Onboarding        (Phase 2, task 5.9)   '/' redirects here on first run
 *   /learn                 LearningPath      (Phase 2, task 5.12)
 *   /learn/:lessonId       LessonWorkspace   (Phase 3, task 7.7)   LessonRedirect until then
 *   /projects              Projects          (Phase 7, task 15.1)
 *   /projects/:projectId   ProjectWorkspace  (Phase 7, task 15.3)
 *   /playground            Playground        (Phase 7, task 15.7)
 *   /achievements          Achievements      (Phase 6, task 13.10)
 *   /settings              Settings          (Phase 7, task 15.8)
 *   /certificate           Certificate       (Phase 6, task 13.11)
 */
export const USTAAD_ROUTES: { path: string; element: 'Home' | 'LearningPath' | 'About' | 'LessonRedirect' }[] = [
  { path: '/', element: 'Home' },
  { path: 'learn', element: 'LearningPath' },
  { path: 'about', element: 'About' },
  { path: 'learn/:lessonId', element: 'LessonRedirect' },
];
