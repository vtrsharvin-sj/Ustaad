import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useUstaadT } from '../i18n/useUstaadT';

export type ExperimentId = 'resistor' | 'capacitor' | 'transistor' | 'diode' | 'led' | 'potentiometer' | 'switch' | 'pwm' | 'sensor' | 'servo' | 'buzzer' | 'voltage' | 'ground' | 'breadboard' | 'microcontroller';

type Experiment = { min: number; max: number; step: number; initial: number; unit: string; toggle?: boolean };
const experiments: Record<ExperimentId, Experiment> = {
  resistor: { min: 100, max: 1000, step: 10, initial: 330, unit: 'Ω' },
  capacitor: { min: 0, max: 5, step: 0.1, initial: 1, unit: 's' },
  transistor: { min: 0, max: 1, step: 1, initial: 0, unit: '', toggle: true },
  diode: { min: -5, max: 5, step: 0.1, initial: 1, unit: 'V' },
  led: { min: 100, max: 1000, step: 10, initial: 470, unit: 'Ω' },
  potentiometer: { min: 0, max: 100, step: 1, initial: 50, unit: '%' },
  switch: { min: 0, max: 1, step: 1, initial: 0, unit: '', toggle: true },
  pwm: { min: 0, max: 100, step: 1, initial: 50, unit: '%' },
  sensor: { min: 0, max: 100, step: 1, initial: 50, unit: '%' },
  servo: { min: 0, max: 180, step: 1, initial: 90, unit: '°' },
  buzzer: { min: 100, max: 2000, step: 10, initial: 440, unit: 'Hz' },
  voltage: { min: 0, max: 12, step: 0.1, initial: 5, unit: 'V' },
  ground: { min: 0, max: 1, step: 1, initial: 0, unit: '', toggle: true },
  breadboard: { min: 1, max: 10, step: 1, initial: 3, unit: '', },
  microcontroller: { min: 0, max: 1, step: 1, initial: 0, unit: '', toggle: true },
};

function reading(id: ExperimentId, value: number) {
  switch (id) {
    case 'resistor': case 'led': return { value: `${(3000 / value).toFixed(1)} mA`, fraction: Math.min(1, 100 / value), formula: `I = (5 − 2) V ÷ ${value} Ω` };
    case 'capacitor': return { value: `${(5 * (1 - Math.exp(-value))).toFixed(2)} V`, fraction: 1 - Math.exp(-value), formula: 'V = 5 × (1 − e^(−t/τ)), τ = 1 s' };
    case 'transistor': case 'microcontroller': return { value: value ? 'HIGH · 5 V' : 'LOW · 0 V', fraction: value, formula: '' };
    case 'switch': return { value: '', fraction: value, formula: '' };
    case 'diode': return { value: value >= 0.7 ? `${((value - 0.7) * 10).toFixed(1)} mA` : '≈ 0 mA', fraction: Math.max(0, (value - 0.7) / 4.3), formula: 'I ≈ max(0, V − 0.7) ÷ 100 Ω' };
    case 'potentiometer': return { value: `${(5 * value / 100).toFixed(2)} V`, fraction: value / 100, formula: 'Vout = 5 V × position' };
    case 'pwm': return { value: `${(5 * value / 100).toFixed(2)} V avg`, fraction: value / 100, formula: 'Vavg = 5 V × duty cycle' };
    case 'sensor': return { value: `${(5 * value / 100).toFixed(2)} V`, fraction: value / 100, formula: 'Vout = 5 V × light level (ideal model)' };
    case 'servo': return { value: `${value}°`, fraction: value / 180, formula: `Pulse ≈ ${(1 + value / 180).toFixed(2)} ms` };
    case 'buzzer': return { value: `${value} Hz`, fraction: value / 2000, formula: `T = ${(1000 / value).toFixed(2)} ms` };
    case 'voltage': return { value: `${(value * 100).toFixed(0)} mA`, fraction: value / 12, formula: `I = ${value} V ÷ 10 Ω` };
    case 'ground': return { value: value ? '0 V Δ' : '—', fraction: value, formula: '' };
    case 'breadboard': return { value: `${value} / 10`, fraction: value / 10, formula: '' };
  }
}

function ExperimentDrawing({ id, fraction, value }: { id: ExperimentId; fraction: number; value: number }) {
  const stroke = '#63d6bc';
  if (id === 'pwm' || id === 'buzzer') {
    const width = 280 / (id === 'buzzer' ? Math.max(2, Math.round(value / 200)) : 4);
    const count = Math.round(280 / width);
    const duty = id === 'pwm' ? fraction : 0.5;
    let path = 'M20 94';
    for (let i = 0; i < count; i++) path += ` H${20 + i * width} V28 H${20 + (i + duty) * width} V94 H${20 + (i + 1) * width}`;
    return <path d={path} fill="none" stroke={stroke} strokeWidth="4" strokeLinejoin="round" />;
  }
  if (id === 'servo') return <g transform="translate(160 79)"><path d="M-65 0 A65 65 0 0 1 65 0" fill="none" stroke="#64748b" strokeWidth="3"/><g transform={`rotate(${180 - value})`}><path d="M0 0 H60" stroke={stroke} strokeWidth="9" strokeLinecap="round"/><circle r="10" fill={stroke}/></g></g>;
  if (id === 'breadboard') return <g>{Array.from({ length: 10 }, (_, col) => <g key={col}>{col === value - 1 && <rect x={15 + col * 30} y="15" width="20" height="47" rx="10" fill="#246457"/>}{Array.from({ length: 4 }, (_, row) => <circle key={row} cx={25 + col * 30} cy={27 + row * 24 + (row > 1 ? 12 : 0)} r="5" fill={col === value - 1 && row < 2 ? stroke : '#64748b'} />)}</g>)}</g>;
  if (id === 'resistor' || id === 'led') return <g><path d="M20 63 H90 M230 63 H300" stroke="#94a3b8" strokeWidth="5"/><rect x="90" y="44" width="95" height="38" rx="14" fill="#e2c191"/><path d="M108 46 V80 M124 46 V80 M141 46 V80 M169 46 V80" stroke="#805737" strokeWidth="6"/><path d="M185 63 H198 M225 63 H230" stroke="#94a3b8" strokeWidth="5"/><circle cx="212" cy="61" r={13 + 12 * fraction} fill="#ff763b" opacity={0.12 + fraction * 0.6}/><path d="M199 65 V49 A13 13 0 0 1 225 49 V65 Z" fill="#ff7948" opacity={0.25 + 0.75 * fraction}/><path d="M197 66 H227" stroke="#ffb48c" strokeWidth="4"/></g>;
  if (id === 'ground') return <g strokeWidth="4" fill="none" strokeLinecap="round"><path d="M50 30 V78 M34 78 H66 M39 86 H61 M45 94 H55 M270 30 V78 M254 78 H286 M259 86 H281 M265 94 H275" stroke="#94a3b8"/><path d="M50 30 H128 M192 30 H270" stroke="#94a3b8"/><path d={value ? 'M128 30 H192' : 'M128 30 H139 M181 30 H192'} stroke={value ? stroke : '#f3a66b'} /><circle cx="128" cy="30" r="4" fill={stroke}/><circle cx="192" cy="30" r="4" fill={stroke}/></g>;
  if (id === 'potentiometer') return <g><circle cx="160" cy="62" r="43" fill="#263a53" stroke="#94a3b8" strokeWidth="3"/><g transform={`rotate(${-135 + 270 * fraction} 160 62)`}><path d="M160 62 V26" stroke={stroke} strokeWidth="6" strokeLinecap="round"/></g><circle cx="160" cy="62" r="7" fill={stroke}/><path d="M30 100 H105 M215 100 H290" stroke="#94a3b8" strokeWidth="4"/><rect x="105" y="96" width="110" height="8" rx="4" fill="#64748b"/><circle cx={105 + 110 * fraction} cy="100" r="6" fill={stroke}/></g>;
  if (id === 'sensor' || id === 'voltage') return <g><rect x="32" y="35" width="256" height="34" rx="12" fill="#263a53" stroke="#64748b" strokeWidth="2"/><rect x="36" y="39" width={248 * fraction} height="26" rx="9" fill={stroke}/>{Array.from({length: 11}, (_, i) => <path key={i} d={`M${36 + i * 24.8} 77 v${i % 5 === 0 ? 12 : 6}`} stroke="#94a3b8" strokeWidth="2"/>)}</g>;
  if (id === 'microcontroller') return <g><rect x="93" y="20" width="118" height="85" rx="10" fill="#263a53" stroke="#94a3b8" strokeWidth="3"/>{Array.from({length:5},(_,i)=><path key={i} d={`M80 ${34+i*14} H93 M211 ${34+i*14} H224`} stroke="#94a3b8" strokeWidth="4"/>)}<path d="M211 62 H260" stroke={value ? stroke : '#64748b'} strokeWidth="5"/><circle cx="273" cy="62" r="12" fill={value ? stroke : '#475569'}/><path d="M135 48 H171 V79 H135 Z" fill="#101827" stroke={stroke} strokeWidth="2"/></g>;
  if (id === 'transistor' || id === 'switch') return <g fill="none" strokeWidth="4" strokeLinecap="round"><path d="M20 65 H100 M220 65 H300" stroke="#94a3b8"/><circle cx="100" cy="65" r="6" stroke={stroke}/><circle cx="220" cy="65" r="6" stroke={stroke}/><path d={value ? 'M106 65 H214' : 'M106 65 L207 28'} stroke={value ? stroke : '#94a3b8'}/></g>;
  if (id === 'diode') return <g transform={`translate(${value < 0 ? 320 : 0} 0) scale(${value < 0 ? -1 : 1} 1)`} stroke={fraction > 0 ? stroke : '#94a3b8'} strokeWidth="4" fill="none"><path d="M20 62 H118 M194 62 H300 M118 30 L190 62 L118 94 Z M194 28 V96"/></g>;
  const points = Array.from({ length: 61 }, (_, i) => {
    const f = i / 60;
    const y = id === 'capacitor' ? (1 - Math.exp(-5 * f)) : f * fraction;
    return `${20 + f * 280},${98 - y * 72}`;
  }).join(' ');
  return <g><path d="M20 25 V98 H300" fill="none" stroke="#64748b" strokeWidth="2"/><polyline points={points} fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><rect x="20" y="107" width="280" height="5" rx="2.5" fill="#475569"/><rect x="20" y="107" width={280 * fraction} height="5" rx="2.5" fill={stroke}/>{id === 'capacitor' && <circle cx={20 + value / 5 * 280} cy={98 - (1 - Math.exp(-value)) * 72} r="6" fill={stroke}/>}</g>;
}

export function ConceptExperiment({ id }: { id: ExperimentId }) {
  const { t } = useUstaadT();
  const config = experiments[id];
  const [value, setValue] = useState(config.initial);
  const result = reading(id, value);
  const displayValue = id === 'switch' || id === 'transistor' || id === 'ground' ? t(value ? 'conceptLab.experiment.on' : 'conceptLab.experiment.off') : result.value;
  const control = t(`conceptLab.experiment.controls.${id}`);
  return <section className="u-concept__model" aria-label={t('conceptLab.experiment.title')}>
    <div className="u-concept__model-head"><strong>{t('conceptLab.experiment.title')}</strong><span aria-live="polite">{displayValue}</span></div>
    <svg className="u-concept__drawing" viewBox="0 0 320 125" role="img" aria-label={t('conceptLab.experiment.visual', { value: displayValue })}>
      <ExperimentDrawing id={id} fraction={result.fraction} value={value}/>
    </svg>
    {config.toggle ? <div className="u-concept__experiment-actions"><span>{control}</span><button type="button" className="u-concept__toggle" aria-pressed={!!value} onClick={() => setValue(value ? 0 : 1)}>{t(value ? 'conceptLab.experiment.on' : 'conceptLab.experiment.off')}</button></div> : <>
      <label className="u-concept__range-label" htmlFor={`experiment-${id}`}>{control} · {value} {config.unit}</label>
      <input id={`experiment-${id}`} className="u-concept__range" type="range" min={config.min} max={config.max} step={config.step} value={value} onChange={(e) => setValue(Number(e.currentTarget.value))}/>
    </>}
    {result.formula && <p className="u-concept__formula">{result.formula}</p>}
    <p className="u-concept__model-note">{t(`conceptLab.experiment.notes.${id}`)}</p>
    <button type="button" className="u-concept__reset" onClick={() => setValue(config.initial)}><RotateCcw size={15} aria-hidden="true"/>{t('conceptLab.experiment.reset')}</button>
  </section>;
}
