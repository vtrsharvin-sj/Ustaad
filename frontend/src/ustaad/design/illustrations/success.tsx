import { C, Frame, type IllustrationProps } from './frame';

/**
 * Topic-complete art: a closed circuit (battery, resistor, lit LED) with a check mark badge.
 * The check draws itself once; under reduced motion (CSS) it simply appears.
 * Original artwork in the shared 96x96 stroke system.
 */
export function SuccessIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <g className="u-success-art">
        {/* glow behind the lit LED */}
        <circle cx="68" cy="52" r="17" fill={C.success} fillOpacity="0.14" stroke="none" />
        {/* closed loop: battery (left), resistor (top), LED (right) */}
        <path d="M14 56V28a6 6 0 0 1 6-6h14" />
        <path d="M62 22h4a6 6 0 0 1 6 6v6" />
        <path d="M14 56v14a6 6 0 0 0 6 6h46a6 6 0 0 0 6-6V64" />
        {/* battery cells */}
        <path d="M8 44h12M11 50h6" stroke={C.xp} />
        {/* resistor */}
        <path d="M34 22l3-5 4 10 4-10 4 10 3-5h6" stroke={C.accent} />
        {/* LED, lit */}
        <path d="M62 64V50a6 6 0 0 1 12 0v14Z" fill={C.success} fillOpacity="0.4" stroke={C.success} />
        <path d="M58 64h20" stroke={C.success} />
        <path d="M68 38V35M57 42l-2-2M79 42l2-2M54 52h-3M82 52h3" stroke={C.success} />
        {/* check badge */}
        <circle cx="30" cy="48" r="11" fill={C.surface} stroke={C.success} />
        <path className="u-success-art__check" d="m24.5 48.5 4 4 7.5-8.5" stroke={C.success} strokeWidth="2.4" />
      </g>
    </Frame>
  );
}
