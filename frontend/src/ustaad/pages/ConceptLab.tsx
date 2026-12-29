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
  ArrowUpRight,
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
        <div className="u-concept__head-copy">
          <span className="u-concept__hero-icon" aria-hidden="true"><CircuitBoard size={25} /></span>
          <p className="u-concept__eyebrow">{t('conceptLab.eyebrow')}</p>
          <h1 className="u-concept__title">{t('conceptLab.title')}</h1>
          <p className="u-concept__lead">{t('conceptLab.lead')}</p>
        </div>
        <svg className="u-concept__hero-art" viewBox="0 0 320 170" aria-hidden="true" fill="none">
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 42 H76 L103 69 H130 M8 127 H64 L100 91 H130 M190 69 H221 L248 42 H311 M190 91 H224 L260 127 H311"/>
            <path d="M42 16 V32 L52 42 M268 127 L280 139 V154 M108 145 V116 L130 94 M208 19 V45 L185 68" opacity=".55"/>
            <rect x="130" y="51" width="60" height="60" rx="13" fill="var(--u-concept-art-chip)"/>
            <rect x="141" y="62" width="38" height="38" rx="7"/>
            {Array.from({length:4},(_,i)=><path key={i} d={`M${140+i*13} 43 V51 M${140+i*13} 111 V119`}/>)}
            {[[8,42],[8,127],[311,42],[311,127],[42,16],[280,154],[108,145],[208,19]].map(([x,y])=><circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="var(--u-concept-art-chip)"/>)}
          </g>
          <circle className="u-concept__hero-pulse" cx="160" cy="81" r="10" fill="currentColor"/>
        </svg>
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
                <span className="u-concept__learn">{t('conceptLab.learnMore')} <ArrowUpRight size={15} aria-hidden="true" /></span>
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
