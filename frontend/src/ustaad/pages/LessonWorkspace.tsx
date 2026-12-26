import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { UstaadAIPanel } from '../../components/ustaad/UstaadPanel';
import type { WorkspaceMode as EditorWorkspaceMode } from '../../pages/EditorPage';
import { AppShell } from '../components/AppShell/AppShell';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { UstaadProviders } from '../components/UstaadProviders';
import { VelxioI18nScope } from '../components/VelxioI18nScope';
import { BeginnerToolbar } from '../components/Workspace/BeginnerToolbar';
import { ModeSwitch } from '../components/Workspace/ModeSwitch';
import { NextActionHighlight, type HighlightFocus } from '../components/Workspace/NextActionHighlight';
import { PanelControls, WorkspaceLayout } from '../components/Workspace/WorkspaceLayout';
import { WorkspaceTopBar } from '../components/Workspace/WorkspaceTopBar';
import { classifyTopic, initialFocusFor, layoutForTopic } from '../core/layout';
import type { LessonV2 } from '../core/types';
import { Button } from '../design/components/Button';
import { Dialog } from '../design/components/Dialog';
import { useToast } from '../design/components/Toast';
import { useLessonSession } from '../hooks/useLessonSession';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { useTopicAutosave } from '../hooks/useTopicAutosave';
import { useUstaadT } from '../i18n/useUstaadT';
import { getLesson } from '../lessons';
import { lessonSession } from '../services/lessonSession';
import { loadPrefs } from '../services/storage/prefs';
import { NotFound } from './NotFound';
import './LessonWorkspace.css';

// EditorPage pulls in Monaco and the simulator, so it loads only on workspace routes.
const EditorPage = lazy(() => import('../../pages/EditorPage').then((m) => ({ default: m.EditorPage })));

/** Step to open: `?step=n` (0-based) if given, else resume where the learner left this topic, else the first. */
export function resolveStartStep(lesson: Pick<LessonV2, 'id' | 'steps'>, stepParam: string | null): number {
  const last = Math.max(lesson.steps.length - 1, 0);
  if (stepParam !== null && stepParam.trim() !== '') {
    const n = Number(stepParam);
    if (Number.isInteger(n) && n >= 0) return Math.min(n, last);
  }
  const saved = loadPrefs().lastLesson;
  if (saved && saved.id === lesson.id && Number.isInteger(saved.step) && saved.step >= 0) {
    return Math.min(saved.step, last);
  }
  return 0;
}

function WorkspaceSkeleton({ header }: { header: React.ReactNode }) {
  const { t } = useUstaadT();
  return (
    <div className="app" data-workspace-mode="loading" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {header}
      <div role="status" aria-label={t('workspace.loading')} className="u-lw__skeleton" />
    </div>
  );
}

export function ResetTopicDialog({ open, busy, onCancel, onConfirm }: { open: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useUstaadT();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={t('workspace.reset.title')}
      description={t('workspace.reset.body')}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {t('workspace.reset.cancel')}
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={busy} data-testid="reset-topic-confirm">
            {t('workspace.reset.confirm')}
          </Button>
        </>
      }
    />
  );
}

function Workspace({ lesson }: { lesson: LessonV2 }) {
  const { t } = useUstaadT();
  const toast = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const session = useLessonSession();
  const [mode] = useWorkspaceMode('lesson');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const viewport = phone ? 'mobile' : desktop ? 'desktop' : 'tablet';

  useTopicAutosave();

  // Latest ?step= for the start effect, which runs only when the topic changes.
  const stepParamValue = search.get('step');
  const stepParam = useRef(stepParamValue);
  useEffect(() => {
    stepParam.current = stepParamValue;
  }, [stepParamValue]);
  const started = useRef<{ startId: number } | null>(null);
  const skipStart = useRef<string | null>(null);

  // Start the topic. A reload resumes: the saved workspace and step come back through the session.
  useEffect(() => {
    if (skipStart.current === lesson.id) {
      skipStart.current = null;
      return;
    }
    void lessonSession.start(lesson.id, resolveStartStep(lesson, stepParam.current));
    started.current = { startId: lessonSession.getSnapshot().startId };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a different topic restarts it
  }, [lesson.id]);

  // Leaving the page stops narration and cancels in-flight AI requests.
  useEffect(() => () => lessonSession.interrupt(), []);

  // Keep the address in step with the session: ?step=n follows the step, and the route follows a topic
  // started from inside the tutor ("next topic"). Reads the live snapshot, not render-time values.
  useEffect(() => {
    const snap = lessonSession.getSnapshot();
    if (!started.current || !snap.lesson || snap.status === 'idle') return;
    if (snap.lesson.id !== lesson.id) {
      if (snap.startId !== started.current.startId) {
        started.current = { startId: snap.startId };
        skipStart.current = snap.lesson.id;
        navigate(`/learn/${snap.lesson.id}?step=${Math.min(snap.step, snap.lesson.steps.length - 1)}`, { replace: true });
      }
      return;
    }
    const want = String(Math.min(snap.step, Math.max(snap.lesson.steps.length - 1, 0)));
    if (search.get('step') !== want) setSearch({ step: want }, { replace: true });
  }, [session.lesson?.id, session.step, session.startId, session.status, lesson.id, navigate, search, setSearch]);

  const shown = session.lesson && session.lesson.id === lesson.id ? session.lesson : lesson;
  const stepIndex = Math.min(session.step, Math.max(shown.steps.length - 1, 0));
  const stepType = shown.steps[stepIndex]?.type;
  const topicKind = useMemo(() => classifyTopic(shown), [shown]);
  const layout = stepType ? layoutForTopic(topicKind, stepType, mode, viewport) : null;
  const untouched = session.step === 0 && !session.machine.done[0];
  const focus: HighlightFocus | null =
    mode !== 'beginner' || session.status !== 'ready'
      ? null
      : untouched
        ? initialFocusFor(topicKind).primary
        : (layout?.focus ?? null);

  const confirmReset = async () => {
    setResetting(true);
    const ok = await lessonSession.resetWorkspace();
    setResetting(false);
    setResetOpen(false);
    toast.show(
      ok
        ? { title: t('workspace.reset.done'), variant: 'success' }
        : { title: t('workspace.reset.failed'), variant: 'error' },
    );
  };

  const topBar = (
    <WorkspaceTopBar
      hideRun={mode === 'advanced'}
      modeSlot={<ModeSwitch />}
      panelsSlot={<PanelControls />}
      onResetTopic={() => setResetOpen(true)}
    />
  );
  const editorMode: EditorWorkspaceMode = mode;

  return (
    <div className="u-root u-workspace u-lw" data-testid="lesson-workspace" data-lesson-id={lesson.id} data-topic-kind={topicKind}>
      {mode === 'beginner' && <BeginnerToolbar hideRunStop />}
      <NextActionHighlight focus={focus} />
      <WorkspaceLayout
        mode={mode}
        stepType={stepType}
        topicKey={lesson.id}
        topicKind={topicKind}
        showPanelControls={false}
        main={
          <ErrorBoundary label="Editor">
            <Suspense fallback={<WorkspaceSkeleton header={<WorkspaceTopBar hideRun />} />}>
              <VelxioI18nScope>
                <EditorPage workspaceMode={editorMode} workspaceHeader={topBar} />
              </VelxioI18nScope>
            </Suspense>
          </ErrorBoundary>
        }
        tutor={
          <ErrorBoundary label="Ustaad tutor">
            <UstaadAIPanel fill />
          </ErrorBoundary>
        }
      />
      <ResetTopicDialog
        open={resetOpen}
        busy={resetting}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => void confirmReset()}
      />
    </div>
  );
}

/** /learn/:lessonId?step=n. An unknown topic id shows NotFound inside the shell. */
export function LessonWorkspace() {
  const { lessonId = '' } = useParams();
  const lesson = getLesson(lessonId);
  if (!lesson) {
    return (
      <AppShell>
        <NotFound />
      </AppShell>
    );
  }
  return (
    <UstaadProviders>
      <Workspace lesson={lesson} />
    </UstaadProviders>
  );
}
