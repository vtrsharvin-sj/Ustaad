import { useState } from 'react';
import { CheckCircle2, FlaskConical, ArrowDown, ArrowUp } from 'lucide-react';
import { Dialog } from '../design/components';
import { useUstaadT } from '../i18n/useUstaadT';
import './LedLab.css';

const resistors = [220, 330, 470, 680, 1000];
const bands = ['#151b32', '#814529', '#d33624', '#f77e23', '#f9ca38', '#338246', '#3458be', '#835aab', '#676b77'];

/** A fixed-drop model, independent of the editor and lesson progress. */
export function LedLab() {
  const { t } = useUstaadT();
  const [open, setOpen] = useState(false);
  const [ohms, choose] = useState(680);
  const [volts, setVolts] = useState(5);
  const min = volts === 5 ? 8 : 5;
  const max = volts === 5 ? 10 : 6;
  const current = (volts - 2) * 1000 / ohms;
  const hit = current >= min && current <= max;
  const Hint = hit ? CheckCircle2 : current < min ? ArrowDown : ArrowUp;
  const digits = [Number(String(ohms)[0]), Number(String(ohms)[1]), String(ohms).length - 2];
  const wire = 'M39 102V58H211V49M226 49V58H279V102';
  return (
    <>
      <button className="led-open" type="button" onClick={() => setOpen(true)}>
        <FlaskConical size={17} aria-hidden="true" />{t('ledLab.open')}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('ledLab.title')} description={t('ledLab.goal', { min, max })}>
        <div className="led-lab">
          <div className="led-supply">
            <span>{t('ledLab.supply')}</span>
            {[5, 3.3].map(v => <button type="button" key={v} aria-pressed={v === volts} onClick={() => setVolts(v)}>{v} V</button>)}
          </div>
          <div className="led-stage">
            <svg viewBox="0 0 320 138" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={wire} stroke="#8494be" strokeWidth="5" />
              <path key={volts + '-' + ohms} className="led-flow" d={wire} stroke="#93ffe3" strokeWidth="3" strokeDasharray="4 12" style={{animationDuration: (Math.min(.8, 4/current))+'s'}} />
              <g stroke="#d5deff" strokeWidth="2">
                <circle cx="39" cy="102" r="5" fill="#ff9566" />
                <path d="M268 102h22m-18 5h14m-10 5h6"/>
              </g>
              <rect x="80" y="46" width="80" height="24" rx="9" fill="#f6d5a4" />
              {digits.map((n,i) => <path key={i} d={'M'+(94+i*13)+' 46v24'} stroke={bands[n]} strokeWidth="7"/>)}
              <path d="M147 46v24" stroke="#b48723" strokeWidth="5"/>
              <path d="M211 58v-9m15 9v-9" stroke="#c3cff6" strokeWidth="4"/>
              <path d="M199 47V35a19 19 0 0 1 38 0v12Z" fill="#fa422b" />
              <g opacity={current / 14}>
                <circle cx="218" cy="35" r="27" fill="#ff5727" style={{filter:'blur(11px)'}}/>
                <path d="M200 47V35a18 18 0 0 1 36 0v12Z" fill="#ffae65" />
              </g>
              <path d="M198 48h40" stroke="#ff7854" strokeWidth="6"/>
              <path d="M206 35q0-9 9-11" stroke="#fff6e3" strokeWidth="4"/>
              <g fill="#f3f5ff" textAnchor="middle" fontSize="14" fontWeight="600">
                <text x="39" y="128">+{volts} V</text><text x="279" y="130">GND</text>
                <text x="120" y="34">{ohms} Ω</text><text x="218" y="80">2 V</text>
              </g>
              <text x="155" y="116" fill="#92ffdb" textAnchor="middle" fontSize="25" fontWeight="700">{current.toFixed(1)} mA</text>
            </svg>
          </div>
          <div role="group" aria-label={t('ledLab.open')} className="led-values">
            {resistors.map(r => <button key={r} type="button" aria-pressed={ohms === r} onClick={() => choose(r)}>{r} Ω</button>)}
          </div>
          <div className="led-hint" data-hit={hit} role="status">
            <Hint size={20} aria-hidden="true" />
            <div><strong>{current.toFixed(1)} mA</strong> · {t(hit ? 'ledLab.hit' : current < min ? 'ledLab.low' : 'ledLab.high')}</div>
          </div>
          <details onToggle={e => { if (e.currentTarget.open) e.currentTarget.scrollIntoView?.({ block: 'nearest' }); }}>
            <summary>{t('ledLab.why')}</summary>
            <p>{t('ledLab.model', { drop: Number((volts - 2).toFixed(1)) })}</p>
            <strong>({volts} V − 2 V) ÷ {ohms} Ω ≈ {current.toFixed(1)} mA</strong>
          </details>
        </div>
      </Dialog>
    </>
  );
}
