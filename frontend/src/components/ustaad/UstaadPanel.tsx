/**
 * UstaadPanel.tsx — the Ustaad AI teacher, docked on the right of Velxio's editor.
 *
 * Flow for one lesson:
 *   1. The lesson picker loads the circuit and fires `ustaad:lesson-loaded`.
 *   2. The panel shows the lesson's steps one at a time (explain → wire → code → run → quiz).
 *      Step text comes straight from the lesson data, so it always appears even if the AI is down.
 *      For Hindi/Tamil it is translated with Sarvam Mayura and can be read aloud with Bulbul.
 *   3. The quiz answer is graded by Sarvam Prism. A wrong answer gets a hint from Sarvam 105B.
 *   4. Compile errors get an "Explain error" button; the learner can ask anything by text or voice
 *      (voice is transcribed with Sarvam Saaras).
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import { LESSONS } from '../../ustaad/lessons';
import { openLessonPicker } from '../../ustaad/services/lessonLauncher';
import { startLesson } from '../../ustaad/services/lessonSession';
import { useLessonSession } from '../../ustaad/hooks/useLessonSession';
import { ErrorBoundary } from '../../ustaad/components/ErrorBoundary';
import { InterimLessonPickerHost } from '../../ustaad/components/InterimLessonPicker';
import type { LessonV2 as UstaadLesson, StepV2 as LessonStep } from '../../ustaad/core/types';
import { localizeLesson } from '../../ustaad/lessons/localize';
import { toLng, setUstaadLanguage, ustaadI18n } from '../../ustaad/i18n/instance';
import { loadPrefs } from '../../ustaad/services/storage/prefs';
import { EnglishMarker } from '../../ustaad/components/EnglishMarker';
import { classifyTopic } from '../../ustaad/core/layout';
import { Illustration } from '../../ustaad/design/illustrations';
import { announceTutorMessage } from '../../ustaad/services/tutorEvents';
import { completeLesson } from './progress';
import { useProgressSnapshot } from '../../ustaad/hooks/useProgress';
import { xp as totalXp } from '../../ustaad/core/progression';
import './UstaadPanel.css';

type Lang = 'en-IN' | 'hi-IN' | 'ta-IN';
const LANG_NAMES: Record<Lang, string> = { 'en-IN': 'English', 'hi-IN': 'हिंदी', 'ta-IN': 'தமிழ்' };
const LANG_SHORT: Record<Lang, string> = { 'en-IN': 'EN', 'hi-IN': 'हि', 'ta-IN': 'த' };
const PANEL_WIDTH = 360;

// ── Sarvam calls (all go through the Velxio backend at /api/ustaad) ───────────
// Each takes the lesson session's AbortSignal: a step or lesson change aborts the request,
// and callers drop the result when `signal.aborted` is true.

async function sarvamChat(message: string, lang: Lang, ctx: Record<string, unknown>, signal: AbortSignal): Promise<string> {
  try {
    const r = await fetch('/api/ustaad/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, lang, context: ctx }), signal,
    });
    return (await r.json()).reply ?? 'Could not get a reply.';
  } catch {
    return 'Could not reach the AI server. Check that the Velxio backend is running.';
  }
}

async function sarvamTts(text: string, lang: Lang, signal: AbortSignal): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch('/api/ustaad/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 500), lang }), signal,
    });
    return r.ok ? r.arrayBuffer() : null;
  } catch {
    return null;
  }
}

const translationCache = new Map<string, string>();
async function sarvamTranslate(text: string, lang: Lang, signal?: AbortSignal): Promise<string> {
  if (lang === 'en-IN' || !text.trim()) return text;
  const key = `${lang}|${text}`;
  const hit = translationCache.get(key);
  if (hit) return hit;
  try {
    const r = await fetch('/api/ustaad/translate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, target_lang: lang }), signal,
    });
    const d = await r.json();
    const out = d.error ? text : (d.translated || text);
    if (!d.error) translationCache.set(key, out);
    return out;
  } catch {
    return text;
  }
}

async function sarvamScoreQuiz(question: string, answer: string, keywords: string[], signal: AbortSignal):
  Promise<{ correct: boolean; score: number; fallback?: boolean }> {
  try {
    const r = await fetch('/api/ustaad/score-quiz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer, expected_keywords: keywords }), signal,
    });
    return await r.json();
  } catch {
    const a = answer.toLowerCase();
    return { correct: keywords.some(k => a.includes(k.toLowerCase())), score: 0, fallback: true };
  }
}

/** Mayura translates about 1000 characters per call; translate long text paragraph by paragraph. */
async function translateLong(text: string, lang: Lang, signal?: AbortSignal): Promise<string> {
  if (lang === 'en-IN') return text;
  if (text.length <= 900) return sarvamTranslate(text, lang, signal);
  const parts = text.split('\n\n');
  const out = await Promise.all(parts.map(p => sarvamTranslate(p, lang, signal)));
  return out.join('\n\n');
}

/** Text that sounds sensible when spoken: drop code-looking lines and bullet symbols. */
function speakable(text: string): string {
  return text
    .split('\n')
    .filter(l => !/[{};]|^\s*(#|\/\/|void |int |const |float |bool )/.test(l))
    .join(' ')
    .replace(/[•→←↑↓▶✓]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// ── Circuit context sent to the tutor ─────────────────────────────────────────

function useCircuitCtx() {
  const boards = useSimulatorStore(s => s.boards);
  const components = useSimulatorStore(s => s.components);
  const wires = useSimulatorStore(s => s.wires);
  const files = useEditorStore(s => s.files);
  const logs = useCompileLogsStore(s => s.logs);
  const bid = useSimulatorStore(s => s.activeBoardId);
  const board = boards.find(b => b.id === bid) ?? boards[0];
  const errors = logs.filter(l => l.type === 'error');
  return {
    board: board?.boardKind ?? 'none',
    components: components.slice(0, 20).map(c => `${c.id}(${c.metadataId})`),
    wires: wires.slice(0, 24).map(w => `${w.start.componentId}:${w.start.pinName}→${w.end.componentId}:${w.end.pinName}`),
    sketch: (files.find(f => f.name.endsWith('.ino'))?.content ?? '').slice(0, 1200),
    compile_error: errors.length ? errors.slice(-3).map(l => l.message).join('\n') : undefined,
  };
}

const STEP_BADGE: Record<LessonStep['type'], { label: string; color: string }> = {
  explain: { label: '📖 Learn', color: '#7c6af7' },
  wire: { label: '🔌 Wire', color: '#06b6d4' },
  code: { label: '💻 Code', color: '#22c55e' },
  run: { label: '▶ Run', color: '#f97316' },
  quiz: { label: '📝 Quiz', color: '#ec4899' },
};

interface Msg { id: string; role: 'user' | 'ai' | 'thinking' | 'good' | 'bad'; text: string; }
type QuizState = { status: 'idle' | 'checking' | 'right' | 'wrong'; tries: number };

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

// ── The panel ─────────────────────────────────────────────────────────────────

export const UstaadAIPanel: React.FC<{ onClose?: () => void; fill?: boolean }> = ({ onClose, fill }) => {
  const [lang, setLang] = useState<Lang>(() => (loadPrefs().lang as Lang) || 'en-IN');
  const [autoVoice, setAutoVoice] = useState(() => localStorage.getItem('ustaad-voice') !== 'off');
  // The active lesson and step live in the shared session, not in this component: a panel that
  // mounts late or after a reload still finds them, and a stale lesson load can never show.
  const session = useLessonSession();
  const { lesson, step, finished: isComplete } = session;
  const [shown, setShown] = useState<{ heading: string; content: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [vstatus, setVst] = useState('');
  const [isRec, setIsRec] = useState(false);
  const [quizAnswer, setQA] = useState('');
  const [quiz, setQuiz] = useState<QuizState>({ status: 'idle', tries: 0 });
  const points = totalXp(useProgressSnapshot().doc);
  const [speaking, setSpeaking] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const mRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audCtxRef = useRef<AudioContext | null>(null);
  const audSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const circuit = useCircuitCtx();

  // A new step starts at the top of the card (so a theory step's illustration is seen); replies scroll down.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [shown]);
  useEffect(() => {
    if (msgs.length === 0 && quiz.status === 'idle') return;
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, quiz.status]);

  // A tutor reply or quiz verdict tells the mobile tab bar to show its new-message dot.
  const announcedRef = useRef(0);
  useEffect(() => {
    const last = msgs[msgs.length - 1];
    if (msgs.length > announcedRef.current && last && (last.role === 'ai' || last.role === 'good' || last.role === 'bad')) {
      announceTutorMessage();
    }
    announcedRef.current = msgs.length;
  }, [msgs]);


  // ── Audio ───────────────────────────────────────────────────────────────────
  const ttsTokenRef = useRef(0);
  const stopAudio = useCallback(() => {
    ttsTokenRef.current++; // a TTS response that arrives later is dropped
    try { audSrcRef.current?.stop(); } catch { /* already stopped */ }
    audSrcRef.current = null;
    setSpeaking(false);
  }, []);
  // Step, lesson and language changes stop the voice (the session calls this).
  useEffect(() => session.onStopNarration(stopAudio), [session.onStopNarration, stopAudio]);
  useEffect(() => stopAudio, [stopAudio]);

  const playTts = useCallback(async (text: string, l: Lang) => {
    const t = speakable(text);
    if (!t) return;
    stopAudio();
    const token = ttsTokenRef.current;
    setSpeaking(true);
    const buf = await sarvamTts(t, l, session.getSignal());
    if (token !== ttsTokenRef.current) return;
    if (!buf) { setSpeaking(false); return; }
    try {
      if (!audCtxRef.current || audCtxRef.current.state === 'closed') audCtxRef.current = new AudioContext();
      if (audCtxRef.current.state === 'suspended') await audCtxRef.current.resume();
      const decoded = await audCtxRef.current.decodeAudioData(buf);
      if (token !== ttsTokenRef.current) return;
      const src = audCtxRef.current.createBufferSource();
      src.buffer = decoded;
      src.connect(audCtxRef.current.destination);
      src.onended = () => { if (audSrcRef.current === src) { audSrcRef.current = null; setSpeaking(false); } };
      audSrcRef.current = src;
      src.start();
    } catch {
      setSpeaking(false);
    }
  }, []);

  // ── Show a step (translate if needed, then optionally speak) ────────────────
  const showTokRef = useRef(0);
  const showStep = useCallback(async (l: UstaadLesson, idx: number, lg: Lang, speak: boolean, signal: AbortSignal) => {
    const tok = ++showTokRef.current; // a newer showStep (step or language change) supersedes this one
    const s = l.steps[idx];
    setQuiz({ status: 'idle', tries: 0 });
    setQA('');
    if (!s) { setShown(null); return; }
    setShown({ heading: s.heading, content: s.content });
    if (lg !== 'en-IN') {
      setTranslating(true);
      const [h, c] = await Promise.all([sarvamTranslate(s.heading, lg, signal), translateLong(s.content, lg, signal)]);
      if (tok !== showTokRef.current || signal.aborted) return;
      setTranslating(false);
      setShown({ heading: h, content: c });
      if (speak) playTts(`${h}. ${c}`, lg);
    } else {
      setTranslating(false);
      if (speak) playTts(`${s.heading}. ${s.content}`, lg);
    }
  }, [playTts]);

  // The session's current step drives what is shown. `seq` changes on every start/goto/restore.
  // Reload restores silently (origin 'restore'); only an explicit start/goto may auto-narrate.
  const langRef = useRef(lang);
  const voiceRef = useRef(autoVoice);
  useEffect(() => { langRef.current = lang; voiceRef.current = autoVoice; }, [lang, autoVoice]);
  const lastStartRef = useRef(-1);
  useEffect(() => {
    if (lastStartRef.current !== session.startId) { lastStartRef.current = session.startId; setMsgs([]); }
    if (!lesson) { setShown(null); return; }
    const speak = voiceRef.current && session.origin === 'user';
    void showStep(lesson, step, langRef.current, speak, session.getSignal());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.seq]);

  const changeLang = (l: Lang) => {
    setLang(l);
    localStorage.setItem('ustaad-lang', l);
    void setUstaadLanguage(l);
    stopAudio();
    if (lesson) void showStep(lesson, step, l, false, session.getSignal());
  };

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
    setAutoVoice(v);
    localStorage.setItem('ustaad-voice', v ? 'on' : 'off');
    if (!v) stopAudio();
  };

  const goToStep = (idx: number) => {
    if (!lesson) return;
    session.goto(idx); // persists, aborts this step's requests and stops narration
    if (idx >= lesson.steps.length) {
      void completeLesson(lesson.id).then((earned) => {
        const text = earned
          ? `Topic ${lesson.num} complete! +${earned} XP.`
          : `Topic ${lesson.num} complete again. Nice revision!`;
        setMsgs(p => [...p, { id: uid(), role: 'good', text }]);
        if (autoVoice) void sarvamTranslate(text, lang, session.getSignal()).then(t => playTts(t, lang));
      });
    }
  };
  // ── Chat with Sarvam 105B ───────────────────────────────────────────────────
  const ask = useCallback(async (text: string, shownAs?: string) => {
    if (!text.trim() || busy) return;
    const tid = uid();
    setMsgs(p => [...p, { id: uid(), role: 'user', text: shownAs ?? text.trim() }, { id: tid, role: 'thinking', text: 'Ustaad is thinking…' }]);
    setInput('');
    if (taRef.current) taRef.current.style.height = 'auto';
    setBusy(true);
    const s = lesson?.steps[step];
    const signal = session.getSignal();
    const reply = await sarvamChat(`${text}\n\nReply in ${LANG_NAMES[lang]}.`, lang, {
      ...circuit,
      lesson_title: lesson ? `Topic ${lesson.num}: ${lesson.title}` : undefined,
      step_type: s?.type,
      current_step: s ? `${s.heading}: ${s.content.slice(0, 400)}` : undefined,
    }, signal);
    setBusy(false);
    // The learner moved to another step or lesson: this answer no longer belongs here.
    if (signal.aborted) { setMsgs(p => p.filter(m => m.id !== tid)); return; }
    setMsgs(p => [...p.filter(m => m.id !== tid), { id: uid(), role: 'ai', text: reply }]);
    if (autoVoice) playTts(reply, lang);
  }, [busy, lang, circuit, lesson, step, autoVoice, playTts, session]);

  const explainStep = () => {
    const s = lesson?.steps[step];
    if (!s || !lesson) return;
    ask(
      `I am a beginner on Topic ${lesson.num} "${lesson.title}", step "${s.heading}". ` +
      `Explain this step again in simple words with a real-life example from India. Step text: ${s.content}`,
      'Explain this step more simply',
    );
  };

  // ── Quiz graded by Sarvam Prism ─────────────────────────────────────────────
  const submitQuiz = async () => {
    const s = lesson?.steps[step];
    if (!s || !quizAnswer.trim() || quiz.status === 'checking') return;
    setQuiz(q => ({ ...q, status: 'checking' }));
    setMsgs(p => [...p, { id: uid(), role: 'user', text: quizAnswer }]);
    const signal = session.getSignal();
    const res = await sarvamScoreQuiz(s.content, quizAnswer, s.keywords ?? [], signal);
    if (signal.aborted) return; // step changed while grading
    const tries = quiz.tries + 1;
    if (res.correct) {
      setQuiz({ status: 'right', tries });
      const msg = 'Correct! Well done.';
      setMsgs(p => [...p, { id: uid(), role: 'good', text: `✓ ${msg}` }]);
      if (autoVoice) void sarvamTranslate(msg, lang).then(t => playTts(t, lang));
    } else {
      setQuiz({ status: 'wrong', tries });
      setMsgs(p => [...p, { id: uid(), role: 'bad', text: '✗ Not quite. Here is a hint:' }]);
      const answerSent = quizAnswer;
      setQA('');
      await ask(
        `The quiz question was: ${s.content}\nMy answer was: "${answerSent}" and it was marked wrong. ` +
        `Explain gently what I misunderstood and give me one hint, but do not tell me the final answer.`,
        'Why was my answer wrong?',
      );
    }
  };

  // ── Voice input with Sarvam Saaras ─────────────────────────────────────────
  const startRec = async () => {
    try { streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { setVst('Microphone blocked. Please type instead.'); return; }
    chunksRef.current = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    const mr = new MediaRecorder(streamRef.current!, mime ? { mimeType: mime } : {});
    mRecRef.current = mr;
    mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.start(100);
    setIsRec(true);
    setVst('🔴 Listening… release to send');
  };
  const stopRec = async () => {
    const mr = mRecRef.current;
    if (!mr || mr.state === 'inactive') return;
    setIsRec(false);
    setVst('Transcribing with Saaras…');
    await new Promise<void>(res => { mr.onstop = () => res(); mr.stop(); });
    streamRef.current?.getTracks().forEach(t => t.stop());
    const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
    if (blob.size < 1000) { setVst('Too short. Hold the mic button while you speak.'); return; }
    const fd = new FormData();
    fd.append('audio', blob, 'speech.webm');
    fd.append('lang', lang);
    try {
      const r = await fetch('/api/ustaad/stt', { method: 'POST', body: fd });
      const d = await r.json();
      if (d.transcript) {
        setVst('');
        if (lesson?.steps[step]?.type === 'quiz' && quiz.status !== 'right') setQA(d.transcript);
        else ask(d.transcript);
      } else setVst('Could not hear you. Please try again or type.');
    } catch { setVst('Voice is unavailable right now. Please type.'); }
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  const cur = lesson?.steps[step];
  const nextLesson = lesson ? LESSONS.find(l => l.num === lesson.num + 1) : undefined;
  const locLesson = lesson ? localizeLesson(lesson, toLng(lang)) : null;
  const locNext = nextLesson ? localizeLesson(nextLesson, toLng(lang)) : null;
  const canAdvance = cur && (cur.type !== 'quiz' || quiz.status === 'right' || quiz.tries >= 2);

  return (
    <div className={fill ? 'ustaad-panel ustaad-panel--fill' : 'ustaad-panel'} style={fill ? undefined : { width: PANEL_WIDTH }}>
      <div className="ustaad-header">
        <span className="ustaad-logo">उस्ताद</span>
        <span className="ustaad-points" title="Your points">⭐ {points}</span>
        <div className="ustaad-lang-group">
          {(['en-IN', 'hi-IN', 'ta-IN'] as Lang[]).map(l => (
            <button key={l} className={`ustaad-lang-btn${lang === l ? ' active' : ''}`} onClick={() => changeLang(l)} title={LANG_NAMES[l]}>
              {LANG_SHORT[l]}
            </button>
          ))}
        </div>
        <button className={`ustaad-icon-btn${autoVoice ? ' on' : ''}`} onClick={toggleVoice}
          title={autoVoice ? 'Voice on: Ustaad reads each step aloud (Bulbul)' : 'Voice off'}>
          {autoVoice ? '🔊' : '🔇'}
        </button>
        {onClose && <button className="ustaad-close-btn" onClick={onClose} title="Hide panel">✕</button>}
      </div>

      {lesson && (
        <div className="ustaad-lesson-bar">
          <div className="ustaad-lesson-title">
            <span>Topic {lesson.num} · {locLesson?.title ?? lesson.title}{locLesson?.fallback && <> <EnglishMarker /></>}</span>
            <button className="ustaad-link-btn" onClick={openLessonPicker}>All topics</button>
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            {lesson.steps.map((s, i) => (
              <button key={i} onClick={() => goToStep(i)} title={s.heading} className="ustaad-step-dot"
                style={{ background: i <= step ? STEP_BADGE[s.type].color : 'var(--wb-4)', opacity: i === step ? 1 : i < step ? 0.55 : 0.3 }} />
            ))}
          </div>
          <div className="ustaad-step-count">
            {isComplete ? 'Topic complete' : `Step ${step + 1} of ${lesson.steps.length}`}
          </div>
        </div>
      )}

      <div className="ustaad-body" ref={bodyRef}>
        {!lesson && (
          <div className="ustaad-welcome">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Namaste! I'm Ustaad 👋</div>
            I teach electronics and Arduino step by step, in English, हिंदी or தமிழ். Pick a topic and I will
            explain each idea, help you wire it, walk through the code and check your answers.
            <button className="ustaad-primary-btn" style={{ marginTop: 12 }} onClick={openLessonPicker}>
              📚 Choose a topic
            </button>
          </div>
        )}

        {session.loadError && (
          <div className="ustaad-error-pill" role="alert">
            <strong>The topic circuit could not be loaded</strong>
            <span style={{ fontSize: 11 }}>{session.loadError}</span>
            {lesson && (
              <button className="ustaad-chip-btn" style={{ marginTop: 6 }} onClick={() => void session.start(lesson.id, step)}>
                Retry
              </button>
            )}
          </div>
        )}

        {cur && shown && !isComplete && (
          <div className="ustaad-step-card" style={{ borderLeftColor: STEP_BADGE[cur.type].color }}>
            {lesson && cur.type === 'explain' && classifyTopic(lesson) === 'theory' && (
              <div className="ustaad-step-illustration" data-testid="step-illustration">
                <Illustration id={lesson.illustration} size={fill ? 120 : 96} />
              </div>
            )}
            <div className="ustaad-step-head">
              <span className="ustaad-step-badge" style={{ color: STEP_BADGE[cur.type].color, background: `${STEP_BADGE[cur.type].color}18` }}>
                {STEP_BADGE[cur.type].label}
              </span>
              <span className="ustaad-step-heading">{shown.heading}</span>
            </div>
            {translating && <div className="ustaad-hint">Translating with Sarvam Mayura…</div>}
            <div className="ustaad-step-content">{shown.content}</div>

            <div className="ustaad-step-tools">
              <button className="ustaad-chip-btn" onClick={() => speaking ? stopAudio() : playTts(`${shown.heading}. ${shown.content}`, lang)}>
                {speaking ? '⏹ Stop' : '🔊 Listen'}
              </button>
              <button className="ustaad-chip-btn" onClick={explainStep} disabled={busy}>💡 Explain simpler</button>
            </div>

            {cur.type === 'quiz' && quiz.status !== 'right' && (
              <div style={{ marginTop: 10 }}>
                <textarea className="ustaad-quiz-input" value={quizAnswer} onChange={e => setQA(e.target.value)}
                  placeholder="Type your answer (or hold 🎤 to speak it)…"
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submitQuiz(); } }} />
                <button className="ustaad-primary-btn" onClick={() => void submitQuiz()}
                  disabled={!quizAnswer.trim() || quiz.status === 'checking' || busy}>
                  {quiz.status === 'checking' ? 'Checking with Sarvam Prism…' : 'Check answer'}
                </button>
              </div>
            )}

            {canAdvance && (
              <button className="ustaad-next-btn" style={{ background: STEP_BADGE[cur.type].color }}
                onClick={() => goToStep(step + 1)} disabled={busy}>
                {cur.type === 'quiz' && quiz.status !== 'right' ? 'Skip and continue →'
                  : step + 1 < lesson!.steps.length ? 'Next step →' : 'Finish topic ✓'}
              </button>
            )}
            {step > 0 && (
              <button className="ustaad-link-btn" style={{ marginTop: 8 }} onClick={() => goToStep(step - 1)}>← Previous step</button>
            )}
          </div>
        )}

        {isComplete && (
          <div className="ustaad-done-card">
            <div style={{ fontSize: 28 }}>🎉</div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Topic {lesson!.num} complete!</div>
            <div style={{ fontSize: 12, color: 'var(--wb-8)' }}>You have {points} points.</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {nextLesson && (
                <button className="ustaad-primary-btn" onClick={() => void startLesson(nextLesson)}>
                  Next: Topic {nextLesson.num} {locNext?.title ?? nextLesson.title} →
                </button>
              )}
              <button className="ustaad-chip-btn" onClick={openLessonPicker}>All topics</button>
              <button className="ustaad-chip-btn" onClick={() => goToStep(0)}>Repeat</button>
            </div>
          </div>
        )}

        {circuit.compile_error && (
          <div className="ustaad-error-pill">
            <strong>⚠ The code did not compile</strong>
            <span style={{ fontSize: 11, whiteSpace: 'pre-wrap' }}>{circuit.compile_error.slice(0, 160)}</span>
            <button className="ustaad-chip-btn" style={{ marginTop: 6 }} disabled={busy}
              onClick={() => ask(
                `My Arduino sketch failed to compile. Explain this error in simple words, tell me which line to fix and how:\n${circuit.compile_error!.slice(0, 600)}`,
                'Explain my compile error',
              )}>
              🧑‍🏫 Explain error
            </button>
          </div>
        )}

        {msgs.length > 0 && (
          <div className="ustaad-messages">
            {msgs.map(m => (
              <div key={m.id} className={`ustaad-msg ustaad-msg-${m.role}`}>
                {m.role === 'thinking' ? <><span className="ustaad-spin" /> {m.text}</> : m.text}
              </div>
            ))}
          </div>
        )}

        <div className="ustaad-quick-btns">
          {(lesson
            ? ['My circuit does not work', 'Check my wiring', 'Explain the code line by line', 'Give me a practice task']
            : ['What is an LED?', 'What is Arduino?', 'How do I start?']
          ).map(q => (
            <button key={q} className="ustaad-quick-btn" onClick={() => ask(q)} disabled={busy}>{q}</button>
          ))}
        </div>
      </div>

      <div className="ustaad-input-area">
        {vstatus && <div className="ustaad-vstatus">{vstatus}</div>}
        <div className="ustaad-input-row">
          <textarea ref={taRef} className="ustaad-textarea" value={input} rows={1} disabled={busy}
            placeholder={`Ask Ustaad anything in ${LANG_NAMES[lang]}…`}
            onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 100)}px`; }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); } }} />
          <button className={`ustaad-btn ustaad-btn-mic${isRec ? ' recording' : ''}`}
            onMouseDown={e => { e.preventDefault(); if (!isRec) void startRec(); }}
            onMouseUp={e => { e.preventDefault(); if (isRec) void stopRec(); }}
            onMouseLeave={() => { if (isRec) void stopRec(); }}
            onTouchStart={e => { e.preventDefault(); if (!isRec) void startRec(); }}
            onTouchEnd={e => { e.preventDefault(); if (isRec) void stopRec(); }}
            disabled={busy} title="Hold to speak (Sarvam Saaras)">
            {isRec ? '⏹' : '🎤'}
          </button>
          <button className="ustaad-btn ustaad-btn-send" onClick={() => ask(input)} disabled={busy || !input.trim()}>↑</button>
        </div>
        <div className="ustaad-footer">Sarvam 105B · Bulbul · Saaras · Mayura · Prism</div>
      </div>
    </div>
  );
};

// ── Mount: dock on the right of the editor page only ──────────────────────────

function onEditorPage(): boolean {
  // Workspace routes host the tutor inside WorkspaceLayout; the fixed dock is for /editor only.
  if (document.querySelector('[data-ustaad-workspace-layout]')) return false;
  return !!document.querySelector('[data-velxio-slot="agent-chat"]');
}

export const UstaadMount: React.FC = () => {
  const [open, setOpen] = useState(() => localStorage.getItem('ustaad-panel') !== 'closed');
  const [inEditor, setInEditor] = useState(onEditorPage);

  // Velxio is a single-page app: watch for the editor page appearing/disappearing.
  useEffect(() => {
    const check = () => setInEditor(onEditorPage());
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    check();
    return () => obs.disconnect();
  }, []);

  // A lesson being picked always brings the panel back.
  useEffect(() => {
    const on = () => { setOpen(true); localStorage.setItem('ustaad-panel', 'open'); };
    window.addEventListener('ustaad:lesson-loaded', on);
    return () => window.removeEventListener('ustaad:lesson-loaded', on);
  }, []);

  const docked = inEditor && open;
  useEffect(() => {
    document.body.classList.toggle('ustaad-docked', docked);
    document.body.style.setProperty('--ustaad-panel-width', `${PANEL_WIDTH}px`);
    // Velxio's canvas measures itself on resize; tell it the space changed.
    window.dispatchEvent(new Event('resize'));
  }, [docked]);

  const setOpenPersist = (v: boolean) => { setOpen(v); localStorage.setItem('ustaad-panel', v ? 'open' : 'closed'); };

  if (!inEditor) return null;
  return createPortal(
    <>
    <ErrorBoundary label="Topic picker"><InterimLessonPickerHost /></ErrorBoundary>
    {open
      ? <div className="ustaad-dock"><ErrorBoundary label="Ustaad tutor"><UstaadAIPanel onClose={() => setOpenPersist(false)} /></ErrorBoundary></div>
      : <button className="ustaad-toggle-btn" onClick={() => setOpenPersist(true)}>🧑‍🏫 Ustaad AI</button>}
    </>,
    document.body,
  );
};
