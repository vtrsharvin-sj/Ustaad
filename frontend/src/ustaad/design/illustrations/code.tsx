// Code-concept illustrations: editor + serial, timing, variables, functions, loops, state machine, debugging.
import { C, Frame, type IllustrationProps } from './frame';

const MONO = 'JetBrains Mono, ui-monospace, monospace';

function Txt({ x, y, size = 11, fill = C.text, anchor = 'start', children }: {
  x: number; y: number; size?: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; children: string;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontFamily={MONO} fontWeight="600" fill={fill} stroke="none" textAnchor={anchor}>
      {children}
    </text>
  );
}

export function CodeSerialIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="6" y="6" width="84" height="50" rx="5" fill={C.fill} />
      <path d="M6 17H90" />
      <circle cx="13" cy="11.5" r="1.4" fill={C.danger} stroke="none" />
      <circle cx="19" cy="11.5" r="1.4" fill={C.xp} stroke="none" />
      <circle cx="25" cy="11.5" r="1.4" fill={C.success} stroke="none" />
      <path d="M13 25h16" stroke={C.primary} />
      <path d="M33 25h22" stroke={C.text} strokeOpacity="0.7" />
      <path d="M19 32h20" stroke={C.accent} />
      <path d="M43 32h14" stroke={C.text} strokeOpacity="0.7" />
      <path d="M19 39h12" stroke={C.xp} />
      <path d="M35 39h28" stroke={C.text} strokeOpacity="0.7" />
      <path d="M13 46h8" stroke={C.primary} />
      <rect x="6" y="62" width="84" height="28" rx="5" fill={C.surface} />
      <path d="M12 71l4 3-4 3" stroke={C.success} />
      <path d="M21 74h24" stroke={C.success} />
      <path d="M12 83h14M30 83h18" stroke={C.success} strokeOpacity="0.55" />
      <rect x="76" y="68" width="8" height="16" rx="1.5" fill={C.success} fillOpacity="0.5" stroke="none" />
    </Frame>
  );
}

export function LoopTimingIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="26" cy="28" r="17" fill={C.fill} />
      <path d="M26 15V28L34 33" stroke={C.text} strokeOpacity="0.9" />
      <path d="M26 12v2M26 42v2M13 28h2M37 28h2" />
      <path d="M44 14a24 24 0 0 1 4 30" stroke={C.accent} />
      <path d="M44 46l4-2-1-4.5" stroke={C.accent} />
      <circle cx="74" cy="24" r="14" fill={C.danger} fillOpacity="0.14" stroke="none" />
      <circle cx="74" cy="24" r="7" fill={C.danger} fillOpacity="0.8" />
      <path d="M8 76H22V58H44V76H62V58H84V76" stroke={C.accent} strokeWidth="2" />
      <path d="M22 50V84M44 50V84M62 50V84M84 50V84" strokeDasharray="1.5 3" strokeOpacity="0.55" />
      <path d="M22 86H44M22 84v4M44 84v4" stroke={C.xp} />
      <path d="M62 86H84M62 84v4M84 84v4" stroke={C.xp} />
    </Frame>
  );
}

export function VariablesIllustration(props: IllustrationProps) {
  const rows: [number, string, string][] = [[8, 'x', '42'], [35, 'pi', '3.14'], [62, 'led', '']];
  return (
    <Frame {...props}>
      {rows.map(([y, name, val]) => (
        <g key={name}>
          <path d={`M10 ${y + 2}h20l5 10-5 10H10Z`} fill={C.primary} fillOpacity="0.3" />
          <Txt x={14} y={y + 16} size={11}>{name}</Txt>
          <path d={`M40 ${y + 9}h8M40 ${y + 15}h8`} />
          <rect x="54" y={y} width="34" height="24" rx="4" fill={C.fill} />
          {val ? <Txt x={71} y={y + 16} size={12} anchor="middle" fill={C.accent}>{val}</Txt> : null}
        </g>
      ))}
      <rect x="64" y="68" width="14" height="12" rx="6" fill={C.success} fillOpacity="0.35" stroke={C.success} />
      <circle cx="72" cy="74" r="3.6" fill={C.success} stroke="none" />
    </Frame>
  );
}

export function FunctionsIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="22" y="6" width="52" height="34" rx="6" fill={C.primary} fillOpacity="0.25" />
      <path d="M22 16H74" />
      <Txt x={48} y={33} size={13} anchor="middle" fill={C.accent}>f()</Txt>
      {[8, 56].map((x) => (
        <g key={x}>
          <rect x={x} y="62" width="32" height="26" rx="4" fill={C.fill} />
          <path d={`M${x + 6} 71h14M${x + 6} 77h20M${x + 6} 83h10`} strokeOpacity="0.8" />
        </g>
      ))}
      <path d="M24 60C24 52 34 48 38 41M34 44.5l4-3.5.5 5" stroke={C.accent} />
      <path d="M72 60C72 52 62 48 58 41M62 46.5l-4-5.5-.5 5" stroke={C.accent} />
      <path d="M48 41V60M45 56l3 4 3-4" stroke={C.success} strokeDasharray="2 3" />
    </Frame>
  );
}

export function ForLoopIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M66 28A22 22 0 1 1 48 6" stroke={C.accent} strokeWidth="2.2" />
      <path d="M44 1.5l5 4.5-5 4.5" stroke={C.accent} strokeWidth="2.2" />
      <Txt x={48} y={34} size={16} anchor="middle">i</Txt>
      {[0, 1, 2, 3].map((i) => {
        const x = 8 + i * 20.5;
        const on = i === 2;
        return (
          <g key={i}>
            <rect x={x} y="60" width="17" height="19" rx="3" fill={on ? C.primary : C.fill} fillOpacity={on ? 0.4 : 1} stroke={on ? C.accent : C.line} />
            <Txt x={x + 8.5} y={74} size={11} anchor="middle" fill={on ? C.text : C.line}>{String(i)}</Txt>
          </g>
        );
      })}
      <path d="M58.5 56V50M55 53l3.5-3.5L62 53" stroke={C.accent} />
      <path d="M8 86H86" stroke={C.success} strokeOpacity="0.7" strokeDasharray="1.5 3" />
    </Frame>
  );
}

export function StateMachineIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="22" cy="28" r="13" fill={C.fill} />
      <circle cx="74" cy="28" r="13" fill={C.success} fillOpacity="0.22" stroke={C.success} />
      <circle cx="48" cy="72" r="13" fill={C.fill} />
      <circle cx="22" cy="28" r="3" fill={C.line} stroke="none" />
      <circle cx="74" cy="28" r="3.5" fill={C.success} stroke="none" />
      <circle cx="48" cy="72" r="3" fill={C.line} stroke="none" />
      <path d="M36 28H59M54.5 23.5L59 28l-4.5 4.5" stroke={C.accent} />
      <path d="M69 40L55 61M54.5 54.5l.5 7 6.5-2" stroke={C.accent} />
      <path d="M40 63L27 41M26.5 47.5l.5-7 6.5 2.5" stroke={C.accent} />
    </Frame>
  );
}

export function DebugIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="6" y="8" width="62" height="54" rx="5" fill={C.fill} />
      <path d="M13 18h20M13 26h30M13 34h16M13 42h26M13 50h12" strokeOpacity="0.7" />
      <path d="M17 26h6" stroke={C.danger} strokeWidth="2.4" />
      <circle cx="58" cy="52" r="22" fill={C.surface} fillOpacity="0.92" stroke={C.accent} strokeWidth="2.4" />
      <path d="M74 68L88 84" stroke={C.accent} strokeWidth="5" />
      {/* bug */}
      <ellipse cx="58" cy="54" rx="7" ry="9" fill={C.danger} fillOpacity="0.6" stroke={C.danger} />
      <circle cx="58" cy="43" r="3.6" fill={C.danger} fillOpacity="0.6" stroke={C.danger} />
      <path d="M58 45V63M52 50l-6-3M52 55h-7M52 60l-6 4M64 50l6-3M64 55h7M64 60l6 4M55.5 40l-3-5M60.5 40l3-5" stroke={C.danger} />
    </Frame>
  );
}
