import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { UstaadAIPanel } from '../../components/ustaad/UstaadPanel';
import type { WorkspaceMode as EditorWorkspaceMode } from '../../pages/EditorPage';
import { useProgress } from '../hooks/useProgress';
import { AppShell } from '../components/AppShell/AppShell';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineBanner } from '../components/AppShell/OfflineBanner';
import { UstaadProviders } from '../components/UstaadProviders';
import { VelxioI18nScope } from '../components/VelxioI18nScope';
import { Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { BeginnerToolbar, type BeginnerToolbarAction } from '../components/Workspace/BeginnerToolbar';
import { ModeSwitch } from '../components/Workspace/ModeSwitch';
import { RecoveryBanner } from '../components/Workspace/RecoveryBanner';
import { NextActionHighlight, type HighlightFocus } from '../components/Workspace/NextActionHighlight';
import { WiringGuideOverlay } from '../components/WiringGuide/Overlay';
import { PanelControls, WorkspaceLayout } from '../components/Workspace/WorkspaceLayout';
import { WorkspaceTopBar } from '../components/Workspace/WorkspaceTopBar';
import { classifyTopic, initialFocusFor, layoutForTopic } from '../core/layout';
import type { LessonV2 } from '../core/types';
import { Button } from '../design/components/Button';
import { Dialog } from '../design/components/Dialog';
import { useToast } from '../design/components/Toast';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useCircuitHistory, type StoreSnapshot } from '../hooks/useCircuitHistory';
import { useCircuitFraming } from '../hooks/useCircuitFraming';
import { useLessonSession } from '../hooks/useLessonSession';
import { useCircuitCelebration } from '../hooks/useCircuitCelebration';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { useTopicAutosave } from '../hooks/useTopicAutosave';
import { useUstaadT } from '../i18n/useUstaadT';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { localizeLesson } from '../lessons/localize';
import { getLesson } from '../lessons';
import { lessonSession } from '../services/lessonSession';
import { loadPrefs } from '../services/storage/prefs';
import { placedComponents } from '../services/lessonLauncher';
import { isBoardComponentType, stripBrandPrefix } from '../../utils/exampleToBuildNetlistInput';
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

/** Confirmation before Reset circuit. Wires the learner added are removed; the topic's setup wires stay. */
export function ResetCircuitDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useUstaadT();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={t('circuitReset.title')}
      description={t('circuitReset.body')}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('circuitReset.cancel')}
          </Button>
          <Button variant="danger" onClick={onConfirm} data-testid="reset-circuit-confirm">
            {t('circuitReset.confirm')}
          </Button>
        </>
      }
    />
  );
}

/**
 * The circuit a topic starts from, built from what is on the canvas: every part stays, wires the learner
 * added go, and the topic's setup wires (lesson wires the step does not ask the learner to build) and
 * breadboard seating wires stay.
 */
export function startingCircuitFor(
  lesson: Pick<LessonV2, 'wires' | 'steps'> & Partial<Pick<LessonV2, 'id' | 'components'>>,
  stepIndex: number,
  current: StoreSnapshot,
): StoreSnapshot {
  const learner = new Set(lesson.steps[stepIndex]?.learnerWires ?? []);
  const support = new Set(lesson.wires.map((w) => w.id).filter((id) => !learner.has(id)));
  // Task 17.12: parts of the topic the learner deleted come back at their starting place; parts on the canvas stay.
  const have = new Set(current.components.map((c) => c.id));
  const missing = placedComponents(lesson.id ?? '', lesson.components ?? [])
    .filter((c) => !isBoardComponentType(c.type) && !have.has(c.id))
    .map((c) => ({ id: c.id, metadataId: stripBrandPrefix(c.type), x: c.x, y: c.y, properties: { ...(c.properties ?? {}) } }));
  return {
    components: missing.length ? [...current.components, ...(missing as unknown as StoreSnapshot['components'])] : current.components,
    wires: current.wires.filter((w) => w.bb || support.has(w.id)),
  };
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
  const { t, lng } = useUstaadT();
  useDocumentTitle(`${t('lesson.number', { num: lesson.num })} \u00b7 ${localizeLesson(lesson, lng).title}`);
  const toast = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const session = useLessonSession();
  const [mode, setMode] = useWorkspaceMode('lesson');
  useEffect(() => {
    if (search.get('simulator') === '1') setMode('advanced');
  }, [search, setMode]);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [circuitResetOpen, setCircuitResetOpen] = useState(false);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const viewport = phone ? 'mobile' : desktop ? 'desktop' : 'tablet';

  useTopicAutosave();
  const stepNow = session.lesson && session.lesson.id === lesson.id ? session.step : 0;
  useCircuitFraming(lesson.id, stepNow, session.status === 'ready');
  const circuit = useCircuitHistory({
    topicKey: lesson.id,
    getStartingCircuit: () => {
      const s = useSimulatorStore.getState();
      return startingCircuitFor(lesson, stepNow, { components: s.components, wires: s.wires });
    },
  });
  const circuitActions: BeginnerToolbarAction[] = [
    { id: 'undo', label: t('beginnerToolbar.undo'), icon: <Undo2 size={16} />, onClick: circuit.undo, disabled: !circuit.canUndo, target: 'undo' },
    { id: 'redo', label: t('beginnerToolbar.redo'), icon: <Redo2 size={16} />, onClick: circuit.redo, disabled: !circuit.canRedo, target: 'redo' },
    { id: 'delete-wire', label: t('beginnerToolbar.deleteWire'), icon: <Trash2 size={16} />, onClick: circuit.deleteSelectedWire, disabled: !circuit.canDeleteWire, target: 'delete-wire' },
    { id: 'reset-circuit', label: t('beginnerToolbar.resetCircuit'), icon: <RotateCcw size={16} />, onClick: () => setCircuitResetOpen(true), disabled: !circuit.canReset, target: 'reset-circuit' },
  ];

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
  const celebration = useCircuitCelebration();
  const stepFocus: HighlightFocus | null =
    mode !== 'beginner' || session.status !== 'ready'
      ? null
      : untouched
        ? initialFocusFor(topicKind).primary
        : (layout?.focus ?? null);
  // After a correct circuit the next action is Run, until the simulation starts.
  const focus: HighlightFocus | null =
    celebration?.stage === 'celebrating' && session.status === 'ready' ? 'run' : stepFocus;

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
      panelsSlot={<PanelControls compact />}
      onResetTopic={() => setResetOpen(true)}
    />
  );
  const editorMode: EditorWorkspaceMode = mode;

  return (
    <div className="u-root u-workspace u-lw" data-testid="lesson-workspace" data-lesson-id={lesson.id} data-topic-kind={topicKind}>
      <OfflineBanner />
      <RecoveryBanner kind="topic" id={lesson.id} />
      {mode === 'beginner' && <BeginnerToolbar hideRunStop extraActions={circuitActions} />}
      <NextActionHighlight focus={focus} />
      <ErrorBoundary label="Wiring guide" fallback={() => null}>
        <WiringGuideOverlay />
      </ErrorBoundary>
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
      <ResetCircuitDialog
        open={circuitResetOpen}
        onCancel={() => setCircuitResetOpen(false)}
        onConfirm={() => {
          setCircuitResetOpen(false);
          if (circuit.resetCircuit()) toast.show({ title: t('circuitReset.done'), variant: 'success' });
        }}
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
  const progress = useProgress();
  if (!lesson) {
    return (
      <AppShell>
        <NotFound />
      </AppShell>
    );
  }
  if (progress.loading) return <div role="status" aria-busy="true" />;
  if (progress.error) return <Navigate to="/" replace />;
  if (progress.lessonState(lesson) === 'locked') {
    const next = progress.recommended;
    return <Navigate replace to={next ? `/learn/${next.lessonId}?step=${next.step}` : '/learn'} />;
  }
  return (
    <UstaadProviders>
      <Workspace lesson={lesson} />
    </UstaadProviders>
  );
}
