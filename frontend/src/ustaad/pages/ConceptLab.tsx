import { useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cable,
  CircuitBoard,
  CircleDot,
  Cpu,
  Gauge,
  Lightbulb,
  MoveHorizontal,
  SlidersHorizontal,
  ToggleLeft,
  Volume2,
  Waves,
  Zap,
} from 'lucide-react';
import { Card, Dialog } from '../design/components';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useUstaadT } from '../i18n/useUstaadT';
import { ConceptExperiment } from './ConceptExperiment';
import './ConceptLab.css';

const CONCEPTS = [
  { id: 'resistor', icon: Zap },
  { id: 'capacitor', icon: BatteryCharging },
  { id: 'transistor', icon: Activity },
  { id: 'diode', icon: MoveHorizontal },
  { id: 'led', icon: Lightbulb },
  { id: 'potentiometer', icon: SlidersHorizontal },
  { id: 'switch', icon: ToggleLeft },
  { id: 'pwm', icon: Waves },
  { id: 'sensor', icon: Gauge },
  { id: 'servo', icon: MoveHorizontal },
  { id: 'buzzer', icon: Volume2 },
  { id: 'voltage', icon: BatteryCharging },
  { id: 'ground', icon: CircleDot },
  { id: 'breadboard', icon: Cable },
  { id: 'microcontroller', icon: Cpu },
] as const;

type ConceptId = (typeof CONCEPTS)[number]['id'];

export function ConceptLab() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.conceptLab'));
  const [active, setActive] = useState<ConceptId | null>(null);
  const selected = CONCEPTS.find((item) => item.id === active);

  return (
    <div className="u-concept">
      <header className="u-concept__head">
        <span className="u-concept__hero-icon" aria-hidden="true"><CircuitBoard size={30} /></span>
        <div>
          <p className="u-concept__eyebrow">{t('conceptLab.eyebrow')}</p>
          <h1 className="u-concept__title">{t('conceptLab.title')}</h1>
          <p className="u-concept__lead">{t('conceptLab.lead')}</p>
        </div>
      </header>

      <Card className="u-concept__feature">
        <div className="u-concept__feature-copy">
          <span className="u-concept__feature-label">{t('conceptLab.featureLabel')}</span>
          <h2>{t('conceptLab.featureTitle')}</h2>
          <p>{t('conceptLab.featureBody')}</p>
        </div>
        <div className="u-concept__model-choices" aria-label={t('conceptLab.modelChoicesLabel')}>
          {(['resistor', 'capacitor', 'transistor'] as const).map((id) => {
            const concept = CONCEPTS.find((item) => item.id === id)!;
            const Icon = concept.icon;
            return (
              <button className="u-concept__model-choice" type="button" key={id} onClick={() => setActive(id)}>
                <span className="u-concept__item-icon" aria-hidden="true"><Icon size={21} /></span>
                <span>
                  <strong>{t(`conceptLab.items.${id}.title`)}</strong>
                  <small>{t(`conceptLab.modelChoice.${id}`)}</small>
                </span>
                <span className="u-concept__model-arrow" aria-hidden="true">↗</span>
              </button>
            );
          })}
        </div>
      </Card>

      <section className="u-concept__section" aria-labelledby="u-concept-grid-title">
        <div className="u-concept__section-head">
          <div>
            <h2 id="u-concept-grid-title">{t('conceptLab.libraryTitle')}</h2>
            <p>{t('conceptLab.libraryLead')}</p>
          </div>
          <span className="u-concept__count">{t('conceptLab.count', { count: CONCEPTS.length })}</span>
        </div>
        <ul className="u-concept__grid">
          {CONCEPTS.map(({ id, icon: Icon }) => (
            <li key={id}>
              <Card
                as="button"
                interactive
                padding="md"
                className="u-concept__item"
                onClick={() => setActive(id)}
                data-testid={`concept-${id}`}
              >
                <span className="u-concept__item-icon" aria-hidden="true"><Icon size={22} /></span>
                <span className="u-concept__item-title">{t(`conceptLab.items.${id}.title`)}</span>
                <span className="u-concept__item-summary">{t(`conceptLab.items.${id}.summary`)}</span>
                <span className="u-concept__learn">{t('conceptLab.learnMore')}</span>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <Dialog
        open={!!selected}
        onClose={() => setActive(null)}
        title={selected ? t(`conceptLab.items.${selected.id}.title`) : ''}
        description={selected ? t(`conceptLab.items.${selected.id}.summary`) : undefined}
        size="lg"
      >
        {selected && (
          <div className="u-concept__detail">
            <p className="u-concept__detail-label">{t('conceptLab.explanationLabel')}</p>
            <p className="u-concept__detail-copy">{t(`conceptLab.items.${selected.id}.detail`)}</p>
            <ConceptExperiment key={selected.id} id={selected.id} />
          </div>
        )}
      </Dialog>
    </div>
  );
}
