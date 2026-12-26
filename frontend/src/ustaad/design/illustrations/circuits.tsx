// Circuit-level illustrations: breadboard build, pull-up schematic, LED array, traffic light.
import { C, Frame, type IllustrationProps } from './frame';

const HOLES = Array.from({ length: 12 }, (_, i) => 14 + i * 6.4);

export function BreadboardCircuitIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      {/* Uno */}
      <rect x="6" y="5" width="58" height="26" rx="4" fill={C.fill} />
      <rect x="9" y="10" width="12" height="11" rx="1.5" fill={C.surface} />
      <rect x="34" y="12" width="18" height="8" rx="1.5" fill={C.primary} fillOpacity="0.3" />
      {[16, 22, 28, 34, 40, 46, 52].map((x) => (
        <rect key={x} x={x} y="27" width="2.6" height="2.6" rx="0.6" fill={C.line} stroke="none" />
      ))}
      <circle cx="58" cy="11" r="1.8" fill={C.accent} stroke="none" />
      {/* breadboard */}
      <rect x="6" y="42" width="84" height="50" rx="4" fill={C.fill} />
      <path d="M12 47H84" stroke={C.danger} strokeOpacity="0.7" />
      <path d="M12 87H84" stroke={C.primary} strokeOpacity="0.7" />
      {HOLES.map((x) => (
        <g key={x} fill={C.line} stroke="none" fillOpacity="0.6">
          <circle cx={x} cy="56" r="1" />
          <circle cx={x} cy="61" r="1" />
          <circle cx={x} cy="68" r="1" />
          <circle cx={x} cy="73" r="1" />
        </g>
      ))}
      {/* resistor */}
      <path d="M20.4 61H27M40 61H46.8" />
      <rect x="27" y="57.5" width="13" height="7" rx="3.5" fill={C.xp} fillOpacity="0.55" />
      <path d="M31 57.5v7M34.5 57.5v7" stroke={C.text} strokeOpacity="0.7" />
      {/* LED */}
      <circle cx="62" cy="58" r="13" fill={C.danger} fillOpacity="0.14" stroke="none" />
      <path d="M52.8 66V60a5.8 5.8 0 0 1 11.6 0V66Z" fill={C.danger} fillOpacity="0.5" />
      <path d="M52.8 66h11.6M54.5 66v7M62.7 66v4" />
      {/* jumpers */}
      <path d="M22 30V38H20.4V61" stroke={C.danger} strokeWidth="2.2" />
      <path d="M46.8 61H54.5V66" stroke={C.text} strokeOpacity="0.55" strokeWidth="2.2" />`n      <path d="M46 29V38H86V87" stroke={C.text} strokeOpacity="0.55" strokeWidth="2.2" />
      <path d="M62.7 70V87" stroke={C.text} strokeOpacity="0.55" strokeWidth="2.2" />
    </Frame>
  );
}

export function ButtonPullupIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      {/* 5V rail */}
      <path d="M18 9H42" stroke={C.danger} strokeWidth="2.2" />
      <path d="M30 9V16" />
      {/* pull-up resistor */}
      <path d="M30 16l5 3-10 6 10 6-10 6 5 3" stroke={C.xp} />
      <path d="M30 40V47" />
      <circle cx="30" cy="47" r="2.4" fill={C.accent} stroke="none" />
      {/* to pin */}
      <path d="M30 47H62" stroke={C.accent} />
      <rect x="62" y="38" width="26" height="18" rx="4" fill={C.primary} fillOpacity="0.28" />
      <circle cx="68" cy="47" r="2" fill={C.text} stroke="none" />
      <path d="M74 44h8M74 50h5" strokeOpacity="0.7" />
      {/* switch */}
      <path d="M30 47V58" />
      <circle cx="30" cy="60" r="2" fill={C.fill} />
      <path d="M30 60L40 70" stroke={C.text} strokeOpacity="0.85" />
      <circle cx="30" cy="74" r="2" fill={C.fill} />
      <path d="M30 76V80" />
      {/* press arrow */}
      <path d="M52 62V70M48 67l4 4 4-4" stroke={C.success} />
      {/* GND */}
      <path d="M20 80H40M24 84.5H36M28 89H32" />
    </Frame>
  );
}

const LED_X = [14, 27.5, 41, 54.5, 68, 81.5];

export function LedArrayIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      {LED_X.map((x, i) => {
        const on = i === 2 || i === 3;
        return (
          <g key={x}>
            {on && <circle cx={x} cy="30" r="12" fill={C.danger} fillOpacity="0.16" stroke="none" />}
            <path
              d={`M${x - 4.5} 38V30a4.5 4.5 0 0 1 9 0V38Z`}
              fill={C.danger}
              fillOpacity={on ? 0.75 : 0.14}
            />
            <path d={`M${x - 5.5} 38h11`} />
            <path d={`M${x} 40V54`} strokeDasharray="1.5 3" strokeOpacity="0.8" />
            <rect x={x - 6} y="56" width="12" height="16" rx="2" fill={on ? C.primary : C.fill} fillOpacity={on ? 0.35 : 1} />
            <circle cx={x} cy="64" r="2" fill={on ? C.text : C.line} stroke="none" fillOpacity={on ? 1 : 0.5} />
          </g>
        );
      })}
      <path d="M6 54H4V74H6M91 54H93V74H91" stroke={C.accent} />
      <path d="M14 82h67" stroke={C.accent} strokeOpacity="0.7" />
      <path d="M76 78.5l5 3.5-5 3.5" stroke={C.accent} />
    </Frame>
  );
}

export function TrafficLightIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="26" y="5" width="36" height="84" rx="9" fill={C.fill} />
      <circle cx="44" cy="22" r="16" fill={C.danger} fillOpacity="0.14" stroke="none" />
      {[
        [22, C.danger, 0.85],
        [47, C.xp, 0.2],
        [72, C.success, 0.2],
      ].map(([y, col, o]) => (
        <g key={String(y)}>
          <circle cx="44" cy={y as number} r="9" fill={col as string} fillOpacity={o as number} />
          <path d={`M35.5 ${(y as number) - 5}a10 10 0 0 1 17 0`} strokeOpacity="0.5" />
        </g>
      ))}
      <path d="M44 89v4" />
      {/* timing bars */}
      <path d="M70 22h18" stroke={C.danger} strokeWidth="3" />
      <path d="M70 47h7" stroke={C.xp} strokeWidth="3" />
      <path d="M70 72h14" stroke={C.success} strokeWidth="3" />
      <path d="M12 30V66M8 62l4 4 4-4" stroke={C.accent} strokeOpacity="0.8" />
    </Frame>
  );
}
