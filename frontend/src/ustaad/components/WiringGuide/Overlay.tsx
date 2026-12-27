// Wiring guide overlay (task 9.8; design: Wiring guide; requirements 13.1, 13.3, 13.4, 13.13, 23.1, 23.3).
//
// While the learner builds a wire step, the first required connection that is still missing is shown on the
// canvas: a ring and a label on each of its two pins and, in Guided mode, an animated path between them.
//
// Alignment. The overlay is mounted INSIDE Velxio's `.canvas-world`, so the browser applies the canvas pan and
// zoom to it, and pin positions come from the same calculation Velxio uses for the ends of a wire (see
// pinPositions.ts). Nothing here keeps its own copy of the view, so there is nothing to drift. Rings and labels
// are counter-scaled so they stay one size on screen.
//
// Keyboard and touch. Each highlighted pin has a real button: Enter or Space starts a wire there, the same on
// the other pin finishes it (through the store's own wire path, undoable). Escape cancels, as in the canvas.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { useIsCoarsePointer } from '../../../utils/useTouchDevice';
import { useCircuitStatus } from '../../hooks/useCircuitStatus';
import { useHintHighlight } from '../../hooks/useHintHighlight';
import { useWiringDifficulty } from '../../services/wiringGuidance';
import { getStepCircuit } from '../../lessons/circuits';
import { getConnectionFocus, subscribeConnectionFocus } from '../../services/connectionFocus';
import { useUstaadT } from '../../i18n/useUstaadT';
import { describePin } from '../../lessons/pinLabels';
import type { WiringDifficulty } from '../../services/storage/prefs';
import { GuidePath } from './GuidePath';
import { PinTarget } from './PinTarget';
import { SelectedPartChip } from './SelectedPartChip';
import { resolvePinWorld, type ResolvedPin } from './pinPositions';
import { guideVisibility, nextMissingConnection, pickPair } from './target';
import { activateGuidePin } from './wireActions';
import { useCanvasTransform } from './useCanvasTransform';
import './WiringGuide.css';

/** Re-reads pin positions when the simulator changes (a part moved or rotated, a wire added) and while pins load. */
function useSimulatorTick(world: HTMLElement | null): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let raf = 0;
    const bump = () => {
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          setTick((n) => n + 1);
        });
      }
    };
    const unsub = useSimulatorStore.subscribe((s, prev) => {
      if (s.components !== prev.components || s.boards !== prev.boards || s.wires !== prev.wires) bump();
    });
    // Part elements report their pins a moment after they mount.
    const timers = [60, 200, 500, 1000, 2000].map((ms) => setTimeout(bump, ms));
    return () => {
      unsub();
      timers.forEach(clearTimeout);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [world]);
  return tick;
}

/** A div appended to `parent` for portals, removed on cleanup. */
function useHost(parent: HTMLElement | null, className: string): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!parent) {
      setHost(null);
      return;
    }
    const el = document.createElement('div');
    el.className = className;
    parent.appendChild(el);
    setHost(el);
    return () => {
      el.remove();
      setHost(null);
    };
  }, [parent, className]);
  return host;
}

export interface WiringGuideOverlayProps {
  /** Wiring difficulty. Defaults to the learner's preference (Guided unless they chose otherwise). */
  mode?: WiringDifficulty;
}

export function WiringGuideOverlay({ mode: modeProp }: WiringGuideOverlayProps) {
  const { t } = useUstaadT();
  const status = useCircuitStatus();
  const hint = useHintHighlight();
  const { difficulty: mode } = useWiringDifficulty(status.lessonId, status.step, 0, modeProp);
  const tf = useCanvasTransform(true);
  const tick = useSimulatorTick(tf.world);
  const inHand = useSimulatorStore((s) => s.wireInProgress);
  const running = useSimulatorStore((s) => s.running);
  const coarse = useIsCoarsePointer();
  const host = useHost(tf.world, 'u-wg-host');

  const focus = useSyncExternalStore(subscribeConnectionFocus, getConnectionFocus, getConnectionFocus);
  // A row picked in the wiring checklist is ringed in any difficulty, even when it is already connected.
  const focused =
    focus && status.lessonId && focus.lessonId === status.lessonId && focus.step === status.step
      ? (getStepCircuit(focus.lessonId, focus.step)?.spec.required.find((r) => r.id === focus.connectionId) ?? null)
      : null;
  const conn = focused ?? nextMissingConnection(status.lessonId, status.step, status.mode, status.result);
  const hintActive =
    !!focused || (!!hint && hint.target.kind === 'pins' && hint.lessonId === status.lessonId && hint.step === status.step);
  const vis = guideVisibility(mode, hintActive);

  const pair = useMemo(
    () => (conn && vis.rings && tf.world ? pickPair(conn.a.anyOf, conn.b.anyOf, resolvePinWorld) : null),
    // `tick` stands for simulator changes; `checkedAt` for a new validation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conn?.id, vis.rings, tf.world, tick, status.checkedAt, inHand],
  );

  const [announcement, setAnnouncement] = useState('');
  const focusNextRef = useRef<'other' | 'first' | null>(null);

  const describe = useCallback(
    (p: ResolvedPin) => {
      const d = describePin(p.kind, p.pinName);
      const name = t(`wiringGuide.${d.nameKey}`, d.nameVars);
      const purpose = t(`wiringGuide.${d.purposeKey}`);
      return { name, purpose, label: t('wiringGuide.label', { name, purpose }) };
    },
    [t],
  );

  const pairKey = pair ? `${conn?.id}|${pair[0].ref.componentId}:${pair[0].pinName}|${pair[1].ref.componentId}:${pair[1].pinName}` : '';

  // Keyboard flow: after starting a wire, focus moves to the other end; after finishing, to the next connection.
  useEffect(() => {
    const want = focusNextRef.current;
    if (!want || !pair) return;
    const [from, to] = pair;
    const target = want === 'other' ? to : from;
    const key = `${target.ref.componentId}:${target.pinName}`;
    const el = [...document.querySelectorAll<HTMLElement>('[data-wg-btn]')].find((b) => b.getAttribute('data-wg-btn') === key);
    if (el) {
      el.focus();
      focusNextRef.current = null;
    }
  });

  const onActivate = (pin: ResolvedPin) => {
    if (!pair) return;
    const [from, to] = pair;
    const other = pin === from ? to : from;
    const result = activateGuidePin(pin);
    if (result === 'started') {
      focusNextRef.current = 'other';
      setAnnouncement(t('wiringGuide.live.started', { name: describe(pin).name, target: describe(other).name }));
    } else if (result === 'finished') {
      focusNextRef.current = 'first';
      setAnnouncement(t('wiringGuide.live.finished', { from: describe(from).name, to: describe(to).name }));
    } else if (result === 'cancelled' || result === 'failed') {
      setAnnouncement(t('wiringGuide.live.cancelled'));
    }
  };

  return (
    <>
      <div className="u-wg-sr" role="status" aria-live="polite" data-testid="wg-live">
        {announcement}
      </div>
      <SelectedPartChip canvas={tf.canvas} world={tf.world} />
      {host &&
        pair &&
        vis.rings &&
        createPortal(
          <div className="u-wg-root" role="group" aria-label={t('wiringGuide.region')} data-testid="wg-overlay" data-wg-pair={pairKey}>
            {vis.path && <GuidePath from={pair[0]} to={pair[1]} />}
            {pair.map((pin, i) => {
              const d = describe(pin);
              const holding = !!inHand && inHand.startEndpoint.componentId === pin.ref.componentId && inHand.startEndpoint.pinName === pin.pinName;
              const actionLabel = running
                ? t('wiringGuide.action.running')
                : !inHand
                  ? t('wiringGuide.action.start', { name: d.name })
                  : holding
                    ? t('wiringGuide.action.cancel', { name: d.name })
                    : t('wiringGuide.action.finish', { name: d.name });
              return (
                <PinTarget
                  key={`${pin.ref.componentId}:${pin.pinName}`}
                  pin={pin}
                  role={i === 0 ? 'from' : 'to'}
                  view={tf.view}
                  canvasSize={tf.size}
                  name={d.name}
                  purpose={d.purpose}
                  label={d.label}
                  actionLabel={actionLabel}
                  focusHint={t('wiringGuide.keyHint')}
                  prefer={pair[0].y <= pair[1].y ? (i === 0 ? 'above' : 'below') : i === 0 ? 'below' : 'above'}
                  holding={holding}
                  coarse={coarse}
                  disabled={running}
                  onActivate={onActivate}
                />
              );
            })}
          </div>,
          host,
        )}
    </>
  );
}
