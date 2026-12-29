import { LedLab } from '../LedLab';
/**
 * TutorPanel: the Ustaad teacher. It replaces the interim UstaadAIPanel.
 *
 *   header      avatar (its expression follows what is happening), objective, XP, voice
 *   status      step buttons, what the learner is doing now, AI availability
 *   body        the step (structured text, illustration, checklist, hints), the conversation
 *   footer      pinned: the step's main action, Previous / Next, quick help chips, the message box
 *
 * Step text comes straight from the lesson data, so it appears even when the AI is down. The AI only explains:
 * it never completes a step, awards XP, or changes the learner's circuit or code. Progress comes from the lesson
 * session (explicit "Got it", the circuit validator, a clean compile, a run, a graded quiz).
 * State lives in hooks (useLessonSession, useTutorChat, useTutorQuiz, useVoiceInput); this file wires them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { useCompileLogsStore } from '../../../store/useCompileLogsStore';
import { openLessonPicker } from '../../services/lessonLauncher';
import { useLessonSession } from '../../hooks/useLessonSession';
import { canAdvanceLabel } from '../../core/lessonMachine';
import { classifyTopic } from '../../core/layout';
import { stepOffersHints } from '../../core/hintMachine';
import { activityStatus, explainCodePrompt, primaryActionFor, QUICK_KIND, quickActionPrompt, quickActionsFor, type QuickActionId } from '../../core/tutorActions';
import { localizeLesson } from '../../lessons/localize';
import { toLng, setUstaadLanguage, ustaadI18n } from '../../i18n/instance';
import { useUstaadT } from '../../i18n/useUstaadT';
import { loadPrefs } from '../../services/storage/prefs';
import { usePrefs } from '../../hooks/usePrefs';
import { narration } from '../../services/narration';
import { translateStep, type TranslateLang } from '../../services/translationService';
import { useAiStatus } from '../../hooks/useAiStatus';
import { useStepTranslation } from '../../hooks/useStepTranslation';
import { useProgressSnapshot } from '../../hooks/useProgress';
import { useCircuitStatus } from '../../hooks/useCircuitStatus';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { xp as totalXp } from '../../core/progression';
import { editorActions } from '../../services/editorActions';
import { readCircuitSnapshot } from '../../services/tutorContextReader';
import { buildTutorContext } from '../../core/tutorContext';
import { keyLines } from '../../core/keyLines';
import { setHintHighlight } from '../../services/hintHighlight';
import { getSelectedCode, onExplainSelection } from '../../services/editorSelection';
import { circuitVerdict, whereAnswer } from './circuitVerdict';
import { useTutorChat } from '../../hooks/useTutorChat';
import { useTutorQuiz } from '../../hooks/useTutorQuiz';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { LANG_NAMES, type Lang } from '../../hooks/tutorTypes';
import type { AvatarState } from '../../design/Avatar';
import { CHECK_CIRCUIT_EVENT } from '../WiringGuide/Checklist';
import { TutorHeader } from './TutorHeader';
import { TutorStatus } from './TutorStatus';
import { AiStatus } from './AiStatus';
import { StepCard } from './StepCard';
import { QuizCard } from '../Quiz/QuizCard';
import { TopicComplete } from '../Celebration/TopicComplete';
import { ModuleComplete } from '../Celebration/ModuleComplete';
import { QuizFeedback } from '../Quiz/QuizFeedback';
import { AssessmentRunner, type AssessmentMemory } from '../Quiz/AssessmentRunner';
import { isDeterministicKind } from '../../core/quizGrader';
import { resolveQuiz } from '../../core/quizSource';
import { localizeQuiz, useLocalizedQuiz } from '../../lessons/localizeQuiz';
import { usePracticalCheck } from '../../hooks/usePracticalCheck';
import { StepActions } from './StepActions';
import { QuickActions } from './QuickActions';
import { ChatThread } from './ChatThread';
import { Composer } from './Composer';
import './panel.css';
import './tutor.css';

export const PANEL_WIDTH = 360;

const stepNarrationId = (lessonId: string, step: number, lang: Lang) => `step:${lessonId}:${step}:${lang}`;

export interface TutorPanelProps {
  onClose?: () => void;
  /** Fill the host (the workspace's tutor column) instead of using the fixed dock width. */
  fill?: boolean;
}

export function TutorPanel({ onClose, fill }: TutorPanelProps) {
  const { t } = useUstaadT();
  const [lang, setLang] = useState<Lang>(() => (loadPrefs().lang as Lang) || 'en-IN');
  // Automatic narration is the saved preference (the workspace top bar and Settings change the same value).
  const [prefs, updatePrefs] = usePrefs();
  const autoVoice = prefs.narration.auto;
  // The active lesson and step live in the shared session, not in this component: a panel that mounts late or
  // after a reload still finds them, and a stale lesson load can never show.
  const session = useLessonSession();
  const { lesson, step, finished: isComplete } = session;
  const cur = lesson?.steps[step];
  // Translation is display-only: it changes the text shown, never the session, circuit, code or progress.
  const tr = useStepTranslation(lesson && cur ? { lessonId: lesson.id, contentVersion: lesson.contentVersion, step, heading: cur.heading, content: cur.content } : null);
  const translating = tr.status === 'loading';
  const ai = useAiStatus();
  const aiOff = ai.blocked;
  const aiOffTitle = aiOff ? t('ai.disabled') : undefined;
  const points = totalXp(useProgressSnapshot().doc);
  const live = useCircuitStatus();
  const running = useSimulatorStore((s) => s.running);
  const compileLogs = useCompileLogsStore((s) => s.logs);
  const compileError = (() => {
    const errs = compileLogs.filter((l) => l.type === 'error');
    return errs.length ? errs.slice(-3).map((l) => l.message).join('\n') : undefined;
  })();
  const reducedMotion = useReducedMotion();

  const bodyRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [voiceFocus, setVoiceFocus] = useState(0);

  // ── Audio (the narration service owns playback, cancellation and the unavailable-voice breaker) ──
  const stopAudio = narration.stop;
  // Step, lesson and language changes stop the voice (the session calls this).
  const { onStopNarration } = session;
  useEffect(() => onStopNarration(stopAudio), [onStopNarration, stopAudio]);
  useEffect(() => stopAudio, [stopAudio]);
  // Automatic narration only: every caller has already checked that the learner acted explicitly.
  const playTts = useCallback((text: string, l: Lang, id?: string) => {
    void narration.play(text, l, { auto: true, id });
  }, []);

  // ── Conversation, quiz and voice ──
  // The learner's own quiz answers in this topic, sent to the tutor as context (last 5).
  const answersRef = useRef<{ id: string; list: string[] }>({ id: '', list: [] });
  const chat = useTutorChat({
    lang,
    languageName: (l) => LANG_NAMES[l],
    getSessionSignal: session.getSignal,
    getContext: (req) => buildTutorContext({
      ...readCircuitSnapshot(),
      lesson: lesson
        ? { num: lesson.num, title: localizeLesson(lesson, 'en').title, module: { num: lesson.level, title: ustaadI18n.getFixedT('en')(`levels.${lesson.level}`) } }
        : null,
      step: cur ?? null,
      validation: lesson && live.lessonId === lesson.id && live.step === step ? live.result : null,
      previousAnswers: lesson && answersRef.current.id === lesson.id ? answersRef.current.list : [],
      lang,
      requestKind: req.kind,
      selection: req.selection,
    }),
    onReply: (text) => { if (autoVoice) playTts(text, lang); },
  });
  const quizSource = useMemo(() => resolveQuiz(cur, lesson?.id, step), [cur, lesson?.id, step]);
  // Hindi and Tamil text of the quiz; ids and answers (so grading) are unchanged.
  const quizDef = useLocalizedQuiz(lesson?.id, quizSource);
  // A module assessment: several questions run by AssessmentRunner. Its attempt lives in memory only (per topic start).
  const isAssessment = !!quizDef?.questions?.length;
  const assessMem = useRef<Record<string, AssessmentMemory>>({});
  const practical = usePracticalCheck(quizDef?.kind === 'practical' && !isAssessment ? quizDef : null, lesson?.board);
  const quiz = useTutorQuiz(session, chat, (text) => { if (autoVoice) playTts(text, lang); }, (answer) => {
    if (!lesson) return;
    if (answersRef.current.id !== lesson.id) answersRef.current = { id: lesson.id, list: [] };
    answersRef.current.list.push(answer);
  }, practical.check);
  const voice = useVoiceInput({
    lang,
    getSignal: session.getSignal,
    onTranscript: (text) => {
      // The transcript is never sent on its own: it goes into the answer box on an open quiz (so an answer
      // is not graded unseen) and into the message box anywhere else, and the learner presses Send.
      if (cur?.type === 'quiz' && quiz.status !== 'right') quiz.setAnswer(quiz.answer.trim() ? `${quiz.answer.trim()} ${text}` : text);
      else setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text));
      setVoiceFocus((n) => n + 1);
    },
  });

  // A new step starts at the top of the card (so a theory step's illustration is seen); replies scroll down.
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [lesson?.id, step, tr.heading]);
  const lastMsg = chat.messages[chat.messages.length - 1];
  useEffect(() => {
    if (!lastMsg) return;
    const el = bodyRef.current;
    el?.scrollTo?.({ top: el.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [lastMsg, reducedMotion]);

  useEffect(() => {
    if (quiz.status !== 'right' && quiz.status !== 'wrong') return;
    bodyRef.current?.querySelector('.ustaad-feedback')?.scrollIntoView?.({
      block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [quiz.status, reducedMotion]);

  // ── Step narration (only an explicit start/goto may auto-narrate; a reload restores silently) ──
  const showTokRef = useRef(0);
  const narrateStep = useCallback(async (l: NonNullable<typeof lesson>, idx: number, lg: Lang, signal: AbortSignal) => {
    const tok = ++showTokRef.current; // a newer call (step or language change) supersedes this one
    const s = l.steps[idx];
    if (!s) return;
    const question = resolveQuiz(s, l.id, idx);
    if (question) {
      playTts(localizeQuiz(l.id, question, toLng(lg)).prompt, lg, stepNarrationId(l.id, idx, lg));
      return;
    }
    if (lg === 'en-IN') {
      playTts(`${s.heading}. ${s.content}`, lg, stepNarrationId(l.id, idx, lg));
      return;
    }
    // Same cache keys as the screen, so no second request.
    const r = await translateStep({ lessonId: l.id, step: idx, contentVersion: l.contentVersion, heading: s.heading, content: s.content }, lg as TranslateLang, signal);
    if (tok !== showTokRef.current || signal.aborted) return;
    playTts(`${r.heading.text}. ${r.content.text}`, lg, stepNarrationId(l.id, idx, lg));
  }, [playTts]);

  const langRef = useRef(lang);
  const voiceRef = useRef(autoVoice);
  useEffect(() => { langRef.current = lang; voiceRef.current = autoVoice; }, [lang, autoVoice]);
  const lastStartRef = useRef(-1);
  const resetRef = useRef({ chat: chat.reset, quiz: quiz.reset });
  useEffect(() => { resetRef.current = { chat: chat.reset, quiz: quiz.reset }; });
  useEffect(() => {
    if (lastStartRef.current !== session.startId) { lastStartRef.current = session.startId; resetRef.current.chat(); assessMem.current = {}; }
    resetRef.current.quiz();
    if (!lesson) return;
    if (voiceRef.current && session.origin === 'user') void narrateStep(lesson, step, langRef.current, session.getSignal());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.seq]);

  const changeLang = useCallback((l: Lang) => {
    // Update the ref first: setUstaadLanguage fires 'languageChanged' synchronously, and the listener compares
    // against this ref to avoid calling changeLang again (infinite recursion).
    langRef.current = l;
    setLang(l);
    localStorage.setItem('ustaad-lang', l);
    void setUstaadLanguage(l);
    stopAudio();
  }, [stopAudio]);
  // The app language (top bar, settings) drives the tutor language.
  const changeLangRef = useRef(changeLang);
  useEffect(() => { changeLangRef.current = changeLang; });
  useEffect(() => {
    const onLng = (lng: string) => {
      const next = (Object.keys(LANG_NAMES) as Lang[]).find((l) => toLng(l) === lng);
      if (next && next !== langRef.current) changeLangRef.current(next);
    };
    ustaadI18n.on('languageChanged', onLng);
    onLng(ustaadI18n.language);
    return () => ustaadI18n.off('languageChanged', onLng);
  }, []);
  const toggleVoice = () => {
    const v = !autoVoice;
    updatePrefs({ narration: { ...prefs.narration, auto: v } });
    if (!v) stopAudio();
  };

  // ── Navigation and the step's main action ──
  const goToStep = (idx: number) => {
    if (!lesson) return;
    if (idx >= lesson.steps.length) {
      // Finishing is not a way to earn the topic: it completes (and awards XP) only when every step is
      // genuinely done. Otherwise this is a preview and the learner stays put.
      if (!session.machine.lessonComplete) {
        chat.push({ role: 'system', tone: 'bad', text: t('tutor.notFinished') });
        return;
      }
      session.goto(idx);
      // The completion screen replaces the old chat bubble; the voice (if on) still says the result.
      const text = session.machine.review ? t('tutor.topicReviewed', { num: lesson.num }) : t('tutor.topicDone', { num: lesson.num });
      if (autoVoice) playTts(text, lang);
      return;
    }
    session.goto(idx); // persists, aborts this step's requests and stops narration
  };

  const stepDone = session.machine.done[step] === true;
  const wireMode = session.machine.wireModes[step] ?? null;
  // Explain steps and pre-wired ("inspect") wire steps are completed by the learner's "Got it".
  // The reducer ignores repeats, so two rapid clicks award once.
  const needsAck = cur?.type === 'explain' || (cur?.type === 'wire' && wireMode === 'inspect');
  const quizSettled = quiz.settled || stepDone;
  const canAdvance = !!cur && stepDone && session.machine.done.slice(0, step + 1).every(Boolean);
  const topicKind = lesson ? classifyTopic(lesson) : undefined;
  const rawPrimary = primaryActionFor({ stepType: cur?.type ?? null, stepDone, needsAck: !!needsAck, wireMode, quizSettled, running });
  // An assessment has its own Check and Next buttons inside the card: no footer Check answer.
  const primary = isAssessment && rawPrimary === 'checkAnswer' ? 'next' : rawPrimary;
  // "Check my circuit": the deterministic validator answers in the thread. No AI, no network, no progress here:
  // a build step completes through the live circuit service, as it does for every wiring change.
  const runCircuitCheck = () => {
    if (!lesson) return;
    window.dispatchEvent(new Event(CHECK_CIRCUIT_EVENT)); // lets the checklist show its own result too
    const snap = live.validateNow();
    const v = circuitVerdict(t, lesson, step, snap?.result ?? (live.lessonId === lesson.id && live.step === step ? live.result : null));
    chat.push({ role: 'system', tone: v.tone, text: v.text });
  };
  // "Show me where": ring the pins of the next missing connection (or the key line), from the validator.
  const showWhere = () => {
    if (!lesson) return;
    const here = live.lessonId === lesson.id && live.step === step ? live.result : null;
    const w = whereAnswer(t, lesson, step, here);
    if (w.target.kind !== 'none') setHintHighlight({ lessonId: lesson.id, step, target: w.target });
    chat.push({ role: 'system', tone: 'info', text: w.text });
  };
  const onPrimary = () => {
    switch (primary) {
      case 'gotIt': session.acknowledge(); break;
      case 'checkCircuit': runCircuitCheck(); break;
      case 'checkAnswer': void quiz.submit(cur, quizDef); break;
      case 'run': void editorActions.run(); break;
      default: goToStep(step + 1);
    }
  };

  // ── Quick help ──
  const liveHere = !!lesson && live.lessonId === lesson.id && live.step === step;
  const hasMistakes = liveHere && (live.result?.mistakes.length ?? 0) > 0;
  const quickIds = quickActionsFor({
    stepType: isComplete ? null : cur?.type ?? null,
    topicKind,
    stepDone,
    hasCompileError: !!compileError,
    hasMistakes,
    hasAuthoredHints: stepOffersHints(cur),
    wireMode,
    finished: !!lesson && isComplete,
  });
  // The main button already offers the circuit check; the chip would duplicate it.
  const quickShown = quickIds.filter((id) => !(id === 'checkCircuit' && primary === 'checkCircuit'));
  const onQuick = (id: QuickActionId) => {
    if (id === 'checkCircuit') { runCircuitCheck(); return; }
    if (id === 'showWhere') { showWhere(); return; }
    if (!lesson) return;
    const at = cur ?? lesson.steps[lesson.steps.length - 1];
    const pc = { num: lesson.num, title: localizeLesson(lesson, 'en').title, heading: at.heading, content: at.content.slice(0, 600) };
    if (id === 'explainCode') {
      const selection = getSelectedCode();
      const sketch = readCircuitSnapshot().sketch;
      void chat.ask(
        explainCodePrompt(pc, { selection: !!selection, keyLines: keyLines(sketch) }),
        t(`tutor.quick.${id}`),
        { kind: selection ? 'explainSelection' : 'explainCode', selection },
      );
      return;
    }
    void chat.ask(quickActionPrompt(id, pc), t(`tutor.quick.${id}`), { kind: QUICK_KIND[id] });
  };

  // The editor's "Explain this with Ustaad" menu action asks about the selected code.
  const explainSelectionRef = useRef<(code: string) => void>(() => {});
  useEffect(() => { explainSelectionRef.current = (code: string) => {
    if (!lesson || !code.trim()) return;
    if (aiOff) { chat.push({ role: 'system', tone: 'bad', text: t('ai.disabled') }); return; }
    const at = cur ?? lesson.steps[lesson.steps.length - 1];
    void chat.ask(
      explainCodePrompt({ num: lesson.num, title: localizeLesson(lesson, 'en').title, heading: at.heading, content: at.content.slice(0, 600) }, { selection: true }),
      t('tutor.explainSelectionShown'),
      { kind: 'explainSelection', selection: code },
    );
  }; });
  useEffect(() => onExplainSelection((code) => explainSelectionRef.current(code)), []);

  // ── Status ──
  const activity = activityStatus({
    stepType: cur?.type ?? null,
    topicKind,
    wireMode,
    busy: chat.busy || translating,
    finished: !!lesson && isComplete,
    running,
    satisfied: liveHere ? live.satisfied : 0,
    total: liveHere ? live.total : 0,
  });

  const avatar: AvatarState =
    chat.busy || translating ? 'thinking'
      : compileError || hasMistakes || quiz.status === 'wrong' || (lastMsg?.failed && lastMsg.tone === 'bad') ? 'concerned'
        : isComplete || quiz.status === 'right' || (cur?.type === 'wire' && stepDone) ? 'happy'
          : 'idle';

  // ── Text on screen ──
  const loc = lesson ? localizeLesson(lesson, toLng(lang)) : null;
  const hasCard = !!lesson && !!cur && !isComplete;

  // The quiz card stays after a correct answer so its feedback (why, concept, XP) can be read; a completed topic can be practised again.
  const quizOpen = cur?.type === 'quiz';
  const describeAnswer = (q: NonNullable<typeof quizDef>, given: string) => q.options?.find((o) => o.id === given)?.text ?? given;

  return (
    <section
      className={`ustaad-panel u-tutor${fill ? ' ustaad-panel--fill' : ''}`}
      style={fill ? undefined : { width: PANEL_WIDTH }}
      aria-label={t('tutor.region')}
      data-testid="tutor-panel"
      data-step-type={cur?.type}
    >
      <TutorHeader
        avatar={avatar}
        topic={!fill && lesson && loc ? { num: lesson.num, title: loc.title, objective: loc.tagline, englishFallback: loc.fallback } : undefined}
        xp={points}
        autoVoice={autoVoice}
        onToggleVoice={toggleVoice}
        lang={lang}
        showLang={!fill}
        onLang={changeLang}
        onOpenTopics={!fill ? openLessonPicker : undefined}
        onClose={onClose}
      />
      <TutorStatus lesson={lesson} step={step} finished={isComplete} done={session.machine.done} activity={activity} ai={ai.status} onGoto={goToStep} />

      <div className="ustaad-body u-tutor__body" ref={bodyRef}>
        <AiStatus status={ai.status} onCheck={ai.recheck} />
        {!lesson && (
          <div className="ustaad-welcome u-tutor__welcome">
            <h2 className="u-tutor__welcometitle">{t('tutor.welcomeTitle')}</h2>
            <p>{t('tutor.welcomeBody')}</p>
            <button type="button" className="ustaad-next-btn u-tutor__primary" onClick={openLessonPicker}>{t('tutor.chooseTopic')}</button>
          </div>
        )}

        {session.loadError && (
          <div className="ustaad-error-pill u-tutor__alert" role="alert">
            <strong>{t('tutor.loadErrorTitle')}</strong>
            <span>{session.loadError}</span>
            {lesson && (
              <button type="button" className="ustaad-chip-btn" onClick={() => void session.start(lesson.id, step)}>{t('common.retry')}</button>
            )}
          </div>
        )}

        {hasCard && lesson?.id === 'l1' && step === 0 && <LedLab />}
        {hasCard && lesson && cur && (
          <StepCard
            lesson={lesson}
            step={step}
            heading={tr.heading}
            content={tr.content}
            translation={{ status: tr.status, error: tr.error, retry: tr.retry }}
            lang={lang}
            narrationId={stepNarrationId(lesson.id, step, lang)}
            topicKind={topicKind ?? 'practical'}
            fill={fill}
            stepDone={stepDone}
            sessionReady={session.status === 'ready'}
            quizPrompt={quizDef?.prompt}
            quizSlot={quizOpen && quizDef && lesson ? (isAssessment ? (
              <>
                <AssessmentRunner
                  key={`${lesson.id}:${step}`}
                  questions={quizDef.questions as NonNullable<typeof quizDef.questions>}
                  board={lesson.board}
                  attempt={(assessMem.current[lesson.id] ??= { current: null })}
                  onFinish={(r) => { if (r.passed) quiz.markPassed(); }}
                  onReviewConcept={(n) => { if (n !== step) goToStep(n); }}
                  onWhy={aiOff ? undefined : (q) => void chat.ask(`The assessment question was: ${q.prompt}\nMy answer was marked wrong. Explain gently what I misunderstood and give me one hint, but do not tell me the final answer.`, t('quiz.whyWrong'))}
                />
                {quiz.status === 'right' && <QuizFeedback quiz={quizDef} correct xp={quiz.xp} isLast={step + 1 >= lesson.steps.length} nextText={t('quiz.nextAssessmentPassed')} />}
              </>
            ) : (
              <QuizCard
                quiz={quizDef}
                focusToken={voiceFocus}
                value={quiz.answer}
                onChange={quiz.setAnswer}
                onSubmit={() => void quiz.submit(cur, quizDef)}
                checking={quiz.status === 'checking'}
                result={quiz.result ? { correct: quiz.result.correct, offline: quiz.result.offline } : null}
                showSubmit={stepDone && quiz.status !== 'right'}
                practical={{ result: practical.result, onCheck: () => void quiz.submit(cur, quizDef) }}
                feedback={quiz.result ? (
                  <QuizFeedback
                    quiz={quizDef}
                    correct={quiz.result.correct}
                    xp={quiz.result.correct ? quiz.xp : undefined}
                    isLast={step + 1 >= lesson.steps.length}
                    onRetry={quiz.result.correct ? undefined : quiz.retry}
                    onReview={quiz.result.correct || quizDef.reviewConceptStep === undefined || quizDef.reviewConceptStep === step ? undefined : () => goToStep(quizDef.reviewConceptStep as number)}
                    onWhy={quiz.result.correct || aiOff || chat.busy || !isDeterministicKind(quizDef.kind) ? undefined : () => void chat.ask(
                      `The quiz question was: ${quizDef.prompt}\nMy answer was: "${describeAnswer(quizDef, quiz.answer)}" and it was marked wrong. Explain gently what I misunderstood and give me one hint, but do not tell me the final answer.`,
                      t('quiz.whyWrong'),
                    )}
                  />
                ) : undefined}
              />
            )) : undefined}
          />
        )}

        {isComplete && lesson && <TopicComplete lesson={lesson} />}
        <ModuleComplete />

        {compileError && (
          <div className="ustaad-error-pill u-tutor__alert" role="alert">
            <strong>{t('tutor.compileTitle')}</strong>
            <span className="u-tutor__errtext">{compileError.slice(0, 200)}</span>
            <button
              type="button"
              className="ustaad-chip-btn"
              disabled={chat.busy || aiOff}
              title={aiOffTitle}
              onClick={() => void chat.ask(
                `My Arduino sketch failed to compile. Explain this error in simple words and which idea to check. Do not rewrite my code:\n${compileError.slice(0, 600)}`,
                t('tutor.explainErrorShown'),
                { kind: 'why' },
              )}
            >
              {t('tutor.compileExplain')}
            </button>
          </div>
        )}

        <ChatThread messages={chat.messages} onRetry={chat.retry} onCancel={chat.cancel} starterCode={lesson?.code} onSuggestion={chat.setSuggestion} />
      </div>

      <div className="ustaad-input-area u-tutor__footer">
        {hasCard && lesson && cur && (
          <StepActions
            primary={primary}
            nextKind={canAdvanceLabel(session.machine) === 'preview' ? 'preview' : step + 1 < lesson.steps.length ? 'next' : 'finish'}
            hasPrev={step > 0}
            canAdvance={canAdvance}
            busy={chat.busy}
            primaryDisabled={
              (primary === 'gotIt' && session.status !== 'ready')
              || (primary === 'checkAnswer' && ((quizDef?.kind !== 'practical' && !quiz.answer.trim()) || quiz.status === 'checking' || chat.busy))
            }
            checking={quiz.status === 'checking'}
            onPrimary={onPrimary}
            onPrev={() => goToStep(step - 1)}
            onNext={() => goToStep(step + 1)}
          />
        )}
        <QuickActions actions={quickShown} busy={chat.busy} aiOff={aiOff} aiOffTitle={aiOffTitle} onAction={onQuick} />
        <Composer
          value={draft}
          onChange={setDraft}
          onSend={() => { const text = draft; setDraft(''); void chat.ask(text); }}
          busy={chat.busy}
          aiOff={aiOff}
          aiOffTitle={aiOffTitle}
          voice={voice}
          focusToken={cur?.type === 'quiz' && quiz.status !== 'right' ? 0 : voiceFocus}
        />
      </div>
    </section>
  );
}
