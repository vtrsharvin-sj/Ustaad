/**
 * UstaadPanel.tsx
 * Drives the step-by-step lesson flow inside Velxio.
 * When a lesson is selected from the picker, this panel:
 *  1. Auto-reads the first step aloud in the learner's language
 *  2. Shows step content with a "Next" button
 *  3. Loads each step type (explain, wire, code, run, quiz) with guidance
 *  4. Keeps a free-form AI chat so the learner can ask anything at any time
 */

import React, { useState, useRef, useEffect, useCallback, createPortal } from 'react';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import { LESSONS } from '../editor/NewProjectDialog';
import type { UstaadLesson, LessonStep } from '../editor/NewProjectDialog';
import './UstaadPanel.css';

type Lang = 'en-IN' | 'hi-IN' | 'ta-IN';
const LANG_NAMES: Record<Lang, string> = { 'en-IN':'English', 'hi-IN':'हिंदी', 'ta-IN':'தமிழ்' };

// ── API ────────────────────────────────────────────────────────────────────

async function sarvamChat(message: string, lang: Lang, ctx: Record<string,unknown>): Promise<string> {
  try {
    const r = await fetch('/api/ustaad/chat', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ message, lang, context: ctx }),
    });
    return (await r.json()).reply ?? 'Could not get a reply.';
  } catch { return 'Could not reach the AI server. Check that the backend is running.'; }
}

async function sarvamTts(text: string, lang: Lang): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch('/api/ustaad/tts', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ text: text.slice(0, 400), lang }),
    });
    return r.ok ? r.arrayBuffer() : null;
  } catch { return null; }
}

// ── Circuit context ────────────────────────────────────────────────────────

function useCircuitCtx() {
  const boards     = useSimulatorStore(s => s.boards);
  const components = useSimulatorStore(s => s.components);
  const wires      = useSimulatorStore(s => s.wires);
  const files      = useEditorStore(s => s.files);
  const logs       = useCompileLogsStore(s => s.logs);
  const bid        = useSimulatorStore(s => s.activeBoardId);
  const board      = boards.find(b => b.id === bid) ?? boards[0];
  return {
    board:         board?.boardKind ?? 'Arduino Uno',
    components:    components.slice(0,20).map(c => c.metadataId),
    wires:         wires.filter(w=>!w.bb).slice(0,20)
                     .map(w=>`${w.start.componentId}:${w.start.pinName}→${w.end.componentId}:${w.end.pinName}`),
    sketch:        (files.find(f=>f.name.endsWith('.ino'))?.content??'').slice(0,500),
    compile_error: logs.filter(l=>l.type==='error').slice(-2).map(l=>l.message).join('\n')||undefined,
  };
}

// ── Step type badge ────────────────────────────────────────────────────────

const STEP_BADGE: Record<LessonStep['type'], { label: string; color: string }> = {
  explain: { label:'📖 Read',    color:'#7c6af7' },
  wire:    { label:'🔌 Wire',    color:'#06b6d4' },
  code:    { label:'💻 Code',    color:'#22c55e' },
  run:     { label:'▶ Run',      color:'#f97316' },
  quiz:    { label:'📝 Quiz',    color:'#ec4899' },
};

// ── Chat message ───────────────────────────────────────────────────────────

interface Msg { id:string; role:'user'|'ai'|'thinking'; text:string; }

// ── Main AI panel ──────────────────────────────────────────────────────────

const UstaadAIPanel: React.FC<{ onClose:()=>void }> = ({ onClose }) => {
  const [lang, setLang]   = useState<Lang>(() => (localStorage.getItem('ustaad-lang') as Lang) ?? 'en-IN');
  const [lesson, setLesson] = useState<UstaadLesson|null>(null);
  const [step, setStep]   = useState(0);
  const [msgs, setMsgs]   = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy]   = useState(false);
  const [vstatus, setVst] = useState('');
  const [isRec, setIsRec] = useState(false);
  const [quizAnswer, setQA] = useState('');

  const bodyRef   = useRef<HTMLDivElement>(null);
  const taRef     = useRef<HTMLTextAreaElement>(null);
  const mRecRef   = useRef<MediaRecorder|null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream|null>(null);
  const audCtxRef = useRef<AudioContext|null>(null);
  const circuit   = useCircuitCtx();

  // Auto-scroll messages
  useEffect(() => { bodyRef.current?.scrollTo({top:bodyRef.current.scrollHeight,behavior:'smooth'}); }, [msgs]);

  // Load lesson when session storage changes (picker closed → new lesson loaded)
  useEffect(() => {
    const checkLesson = () => {
      const autostart = sessionStorage.getItem('ustaad_autostart');
      const lid = sessionStorage.getItem('ustaad_lesson_id');
      if (autostart === '1' && lid) {
        sessionStorage.removeItem('ustaad_autostart');
        const found = LESSONS.find(l => l.id === lid);
        if (found) {
          setLesson(found);
          setStep(0);
          setMsgs([]);
          setTimeout(() => speakStep(found, 0, lang), 600);
        }
      }
    };
    checkLesson();
    const timer = setInterval(checkLesson, 500);
    return () => clearInterval(timer);
  }, [lang]);

  // ── Speak a step ──────────────────────────────────────────────────────────
  const speakStep = async (l: UstaadLesson, stepIdx: number, currentLang: Lang) => {
    const s = l.steps[stepIdx];
    if (!s) return;

    const badge = STEP_BADGE[s.type];
    const thinkId = `t${Date.now()}`;
    setMsgs(p => [...p, { id:thinkId, role:'thinking', text:'Let me explain this…' }]);
    setBusy(true);

    // Ask Sarvam to explain this step in the learner's language
    const prompt = `You are Ustaad, a friendly electronics teacher. ` +
      `The student is on Lesson ${l.num}: "${l.title}". ` +
      `Current step (${s.type}): "${s.heading}". ` +
      `Step content: ${s.content} ` +
      `Please explain this step clearly in ${LANG_NAMES[currentLang]}. ` +
      `Be friendly, encouraging, and concise (3–5 sentences max). ` +
      `If this is a wire step, tell them exactly what to connect. ` +
      `If this is a code step, highlight the most important line. ` +
      `If this is a quiz step, ask the question and wait for their answer.`;

    const reply = await sarvamChat(prompt, currentLang, {
      ...circuit, lesson_title: l.title, step_type: s.type,
    });

    setMsgs(p => [...p.filter(m=>m.id!==thinkId), { id:`a${Date.now()}`, role:'ai', text:reply }]);
    setBusy(false);
    playTts(reply, currentLang);
  };

  const playTts = async (text: string, l: Lang) => {
    const buf = await sarvamTts(text, l);
    if (!buf) return;
    try {
      if (!audCtxRef.current || audCtxRef.current.state==='closed')
        audCtxRef.current = new AudioContext();
      const decoded = await audCtxRef.current.decodeAudioData(buf);
      const src = audCtxRef.current.createBufferSource();
      src.buffer = decoded; src.connect(audCtxRef.current.destination); src.start();
    } catch {}
  };

  const setLangAndStore = (l: Lang) => {
    setLang(l); localStorage.setItem('ustaad-lang', l);
  };

  // ── Next step ─────────────────────────────────────────────────────────────
  const goNextStep = () => {
    if (!lesson) return;
    const next = step + 1;
    if (next < lesson.steps.length) {
      setStep(next);
      speakStep(lesson, next, lang);
    } else {
      // Lesson complete
      setStep(lesson.steps.length);
      const done = `Lesson ${lesson.num} complete! Well done! You have finished: ${lesson.title}.`;
      setMsgs(p => [...p, { id:`done${Date.now()}`, role:'ai', text:done }]);
      playTts(done, lang);
    }
  };

  // ── Free chat ─────────────────────────────────────────────────────────────
  const sendChat = useCallback(async (text: string) => {
    if (!text.trim() || busy) return;
    const uid = `u${Date.now()}`, tid = `t${Date.now()}`;
    setMsgs(p => [...p, {id:uid,role:'user',text:text.trim()}, {id:tid,role:'thinking',text:'Thinking…'}]);
    setInput(''); if(taRef.current) taRef.current.style.height='auto';
    setBusy(true);
    const ctx = {
      ...circuit,
      lesson_title: lesson?.title,
      current_step: lesson?.steps[step]?.heading,
    };
    const reply = await sarvamChat(
      `${text} Reply in ${LANG_NAMES[lang]}.`, lang, ctx,
    );
    setMsgs(p => [...p.filter(m=>m.id!==tid), {id:`a${Date.now()}`,role:'ai',text:reply}]);
    setBusy(false);
    playTts(reply, lang);
  }, [busy, lang, circuit, lesson, step]);

  // ── Voice ─────────────────────────────────────────────────────────────────
  const startRec = async () => {
    try { streamRef.current = await navigator.mediaDevices.getUserMedia({audio:true}); }
    catch { setVst('Microphone denied — please type.'); return; }
    chunksRef.current=[];
    const mime = MediaRecorder.isTypeSupported('audio/webm')?'audio/webm':'';
    const mr = new MediaRecorder(streamRef.current!, mime?{mimeType:mime}:{});
    mRecRef.current=mr;
    mr.ondataavailable=e=>{if(e.data.size>0)chunksRef.current.push(e.data);};
    mr.start(100); setIsRec(true); setVst('🔴 Recording…');
  };
  const stopRec = async () => {
    const mr=mRecRef.current; if(!mr||mr.state==='inactive') return;
    setIsRec(false); setVst('Processing…');
    await new Promise<void>(res=>{mr.onstop=()=>res(); mr.stop();});
    streamRef.current?.getTracks().forEach(t=>t.stop());
    const blob=new Blob(chunksRef.current,{type:mr.mimeType||'audio/webm'});
    if(blob.size<100){setVst('Too short — try again.'); return;}
    const fd=new FormData(); fd.append('audio',blob,'r.webm'); fd.append('lang',lang);
    try {
      const r=await fetch('/api/ustaad/stt',{method:'POST',body:fd});
      const d=await r.json();
      if(d.transcript){setVst(`Heard: "${d.transcript.slice(0,40)}…"`); sendChat(d.transcript);}
      else setVst('Could not hear you — please type.');
    } catch { setVst('Voice unavailable.'); }
  };

  const currentStep = lesson?.steps[step];
  const isComplete  = lesson && step >= lesson.steps.length;
  const hasError    = !!circuit.compile_error;

  return (
    <div className="ustaad-panel">

      {/* Header */}
      <div className="ustaad-header">
        <span className="ustaad-logo">उस्ताद</span>
        {lesson && (
          <span style={{fontSize:11,color:'var(--wb-8)',flex:1,overflow:'hidden',
            textOverflow:'ellipsis',whiteSpace:'nowrap',marginLeft:6}}>
            L{lesson.num} · {lesson.title}
          </span>
        )}
        <div className="ustaad-lang-group">
          {(['en-IN','hi-IN','ta-IN'] as Lang[]).map(l=>(
            <button key={l} className={`ustaad-lang-btn${lang===l?' active':''}`}
              onClick={()=>setLangAndStore(l)} title={LANG_NAMES[l]}>
              {l==='en-IN'?'EN':l==='hi-IN'?'हि':'த'}
            </button>
          ))}
        </div>
        <button className="ustaad-close-btn" onClick={onClose}>✕</button>
      </div>

      {/* Step progress bar */}
      {lesson && (
        <div style={{padding:'8px 12px 0',flexShrink:0}}>
          <div style={{display:'flex',gap:3}}>
            {lesson.steps.map((s,i)=>{
              const color = STEP_BADGE[s.type].color;
              return (
                <div key={i} style={{
                  flex:1, height:4, borderRadius:2,
                  background: i < step ? color : i===step ? color : 'var(--wb-4)',
                  opacity: i===step?1:i<step?0.6:0.3,
                  transition:'all 0.3s',
                }}/>
              );
            })}
          </div>
          <div style={{fontSize:10,color:'var(--wb-7)',marginTop:4}}>
            {isComplete ? 'Lesson complete!' : `Step ${step+1} of ${lesson.steps.length} — ${currentStep?.heading}`}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="ustaad-body" ref={bodyRef}>

        {/* No lesson loaded yet */}
        {!lesson && (
          <div className="ustaad-msg ustaad-msg-ai">
            👋 Hi! I'm Ustaad — your electronics teacher inside Velxio.{'\n\n'}
            Click the ← Modules button (top-left of the editor toolbar) or{'\n'}
            use File → New workspace to open the lesson picker.{'\n\n'}
            Select any lesson and I'll walk you through it step by step in {LANG_NAMES[lang]}.
          </div>
        )}

        {/* Current step card */}
        {currentStep && !isComplete && (
          <div style={{
            background:'var(--color-bg-inset)',
            border:`1px solid ${STEP_BADGE[currentStep.type].color}40`,
            borderLeft:`3px solid ${STEP_BADGE[currentStep.type].color}`,
            borderRadius:8, padding:'12px 14px', flexShrink:0,
          }}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <span style={{
                fontSize:11,fontWeight:700,
                color:STEP_BADGE[currentStep.type].color,
                background:`${STEP_BADGE[currentStep.type].color}18`,
                padding:'2px 8px',borderRadius:10,
              }}>
                {STEP_BADGE[currentStep.type].label}
              </span>
              <span style={{fontSize:13,fontWeight:600,color:'var(--color-fg-default)'}}>
                {currentStep.heading}
              </span>
            </div>
            <div style={{fontSize:13,color:'var(--wb-9)',lineHeight:1.6,whiteSpace:'pre-wrap'}}>
              {currentStep.content}
            </div>
            {/* Quiz input */}
            {currentStep.type === 'quiz' && (
              <div style={{marginTop:10}}>
                <textarea
                  value={quizAnswer}
                  onChange={e=>setQA(e.target.value)}
                  placeholder="Type your answer here…"
                  style={{
                    width:'100%',background:'var(--color-bg-canvas)',
                    border:'1px solid var(--color-border-default)',
                    borderRadius:6,color:'var(--color-fg-default)',
                    padding:'8px',fontSize:12,fontFamily:'inherit',
                    resize:'vertical',minHeight:60,marginBottom:8,
                  }}/>
                <button onClick={()=>{
                  if(quizAnswer.trim()) sendChat(`My answer to the quiz question "${currentStep.content.split('?')[0]}?" is: ${quizAnswer}`);
                  setQA('');
                  setTimeout(goNextStep, 1500);
                }} style={{
                  background:'var(--color-action-primary)',color:'white',
                  border:'none',borderRadius:6,padding:'7px 16px',
                  fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit',
                }}>
                  Submit answer
                </button>
              </div>
            )}
            {/* Next button (non-quiz steps) */}
            {currentStep.type !== 'quiz' && (
              <button onClick={goNextStep} disabled={busy} style={{
                marginTop:12,
                background:`${STEP_BADGE[currentStep.type].color}`,
                color:'white',border:'none',borderRadius:6,
                padding:'7px 18px',fontSize:12,fontWeight:600,
                cursor:busy?'not-allowed':'pointer',opacity:busy?0.5:1,
                fontFamily:'inherit',
              }}>
                {step+1 < (lesson?.steps.length??0) ? 'Next step →' : 'Finish lesson ✓'}
              </button>
            )}
          </div>
        )}

        {/* Compile error */}
        {hasError && (
          <div className="ustaad-error-pill">
            <strong>⚠ Compile error</strong>
            <span style={{fontSize:11}}>{circuit.compile_error!.slice(0,80)}…</span>
            <button className="ustaad-btn" style={{marginTop:5,fontSize:11,padding:'3px 8px'}}
              onClick={()=>sendChat(`Explain this compile error in simple terms:\n${circuit.compile_error!.slice(0,300)}`)}>
              Explain error
            </button>
          </div>
        )}

        {/* Chat messages */}
        <div className="ustaad-messages">
          {msgs.map(m=>(
            <div key={m.id} className={
              m.role==='user'    ?'ustaad-msg ustaad-msg-user':
              m.role==='thinking'?'ustaad-msg ustaad-msg-thinking':
                                   'ustaad-msg ustaad-msg-ai'
            }>
              {m.role==='thinking'?<><span className="ustaad-spin"/> {m.text}</>:m.text}
            </div>
          ))}
        </div>

        {/* Quick prompts */}
        <div className="ustaad-quick-btns" style={{marginTop:4}}>
          {['I have a doubt','Why is my LED not lighting?','Explain the code','What went wrong?'].map(q=>(
            <button key={q} className="ustaad-quick-btn" onClick={()=>sendChat(q)}>{q}</button>
          ))}
        </div>

      </div>

      {/* Input */}
      <div className="ustaad-input-area">
        {vstatus && <div className="ustaad-vstatus">{vstatus}</div>}
        <div className="ustaad-input-row">
          <textarea ref={taRef} className="ustaad-textarea" value={input} rows={1}
            disabled={busy} placeholder={`Ask anything in ${LANG_NAMES[lang]}…`}
            onChange={e=>{setInput(e.target.value);e.target.style.height='auto';e.target.style.height=`${Math.min(e.target.scrollHeight,100)}px`;}}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat(input);}}}
          />
          <button className={`ustaad-btn ustaad-btn-mic${isRec?' recording':''}`}
            onMouseDown={e=>{e.preventDefault();if(!isRec)startRec();}}
            onMouseUp={e=>{e.preventDefault();if(isRec)stopRec();}}
            onMouseLeave={()=>{if(isRec)stopRec();}}
            onTouchStart={e=>{e.preventDefault();if(!isRec)startRec();}}
            onTouchEnd={e=>{e.preventDefault();if(isRec)stopRec();}}
            disabled={busy} title="Hold to speak">
            {isRec?'⏹':'🎤'}
          </button>
          <button className="ustaad-btn ustaad-btn-send"
            onClick={()=>sendChat(input)} disabled={busy||!input.trim()}>↑</button>
        </div>
      </div>

    </div>
  );
};

// ── Mount ──────────────────────────────────────────────────────────────────

export const UstaadMount: React.FC = () => {
  const [panelOpen, setPanelOpen] = useState(true);
  const [slot, setSlot]           = useState<Element|null>(null);

  useEffect(()=>{
    const find = ()=>{
      const el = document.querySelector('[data-velxio-slot="agent-chat"]');
      if(el) setSlot(el);
    };
    find();
    [100,300,700,1500].forEach(ms=>setTimeout(find,ms));
  },[]);

  return (
    <>
      {!panelOpen && (
        <button className="ustaad-toggle-btn" onClick={()=>setPanelOpen(true)}>
          Ustaad AI
        </button>
      )}
      {panelOpen && slot && createPortal(
        <UstaadAIPanel onClose={()=>setPanelOpen(false)}/>,
        slot,
      )}
    </>
  );
};