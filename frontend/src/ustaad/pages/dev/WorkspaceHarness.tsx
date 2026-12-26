// Dev-only harness: /ustaad-dev/workspace?mode=beginner|advanced renders EditorPage in an
// Ustaad workspace mode, inside WorkspaceLayout (tutor as a flex column with a splitter).
// Optional `lesson=l2&step=1` shows that topic in the workspace header without loading it into the canvas.
// Optional `stepType=explain|wire|code|run|quiz` applies that step's panel defaults (task 7.4).
// Replaced by LessonWorkspace (7.7); never shipped (DEV-gated in App.tsx).
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EditorPage, type WorkspaceMode } from '../../../pages/EditorPage';
import { UstaadAIPanel } from '../../../components/ustaad/UstaadPanel';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { UstaadProviders } from '../../components/UstaadProviders';
import { VelxioI18nScope } from '../../components/VelxioI18nScope';
import { WorkspaceLayout } from '../../components/Workspace/WorkspaceLayout';
import { WorkspaceTopBar } from '../../components/Workspace/WorkspaceTopBar';
import { BeginnerToolbar } from '../../components/Workspace/BeginnerToolbar';
import { ModeSwitch } from '../../components/Workspace/ModeSwitch';
import { useWorkspaceMode } from '../../hooks/useWorkspaceMode';
import { NextActionHighlight } from '../../components/Workspace/NextActionHighlight';
import type { StepType } from '../../core/types';
import { getLesson } from '../../lessons';

const STEP_TYPES: readonly StepType[] = ['explain', 'wire', 'code', 'run', 'quiz'];

export function WorkspaceHarness() {
  const [params] = useSearchParams();
  const m = params.get('mode');
  const urlMode = m === 'beginner' || m === 'advanced' ? m : null;
  // ?mode= seeds the stored preference once; afterwards the ModeSwitch drives it (no remount).
  const [stored, setStored] = useWorkspaceMode('lesson');
  useEffect(() => { if (urlMode) setStored(urlMode); }, [urlMode, setStored]);
  const mode: WorkspaceMode = urlMode ? stored : 'velxio';
  const lessonId = params.get('lesson');
  const lesson = lessonId ? getLesson(lessonId) ?? null : undefined;
  const step = Number(params.get('step') ?? 0) || 0;
  const stepType = STEP_TYPES.find((x) => x === params.get('stepType'));
  const editor = (
    <VelxioI18nScope>
      <EditorPage workspaceMode={mode} workspaceHeader={<WorkspaceTopBar lesson={lesson} step={step} modeSlot={urlMode ? <ModeSwitch /> : undefined} />} />
    </VelxioI18nScope>
  );
  if (mode === 'velxio') return <UstaadProviders>{editor}</UstaadProviders>;
  // ?focus=canvas|editor|run|tutor shows the next-action highlight (7.5); the lesson session drives it in 7.7.
  const f = params.get('focus');
  const focus = f === 'canvas' || f === 'editor' || f === 'run' || f === 'tutor' ? f : null;
  return (
    <UstaadProviders>
      {mode === 'beginner' && <BeginnerToolbar />}
      {mode === 'beginner' && <NextActionHighlight focus={focus} />}
      <WorkspaceLayout
        mode={mode}
        stepType={stepType}
        topicKey={lessonId ?? 'harness'}
        main={editor}
        tutor={
          <ErrorBoundary label="Ustaad tutor">
            <UstaadAIPanel fill />
          </ErrorBoundary>
        }
      />
    </UstaadProviders>
  );
}
