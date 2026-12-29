import { lazy } from 'react';

// Route components are lazy so the Ustaad home does not pull in the editor or simulator.
export const Home = lazy(() => import('./Home').then((m) => ({ default: m.Home })));
export const Dashboard = lazy(() => import('./Dashboard').then((m) => ({ default: m.Dashboard })));
export const LearningPath = lazy(() =>
  import('./LearningPath').then((m) => ({ default: m.LearningPath })),
);
export const Achievements = lazy(() =>
  import('./Achievements').then((m) => ({ default: m.Achievements })),
);
export const Certificate = lazy(() =>
  import('./Certificate').then((m) => ({ default: m.Certificate })),
);
export const Projects = lazy(() => import('./Projects').then((m) => ({ default: m.Projects })));
export const ProjectWorkspace = lazy(() =>
  import('./ProjectWorkspace').then((m) => ({ default: m.ProjectWorkspace })),
);
export const Playground = lazy(() => import('./Playground').then((m) => ({ default: m.Playground })));
export const ConceptLab = lazy(() => import('./ConceptLab').then((m) => ({ default: m.ConceptLab })));
export const Settings = lazy(() => import('./Settings').then((m) => ({ default: m.Settings })));
export const About = lazy(() => import('./About').then((m) => ({ default: m.About })));
export const NotFound = lazy(() => import('./NotFound').then((m) => ({ default: m.NotFound })));
export const LessonWorkspace = lazy(() =>
  import('./LessonWorkspace').then((m) => ({ default: m.LessonWorkspace })),
);

/**
 * Ustaad route table. Only routes with real content are registered in App.tsx today.
 * Wire the rest when their page exists (design.md, Routing and navigation):
 *
 *   /onboarding            Onboarding        (Phase 2, task 5.9)   '/' redirects here on first run
 *   /learn                 LearningPath      (Phase 2, task 5.12)
 *   /learn/:lessonId       LessonWorkspace   (Phase 3, task 7.7)
 *   /projects              Projects          (Phase 7, task 15.1)
 *   /projects/:projectId   ProjectWorkspace  (Phase 7, task 15.3)
 *   /playground            Playground        (Phase 7, task 15.7)
 *   /achievements          Achievements      (Phase 6, task 13.10)
 *   /settings              Settings          (Phase 7, task 15.8)
 *   /certificate           Certificate       (Phase 6, task 13.11)
 */
export const USTAAD_ROUTES: { path: string; element: 'Home' | 'LearningPath' | 'About' | 'LessonWorkspace' }[] = [
  { path: '/', element: 'Home' },
  { path: 'learn', element: 'LearningPath' },
  { path: 'about', element: 'About' },
  { path: 'learn/:lessonId', element: 'LessonWorkspace' },
];
