import { useState } from 'react';
import type { IllustrationId } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import './Workbench.css';

const pads = Array.from({ length: 14 }, (_, i) => i * 10);
const legs = Array.from({ length: 9 }, (_, i) => i * 9);

/** A switchable illustration, isolated from lesson state, simulator and XP. */
export function HeroScene({ illustration }: { illustration: IllustrationId }) {
  const { t } = useUstaadT();
  const [lit, setLit] = useState(true);
  return (
    <button type="button" className="lab-scene" data-illustration={illustration}
      aria-pressed={lit} onClick={() => setLit(!lit)}>
      <svg viewBox="0 0 490 268" aria-hidden="true" fill="none" stroke="#182143" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx="251" cy="235" rx="208" ry="12" fill="#47529b" opacity=".17" stroke="none"/>
        <g fill="#fff" strokeWidth="2.5">
          <path d="M39 67v22m-11-11h22M66 37v12m-6-6h12M453 183v18m-9-9h18" />
          <path d="M292 17q0 12 12 12-12 0-12 12 0-12-12-12 12 0 12-12Z" fill="#ffca53"/>
        </g>
        {/* Desktop power board and its raised edge */}
        <path d="M71 76h163l15 15v130l-12 12H71Z" fill="#182143"/>
        <path d="M66 69h163l15 15v130l-12 12H66Z" fill="#5978e8"/>
        <path d="M72 79h156l7 8M74 218h153" stroke="#afc8ff" strokeWidth="2"/>
        <rect x="40" y="96" width="60" height="42" rx="5" fill="#d9e6f6"/>
        <path d="M48 102h45v8H48Z" fill="#fff" stroke="none"/>
        <path d="M54 97v39M81 119h7" strokeWidth="2"/>
        <rect x="47" y="179" width="53" height="30" rx="4" fill="#32375c"/>
        <path d="M55 182v25M64 185h26" stroke="#7f88a7"/>
        <rect x="109" y="83" width="121" height="13" rx="3" fill="#202747"/>
        <rect x="90" y="199" width="143" height="13" rx="3" fill="#202747"/>
        <g fill="#ffdc87" stroke="none">
          {pads.map(x => <rect key={x} x={94+x} y="203" width="5" height="5"/>)}
          {pads.slice(0,12).map(x => <rect key={x} x={112+x} y="87" width="5" height="5"/>)}
        </g>
        <g stroke="#cee1ff" strokeWidth="2">
          <path d="M108 110h25l14 14h73M113 187h85l22-24M84 146v19h43"/>
        </g>
        {legs.map(x => <path key={x} d={`M${130+x} 136v42`} stroke="#182143" strokeWidth="5"/>)}
        <rect x="121" y="140" width="94" height="33" rx="4" fill="#292f57"/>
        <path d="M129 148h78" stroke="#606b9d"/>
        <circle cx="132" cy="162" r="3" fill="#e5eaff" stroke="none"/>
        <circle cx="114" cy="114" r="6" fill="#78ffd1"/>
        <circle cx="224" cy="113" r="6" fill="#ffe599"/>
        <path d="M163 107v9h6v-9m5 9v-9l6 9v-9m5 0h6v9h-6z" fill="none" stroke="white" strokeWidth="2"/>
        <rect x="272" y="127" width="159" height="96" rx="10" fill="#a1b2ca"/>
        <rect x="272" y="120" width="159" height="96" rx="10" fill="#fffdf4"/>
        <path d="M280 167h143" stroke="#c3c9de" strokeWidth="6"/>
        {pads.map(x => <path key={x} d={`M${285+x} 131v24m0 23v28`} stroke="#9eaac4" strokeWidth="4" strokeDasharray="0.1 10"/>)}
        {/* 5V through a resistor and LED to ground */}
        <path className="lab-lead" pathLength="1" d="M146 206v22q0 13 14 13h99q28 0 28-30v-70h46" strokeWidth="10"/>
        <path className="lab-lead" pathLength="1" d="M146 206v22q0 13 14 13h99q28 0 28-30v-70h46" stroke="#ff824f" strokeWidth="5"/>
        <path d="M333 141h27v-39m25 0v39h28v54q0 36-35 36h-60q-20 0-20 18H191q-15 0-15-16v-27" strokeWidth="8"/>
        <path d="M385 104v37h28v54q0 36-35 36h-60q-20 0-20 18H191q-15 0-15-16v-27" stroke="#536589" strokeWidth="3"/>
        <rect x="297" y="132" width="48" height="18" rx="8" fill="#ffde97"/>
        <path d="M308 134v14m8-14v14" stroke="#d55536" strokeWidth="5"/>
        <path d="M324 134v14" stroke="#823f31" strokeWidth="5"/>
        <path d="M335 134v14" stroke="#c59734" strokeWidth="4"/>
        {lit && <g className="lab-current">
          <path d="M146 206v22q0 13 14 13h99q28 0 28-30v-70h10" stroke="#fff8c2" strokeWidth="4" strokeDasharray="6 18"/>
          <circle className="lab-glow" cx="373" cy="74" r="55" fill="#ffd463" opacity=".38" stroke="none"/>
          <path className="lab-rays" d="M373 19V6m-32 24-10-13m-5 34-18-6m98-15 10-13m4 34 18-6" stroke="#df6c20" strokeWidth="5"/>
        </g>}
        <path d="M343 97V74a30 30 0 0 1 60 0v23Z" fill={lit ? '#ff633f' : '#c0bfe0'}/>
        <path d="M352 74q0-17 17-20" stroke="#fff6db" strokeWidth="7"/>
        <rect x="337" y="95" width="72" height="13" rx="5" fill={lit ? '#ff9662' : '#dde2f1'}/>
        <g className="lab-bot">
          <path d="M162 27V15"/><circle cx="162" cy="11" r="5" fill="#ff914d"/>
          <rect x="126" y="36" width="72" height="17" rx="4" fill="#ff9c54"/>
          <rect x="133" y="25" width="58" height="40" rx="10" fill="#fff9ed"/>
          <rect x="141" y="33" width="42" height="24" rx="6" fill="#182143"/>
          <path d="M153 42v6m18-6v6" stroke="#8afbd9" strokeWidth="5"/>
          <path d="M149 65v4m26-4v4" strokeWidth="6"/>
        </g>
      </svg>
      <span className="lab-toggle"><i aria-hidden="true"/>{t('bench.toggle')}</span>
    </button>
  );
}
