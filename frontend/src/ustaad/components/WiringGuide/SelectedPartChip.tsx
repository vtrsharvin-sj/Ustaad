// A short plain-language description of the part the learner has selected on the canvas (task 9.8).
// Velxio keeps the selection in SimulatorCanvas state, not in a store; the selected part is the one whose wrapper
// carries the `velxio-ants` class, so that is what is watched.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { useUstaadT } from '../../i18n/useUstaadT';
import { partKeyFor } from '../../lessons/pinLabels';

export function useSelectedPartId(world: HTMLElement | null): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (!world) {
      setId(null);
      return;
    }
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = world.querySelector<HTMLElement>('[data-component-id].velxio-ants');
      setId(el?.getAttribute('data-component-id') ?? null);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    const mo = new MutationObserver(schedule);
    mo.observe(world, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    return () => {
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [world]);
  return id;
}

export interface SelectedPartChipProps {
  canvas: HTMLElement | null;
  world: HTMLElement | null;
}

export function SelectedPartChip({ canvas, world }: SelectedPartChipProps) {
  const { t } = useUstaadT();
  const id = useSelectedPartId(world);
  const metadataId = useSimulatorStore((s) => (id ? s.components.find((c) => c.id === id)?.metadataId : undefined));
  const key = metadataId ? partKeyFor(metadataId) : null;
  if (!canvas || !key) return null;
  const name = t(`wiringGuide.part.${key}`);
  return createPortal(
    <div className="u-wg-selected" role="note" data-testid="wg-selected">
      <strong>{t('wiringGuide.selected', { name })}</strong>
      <span>{t(`wiringGuide.partInfo.${key}`)}</span>
    </div>,
    canvas,
  );
}
