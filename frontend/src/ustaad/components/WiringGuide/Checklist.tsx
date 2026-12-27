// Wiring checklist for the open wire step (task 9.9; requirements 13.2, 13.5, 14.7, 23.5).
//
// Build steps list every required connection with a live state (Connected / Next / To do), a "Check my circuit"
// button and the mistake callouts. Inspect steps (pre-wired circuits) list the same connections read-only, as
// "trace these connections". Everything comes from the deterministic validator: no AI is called.
//
// What is shown follows core/guidance.ts: in Challenge mode only the count of correct connections is visible,
// with no connection list and no mistake explanations, until the learner presses Check my circuit.
//
// Screen readers: changes are announced in one polite live region, debounced so that drawing several wires does
// not produce a stream of messages, and only when the count or the set of mistakes actually changed.
import { Check, Circle, ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LessonV2 } from '../../core/types';
import { useCircuitStatus } from '../../hooks/useCircuitStatus';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getStepCircuit } from '../../lessons/circuits';
import { setConnectionFocus } from '../../services/connectionFocus';
import type { WiringDifficulty } from '../../services/storage/prefs';
import { markChecked, useWiringDifficulty } from '../../services/wiringGuidance';
import { describeMistake, groupName, rowStates, visibleMistakes, type RowState } from './feedback';
import { MistakeCallout } from './MistakeCallout';
import './Checklist.css';

/** Wait this long after the last change before announcing it. */
export const ANNOUNCE_DEBOUNCE_MS = 700;

const sigOf = (satisfied: number, ms: readonly { kind: string; componentId: string; actual?: string }[]): string =>
  JSON.stringify([satisfied, ms.map((m) => [m.kind, m.componentId, m.actual])]);

/** Window event the tutor panel fires (its "Check my circuit" action) so the checklist runs the same check as its own button. */
export const CHECK_CIRCUIT_EVENT = 'ustaad:check-circuit';

export interface ChecklistProps {
  lesson: LessonV2;
  step: number;
  /** Wiring difficulty; defaults to the learner's preference. */
  mode?: WiringDifficulty;
  /** Show the checklist's own Check button. The tutor panel hides it and offers the same check as its primary action. */
  showCheck?: boolean;
}

const ICON: Record<RowState, typeof Check> = { connected: Check, next: ArrowRight, todo: Circle };

export function Checklist({ lesson, step, mode: modeProp, showCheck = true }: ChecklistProps) {
  const { t } = useUstaadT();
  const live = useCircuitStatus();
  const { difficulty: mode, guidance } = useWiringDifficulty(lesson.id, step, 0, modeProp);
  const circuit = getStepCircuit(lesson.id, step);
  const isLive = live.lessonId === lesson.id && live.step === step;
  const result = isLive ? live.result : null;
  const build = circuit?.mode === 'build';

  const stepKey = `${lesson.id}#${step}`;
  const [checked, setChecked] = useState<{ nonce: number; text: string; sig: string } | null>(null);
  const [spoken, setSpoken] = useState('');
  const nonce = useRef(0);
  const lastSig = useRef<string | null>(null);

  const rows = useMemo(() => (circuit ? rowStates(circuit.spec, result) : []), [circuit, result]);
  const mistakes = useMemo(() => (circuit ? visibleMistakes(lesson, circuit.spec, result) : []), [circuit, lesson, result]);
  const satisfied = rows.filter((r) => r.state === 'connected').length;
  const total = rows.length;
  const hidden = build && guidance.checklist === 'count';

  // A new step starts with no checked state and no highlight.
  useEffect(() => {
    lastSig.current = null;
    setChecked(null);
    setSpoken('');
    return () => setConnectionFocus(null);
  }, [stepKey]);

  const summarise = (r: typeof result, ms: typeof mistakes): string => {
    if (!circuit || !r) return '';
    const done = r.connections.filter((c) => c.status === 'satisfied').length;
    if (r.complete) return t('wiringGuide.check.complete', { total: r.connections.length });
    const head = t('wiringGuide.check.progress', { done, total: r.connections.length });
    return ms.length > 0 ? `${head} ${describeMistake(t, lesson, circuit.spec, ms[0])}` : head;
  };

  // Debounced announcement of changes (never of the first state we see for a step).
  const sig = result ? sigOf(satisfied, mistakes) : null;
  useEffect(() => {
    if (!build || hidden || sig === null) return;
    if (lastSig.current === null) {
      lastSig.current = sig;
      return;
    }
    if (lastSig.current === sig) return;
    lastSig.current = sig;
    const id = setTimeout(() => setSpoken(summarise(result, mistakes)), ANNOUNCE_DEBOUNCE_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, build, hidden]);

  const onCheck = () => {
    const snap = live.validateNow();
    const r = snap?.result ?? result;
    const ms = r && circuit ? visibleMistakes(lesson, circuit.spec, r) : [];
    markChecked(lesson.id, step);
    const checkedSig = r ? sigOf(r.connections.filter((c) => c.status === 'satisfied').length, ms) : '';
    lastSig.current = checkedSig;
    setChecked({ nonce: ++nonce.current, text: summarise(r, ms), sig: checkedSig });
    setSpoken('');
  };

  // The tutor panel's "Check my circuit" runs this same check.
  const onCheckRef = useRef(onCheck);
  useEffect(() => { onCheckRef.current = onCheck; });
  useEffect(() => {
    if (!build) return;
    const on = () => onCheckRef.current();
    window.addEventListener(CHECK_CIRCUIT_EVENT, on);
    return () => window.removeEventListener(CHECK_CIRCUIT_EVENT, on);
  }, [build]);
  // Show the result next to the checklist, even when the check was started from the sticky action below.
  const resultRef = useRef<HTMLParagraphElement>(null);
  const checkedNonce = checked?.nonce ?? 0;
  useEffect(() => {
    if (checkedNonce > 0) resultRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [checkedNonce]);

  if (!circuit || (circuit.spec.required.length === 0 && mistakes.length === 0)) return null;

  const focusRow = (id: string) => setConnectionFocus({ lessonId: lesson.id, step, connectionId: id });

  const stateText: Record<RowState, string> = {
    connected: t('wiringGuide.checklist.connected'),
    next: t('wiringGuide.checklist.next'),
    todo: t('wiringGuide.checklist.todo'),
  };
  const heading = build ? t('wiringGuide.checklist.title') : t('wiringGuide.checklist.trace');
  const fresh = checked !== null && checked.sig === sig ? checked : null;
  const announcement = fresh?.text || spoken;

  return (
    <section className="u-wf" aria-label={heading} data-testid="wiring-checklist" data-mode={mode}>
      <div className="u-wf__head">
        <h3 className="u-wf__title">{heading}</h3>
        {build && (
          <span className="u-wf__count" data-testid="circuit-progress">
            {t('lesson.circuitProgress', { done: satisfied, total })}
          </span>
        )}
      </div>

      {build && !hidden && guidance.showMistakeDetail && <MistakeCallout lesson={lesson} spec={circuit.spec} mistakes={mistakes} />}

      {!hidden && (
        <ol className="u-wf__list">
          {circuit.spec.required.map((rc, i) => {
            const state: RowState = build ? (rows[i]?.state ?? 'todo') : 'todo';
            const Icon = build ? ICON[state] : Circle;
            const text = t('wiringGuide.checklist.row', { from: groupName(t, lesson, rc.a), to: groupName(t, lesson, rc.b) });
            return (
              <li key={rc.id} className={`u-wf__row u-wf__row--${build ? state : 'trace'}`} data-testid={`wf-row-${i}`} data-state={build ? state : 'trace'}>
                <button
                  type="button"
                  className="u-wf__rowbtn"
                  onClick={() => focusRow(rc.id)}
                  aria-label={build ? `${text}. ${stateText[state]}. ${t('wiringGuide.checklist.show')}` : `${text}. ${t('wiringGuide.checklist.show')}`}
                >
                  <Icon className="u-wf__icon" size={18} aria-hidden="true" />
                  <span className="u-wf__text">{text}</span>
                  {build && <span className="u-wf__state">{stateText[state]}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {build && showCheck && (
        <button type="button" className="ustaad-chip-btn u-wf__check" data-testid="check-circuit" onClick={onCheck}>
          {t('wiringGuide.checklist.check')}
        </button>
      )}
      {fresh && (
        <p className="u-wf__result" data-testid="check-result" ref={resultRef}>
          {fresh.text}
        </p>
      )}
      <div className="u-wf-sr" role="status" aria-live="polite" aria-atomic="true" data-testid="wf-live">
        <span key={fresh?.nonce ?? 0}>{announcement}</span>
      </div>
    </section>
  );
}
