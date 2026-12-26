/**
 * InterimLessonPicker - the Ustaad topic picker, moved out of Velxio's
 * NewProjectDialog (task 1.5). Replaced by the Dashboard and Learning Path
 * in Phase 2. Opens on the `ustaad:open-picker` window event.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { LESSONS } from '../lessons';
import type { LessonV2 } from '../core/types';
import { useTeacherMode } from '../services/teacherMode';
import { startLesson } from '../services/lessonSession';
import { useProgress } from '../hooks/useProgress';
import { useLocalizedLesson } from '../lessons/localize';
import { EnglishMarker } from './EnglishMarker';

interface InterimLessonPickerProps { isOpen: boolean; onClose: () => void; }
const LEVEL_INFO: Record<number,{label:string;color:string;desc:string}> = {
  1:{label:'Module 1',color:'#7c6af7',desc:'First Circuit — LED, blink, variables, functions'},
  2:{label:'Module 2',color:'#06b6d4',desc:'Push Button — input, state machines, millis()'},
  3:{label:'Module 3',color:'#22c55e',desc:'Sound & Analog — buzzer, melodies, potentiometer, PWM, RGB LED, servo'},
  4:{label:'Module 4',color:'#f97316',desc:'Sensors on Arduino Nano — light, temperature, distance, motion, humidity'},
  5:{label:'Module 5',color:'#ec4899',desc:'Boards & Projects — Arduino Mega, ESP32, debugging, real hardware, capstone'},
};

const BOARD_SHORT: Record<LessonV2['board'], string> = {
  'arduino-uno':'Uno', 'arduino-nano':'Nano', 'arduino-mega':'Mega', 'esp32':'ESP32', 'raspberry-pi-pico':'Pico',
};

// Teacher mode is dev-only (AccessPolicy). It is a view override and never writes progress.
const useTeacher: () => [boolean, (on: boolean) => void, boolean] = import.meta.env.DEV
  ? useTeacherMode
  : () => [false, () => {}, false];

// ── Lesson card ────────────────────────────────────────────────────────────

function LessonCard({lesson,onSelect,disabled,done,locked}:{lesson:LessonV2;onSelect:(l:LessonV2)=>void;disabled:boolean;done:boolean;locked:boolean}) {
  const [hov,setHov]=React.useState(false);
  const loc = useLocalizedLesson(lesson);
  const color = LEVEL_INFO[lesson.level].color;
  const active = hov && !locked && !disabled;
  return (
    <button disabled={disabled||locked} onClick={()=>onSelect(lesson)}
      onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      title={locked ? `Finish 7 topics and the assessment of the previous module to unlock ${LEVEL_INFO[lesson.level].label}` : loc.tagline}
      style={{display:'flex',flexDirection:'column',gap:6,padding:'14px 16px',textAlign:'left',position:'relative',
        background:active?`color-mix(in srgb,${color} 10%,var(--color-bg-inset))`:'var(--color-bg-inset)',
        border:`1px solid ${active?color:done?`${color}80`:'var(--color-border-default)'}`,
        borderRadius:10,cursor:locked||disabled?'not-allowed':'pointer',fontFamily:'inherit',
        opacity:locked?0.45:1,transition:'all 0.15s',transform:active?'translateY(-2px)':'none',
        boxShadow:active?`0 4px 16px ${color}30`:'none'}}>
      <div style={{display:'flex',alignItems:'center',gap:6}}>
        <span style={{fontSize:10,fontWeight:800,color,background:`${color}18`,padding:'2px 7px',borderRadius:8,letterSpacing:.5}}>
          T{lesson.num}
        </span>
        <span style={{fontSize:10,fontWeight:600,color:'var(--wb-8)',border:'1px solid var(--color-border-default)',padding:'1px 6px',borderRadius:8}}>
          {BOARD_SHORT[lesson.board]}
        </span>
        <span style={{marginLeft:'auto',fontSize:11,fontWeight:700,color:done?'#22c55e':'var(--wb-7)'}}>
          {locked ? '🔒' : done ? '✓ Done' : `${lesson.steps.length} steps`}
        </span>
      </div>
      <span style={{fontSize:13,fontWeight:700,color:'var(--color-fg-default)',lineHeight:1.3}}>{loc.title}</span>
      <span style={{fontSize:11,color:'var(--wb-8)',lineHeight:1.4}}>{loc.tagline}</span>
      {loc.fallback && <EnglishMarker />}
    </button>
  );
}

// ── Main picker ────────────────────────────────────────────────────────────

export const InterimLessonPicker: React.FC<InterimLessonPickerProps> = ({isOpen,onClose}) => {
  const [loading,setLoading]=React.useState<string|null>(null);
  const [activeLevel,setActiveLevel]=React.useState<1|2|3|4|5>(1);
  const progress = useProgress();
  const [teacher, setTeacher, teacherAllowed] = useTeacher();
  // The picker's own teacher toggle is a view override; the store's flag is separate state.
  const isLevelUnlocked = (lv: number) => teacher || progress.isLevelUnlocked(lv);
  const points = progress.xp;
  const doneCount = progress.stats.lessonsCompleted;

  const handleSelect = async (lesson: LessonV2) => {
    setLoading(lesson.id);
    try {
      await startLesson(lesson);
    } finally {
      setLoading(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  const lessonsInLevel = LESSONS.filter(l=>l.level===activeLevel);
  const levelUnlocked = isLevelUnlocked(activeLevel);
  const req = progress.unlockRequirements(activeLevel);

  return createPortal(
    <div style={{position:'fixed',inset:0,background:'var(--color-bg-canvas)',zIndex:300,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      {/* Header */}
      <div style={{padding:'24px 32px 20px',borderBottom:'1px solid var(--color-border-default)',background:'var(--color-bg-inset)',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',alignItems:'flex-end',gap:16,flexWrap:'wrap'}}>
          <div>
            <h1 style={{fontSize:32,fontWeight:800,color:'var(--color-action-primary)',letterSpacing:-1,marginBottom:4}}>
              उस्ताद &nbsp;Ustaad
            </h1>
            <p style={{fontSize:14,color:'var(--wb-9)',maxWidth:520,lineHeight:1.5}}>
              Learn electronics &amp; Arduino from zero, in Tamil, Hindi or English. Pick a topic: Ustaad explains
              the idea, you wire it, read the code, run it in the simulator, then answer a quick quiz.
            </p>
          </div>
          <div style={{display:'flex',gap:10,marginLeft:'auto'}}>
            <Stat label="XP" value={points} />
            <Stat label="Topics done" value={`${doneCount}/50`} />
            {onClose && (
              <button onClick={onClose} style={{alignSelf:'center',background:'transparent',border:'1px solid var(--color-border-default)',
                color:'var(--wb-9)',borderRadius:8,padding:'8px 14px',cursor:'pointer',fontFamily:'inherit',fontSize:12}}>
                Close ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Module tabs */}
      <div style={{padding:'0 32px',borderBottom:'1px solid var(--color-border-default)',background:'var(--color-bg-inset)',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',gap:0,overflowX:'auto'}}>
          {([1,2,3,4,5] as const).map(lv=>{
            const info = LEVEL_INFO[lv];
            const active = activeLevel===lv;
            const unlocked = isLevelUnlocked(lv);
            const done = LESSONS.filter(l=>l.level===lv && progress.completed.has(l.id)).length;
            return (
              <button key={lv} onClick={()=>setActiveLevel(lv)} style={{
                padding:'10px 18px',border:'none',borderBottom:`2px solid ${active?info.color:'transparent'}`,
                background:'transparent',color:active?info.color:'var(--wb-8)',fontFamily:'inherit',fontSize:13,
                fontWeight:active?700:400,cursor:'pointer',transition:'all 0.15s',whiteSpace:'nowrap'}}>
                <span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:info.color,marginRight:7,verticalAlign:'middle'}}/>
                {info.label} {unlocked ? <span style={{fontSize:11,opacity:.7}}>({done}/10)</span> : '🔒'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Module description + lock notice */}
      <div style={{padding:'12px 32px',flexShrink:0}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
          <span style={{fontSize:13,color:'var(--wb-8)',fontStyle:'italic'}}>{LEVEL_INFO[activeLevel].desc}</span>
          {!levelUnlocked && (
            <span style={{fontSize:12,color:'#f97316'}}>
              🔒 To unlock: finish {req.lessonsNeeded} more Module {req.prevLevel} topic{req.lessonsNeeded === 1 ? '' : 's'}{req.challengeDone ? '' : ` and the Module ${req.prevLevel} assessment (Topic ${req.challengeLessonId?.replace(/^l/, '')})`}.
            </span>
          )}
          {import.meta.env.DEV && teacherAllowed && (<label style={{marginLeft:'auto',fontSize:11,color:'var(--wb-7)',display:'flex',gap:6,alignItems:'center',cursor:'pointer'}}>
            <input type="checkbox" data-testid="ustaad-teacher-toggle" checked={teacher} onChange={e=>setTeacher(e.target.checked)} />
            Unlock all modules (developer teacher mode)
          </label>)}
        </div>
      </div>

      {/* Topic grid */}
      <div style={{flex:1,overflowY:'auto',padding:'0 32px 40px'}}>
        <div style={{maxWidth:1040,margin:'0 auto',display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(230px,1fr))',gap:12}}>
          {lessonsInLevel.map(l=>(
            <LessonCard key={l.id} lesson={l} onSelect={handleSelect} disabled={loading!==null}
              done={progress.completed.has(l.id)} locked={!levelUnlocked}/>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
};

function Stat({label,value}:{label:string;value:React.ReactNode}) {
  return (
    <div style={{background:'var(--color-bg-canvas)',border:'1px solid var(--color-border-default)',borderRadius:10,padding:'8px 14px',minWidth:92}}>
      <div style={{fontSize:20,fontWeight:800,color:'var(--color-fg-default)'}}>{value}</div>
      <div style={{fontSize:10,color:'var(--wb-7)',textTransform:'uppercase',letterSpacing:.5}}>{label}</div>
    </div>
  );
}
/** Mounts the picker and opens it on the `ustaad:open-picker` event. */
export const InterimLessonPickerHost: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('ustaad:open-picker', on);
    return () => window.removeEventListener('ustaad:open-picker', on);
  }, []);
  return <InterimLessonPicker isOpen={open} onClose={() => setOpen(false)} />;
};