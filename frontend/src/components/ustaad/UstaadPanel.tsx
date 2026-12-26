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
import { LESSONS, startLesson, openLessonPicker } from '../editor/NewProjectDialog';
import type { UstaadLesson, LessonStep } from '../editor/NewProjectDialog';
import { completeLesson, totalPoints, getProgress, PROGRESS_EVENT } from './progress';
import './UstaadPanel.css';

type Lang = 'en-IN' | 'hi-IN' | 'ta-IN';
const LANG_NAMES: Record<Lang, string> = { 'en-IN': 'English', 'hi-IN': 'हिंदी', 'ta-IN': 'தமிழ்' };
const LANG_SHORT: Record<Lang, string> = { 'en-IN': 'EN', 'hi-IN': 'हि', 'ta-IN': 'த' };
const CURRENT_KEY = 'ustaad-current-lesson';
const PANEL_WIDTH = 360;

// ── Sarvam calls (all go through the Velxio backend at /api/ustaad) ───────────

async function sarvamChat(message: string, lang: Lang, ctx: Record<string, unknown>): Promise<string> {
  try {
    const r = await fetch('/api/ustaad/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, lang, context: ctx }),
    });
    return (await r.json()).reply ?? 'Could not get a reply.';
  } catch {
    return 'Could not reach the AI server. Check that the Velxio backend is running.';
  }
}

async function sarvamTts(text: string, lang: Lang): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch('/api/ustaad/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 500), lang }),
    });
    return r.ok ? r.arrayBuffer() : null;
  } catch {
    return null;
  }
}

const translationCache = new Map<string, string>();
async function sarvamTranslate(text: string, lang: Lang): Promise<string> {
  if (lang === 'en-IN' || !text.trim()) return text;
  const key = `${lang}|${text}`;
  const hit = translationCache.get(key);
  if (hit) return hit;
  try {
    const r = await fetch('/api/ustaad/translate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, target_lang: lang }),
    });
    const d = await r.json();
    const out = d.error ? text : (d.translated || text);
    if (!d.error) translationCache.set(key, out);
    return out;
  } catch {
    return text;
  }
}

async function sarvamScoreQuiz(question: string, answer: string, keywords: string[]):
  Promise<{ correct: boolean; score: number; fallback?: boolean }> {
  try {
    const r = await fetch('/api/ustaad/score-quiz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer, expected_keywords: keywords }),
    });
    return await r.json();
  } catch {
    const a = answer.toLowerCase();
    return { correct: keywords.some(k => a.includes(k.toLowerCase())), score: 0, fallback: true };
  }
}

/** Mayura translates about 1000 characters per call; translate long text paragraph by paragraph. */
async function translateLong(text: string, lang: Lang): Promise<string> {
  if (lang === 'en-IN') return text;
  if (text.length <= 900) return sarvamTranslate(text, lang);
  const parts = text.split('\n\n');
  const out = await Promise.all(parts.map(p => sarvamTranslate(p, lang)));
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

const UstaadAIPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('ustaad-lang') as Lang) || 'en-IN');
  const [autoVoice, setAutoVoice] = useState(() => localStorage.getItem('ustaad-voice') !== 'off');
  const [lesson, setLesson] = useState<UstaadLesson | null>(null);
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState<{ heading: string; content: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [vstatus, setVst] = useState('');
  const [isRec, setIsRec] = useState(false);
  const [quizAnswer, setQA] = useState('');
  const [quiz, setQuiz] = useState<QuizState>({ status: 'idle', tries: 0 });
  const [points, setPoints] = useState(() => totalPoints());
  const [speaking, setSpeaking] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const mRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audCtxRef = useRef<AudioContext | null>(null);
  const audSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const circuit = useCircuitCtx();

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, shown, quiz.status]);

  useEffect(() => {
    const on = () => setPoints(totalPoints(getProgress()));
    window.addEventListener(PROGRESS_EVENT, on);
    return () => window.removeEventListener(PROGRESS_EVENT, on);
  }, []);

  // ── Audio ───────────────────────────────────────────────────────────────────
  const stopAudio = () => {
    try { audSrcRef.current?.stop(); } catch { /* already stopped */ }
    audSrcRef.current = null;
    setSpeaking(false);
  };

  const playTts = useCallback(async (text: string, l: Lang) => {
    const t = speakable(text);
    if (!t) return;
    stopAudio();
    setSpeaking(true);
    const buf = await sarvamTts(t, l);
    if (!buf) { setSpeaking(false); return; }
    try {
      if (!audCtxRef.current || audCtxRef.current.state === 'closed') audCtxRef.current = new AudioContext();
      if (audCtxRef.current.state === 'suspended') await audCtxRef.current.resume();
      const decoded = await audCtxRef.current.decodeAudioData(buf);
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
  const showStep = useCallback(async (l: UstaadLesson, idx: number, lg: Lang, speak: boolean) => {
    const s = l.steps[idx];
    setQuiz({ status: 'idle', tries: 0 });
    setQA('');
    if (!s) { setShown(null); return; }
    setShown({ heading: s.heading, content: s.content });
    if (lg !== 'en-IN') {
      setTranslating(true);
      const [h, c] = await Promise.all([sarvamTranslate(s.heading, lg), translateLong(s.content, lg)]);
      setTranslating(false);
      setShown({ heading: h, content: c });
      if (speak) playTts(`${h}. ${c}`, lg);
    } else if (speak) {
      playTts(`${s.heading}. ${s.content}`, lg);
    }
  }, [playTts]);

  const openLesson = useCallback((l: UstaadLesson, stepIdx = 0) => {
    setLesson(l);
    setStep(stepIdx);
    setMsgs([]);
    sessionStorage.setItem(CURRENT_KEY, JSON.stringify({ id: l.id, step: stepIdx }));
    void showStep(l, stepIdx, lang, autoVoice);
  }, [showStep, lang, autoVoice]);

  // A lesson was picked → start it. Uses a ref so the listener never goes stale.
  const openRef = useRef(openLesson);
  openRef.current = openLesson;
  useEffect(() => {
    const on = (e: Event) => {
      const l = (e as CustomEvent<UstaadLesson>).detail;
      if (l?.steps) openRef.current(l, 0);
    };
    window.addEventListener('ustaad:lesson-loaded', on);
    return () => window.removeEventListener('ustaad:lesson-loaded', on);
  }, []);

  // After a page reload, show the lesson that was open (the canvas is restored by Velxio).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(CURRENT_KEY) || 'null') as { id: string; step: number } | null;
      const l = saved && LESSONS.find(x => x.id === saved.id);
      if (l) {
        setLesson(l);
        setStep(saved!.step);
        void showStep(l, saved!.step, lang, false);
      }
    } catch { /* nothing saved */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLang = (l: Lang) => {
    setLang(l);
    localStorage.setItem('ustaad-lang', l);
    stopAudio();
    if (lesson) void showStep(lesson, step, l, false);
  };

  const toggleVoice = () => {
    const v = !autoVoice;
    setAutoVoice(v);
    localStorage.setItem('ustaad-voice', v ? 'on' : 'off');
    if (!v) stopAudio();
  };

  const goToStep = (idx: number) => {
    if (!lesson) return;
    stopAudio();
    setStep(idx);
    sessionStorage.setItem(CURRENT_KEY, JSON.stringify({ id: lesson.id, step: idx }));
    if (idx < lesson.steps.length) {
      void showStep(lesson, idx, lang, autoVoice);
    } else {
      const earned = completeLesson(lesson.id);
      const text = earned
        ? `Lesson ${lesson.num} complete! +${earned} points.`
        : `Lesson ${lesson.num} complete again. Nice revision!`;
      setMsgs(p => [...p, { id: uid(), role: 'good', text }]);
      if (autoVoice) void sarvamTranslate(text, lang).then(t => playTts(t, lang));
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
    const reply = await sarvamChat(`${text}\n\nReply in ${LANG_NAMES[lang]}.`, lang, {
      ...circuit,
      lesson_title: lesson ? `Lesson ${lesson.num}: ${lesson.title}` : undefined,
      step_type: s?.type,
      current_step: s ? `${s.heading}: ${s.content.slice(0, 400)}` : undefined,
    });
    setMsgs(p => [...p.filter(m => m.id !== tid), { id: uid(), role: 'ai', text: reply }]);
    setBusy(false);
    if (autoVoice) playTts(reply, lang);
  }, [busy, lang, circuit, lesson, step, autoVoice, playTts]);

  const explainStep = () => {
    const s = lesson?.steps[step];
    if (!s || !lesson) return;
    ask(
      `I am a beginner on Lesson ${lesson.num} "${lesson.title}", step "${s.heading}". ` +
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
    const res = await sarvamScoreQuiz(s.content, quizAnswer, s.keywords ?? []);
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
  const isComplete = !!lesson && step >= lesson.steps.length;
  const nextLesson = lesson ? LESSONS.find(l => l.num === lesson.num + 1) : undefined;
  const canAdvance = cur && (cur.type !== 'quiz' || quiz.status === 'right' || quiz.tries >= 2);

  return (
    <div className="ustaad-panel" style={{ width: PANEL_WIDTH }}>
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
        <button className="ustaad-close-btn" onClick={onClose} title="Hide panel">✕</button>
      </div>

      {lesson && (
        <div className="ustaad-lesson-bar">
          <div className="ustaad-lesson-title">
            <span>L{lesson.num} · {lesson.title}</span>
            <button className="ustaad-link-btn" onClick={openLessonPicker}>All lessons</button>
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            {lesson.steps.map((s, i) => (
              <button key={i} onClick={() => goToStep(i)} title={s.heading} className="ustaad-step-dot"
                style={{ background: i <= step ? STEP_BADGE[s.type].color : 'var(--wb-4)', opacity: i === step ? 1 : i < step ? 0.55 : 0.3 }} />
            ))}
          </div>
          <div className="ustaad-step-count">
            {isComplete ? 'Lesson complete' : `Step ${step + 1} of ${lesson.steps.length}`}
          </div>
        </div>
      )}

      <div className="ustaad-body" ref={bodyRef}>
        {!lesson && (
          <div className="ustaad-welcome">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Namaste! I'm Ustaad 👋</div>
            I teach electronics and Arduino step by step, in English, हिंदी or தமிழ். Pick a lesson and I will
            explain each idea, help you wire it, walk through the code and check your answers.
            <button className="ustaad-primary-btn" style={{ marginTop: 12 }} onClick={openLessonPicker}>
              📚 Choose a lesson
            </button>
          </div>
        )}

        {cur && shown && !isComplete && (
          <div className="ustaad-step-card" style={{ borderLeftColor: STEP_BADGE[cur.type].color }}>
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
                  : step + 1 < lesson!.steps.length ? 'Next step →' : 'Finish lesson ✓'}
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
            <div style={{ fontWeight: 700, fontSize: 14 }}>Lesson {lesson!.num} complete!</div>
            <div style={{ fontSize: 12, color: 'var(--wb-8)' }}>You have {points} points.</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {nextLesson && (
                <button className="ustaad-primary-btn" onClick={() => void startLesson(nextLesson)}>
                  Next: L{nextLesson.num} {nextLesson.title} →
                </button>
              )}
              <button className="ustaad-chip-btn" onClick={openLessonPicker}>All lessons</button>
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
            ? ['My circuit does not work', 'Check my wiring', 'Explain the code line by line', 'Give me a challenge']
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
    open
      ? <div className="ustaad-dock"><UstaadAIPanel onClose={() => setOpenPersist(false)} /></div>
      : <button className="ustaad-toggle-btn" onClick={() => setOpenPersist(true)}>🧑‍🏫 Ustaad AI</button>,
    document.body,
  );
};
