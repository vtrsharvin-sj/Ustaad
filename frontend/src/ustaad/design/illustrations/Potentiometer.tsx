import { C, Frame, type IllustrationProps } from './frame';

// Tick marks on a 270 degree sweep around the knob.
const TICKS = Array.from({ length: 7 }, (_, i) => {
  const a = ((-225 + i * 45) * Math.PI) / 180;
  const cx = 48;
  const cy = 38;
  return [cx + Math.cos(a) * 29, cy + Math.sin(a) * 29, cx + Math.cos(a) * 33, cy + Math.sin(a) * 33] as const;
});

export function PotentiometerIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      {TICKS.map(([x1, y1, x2, y2], i) => (
        <path key={i} d={`M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`} stroke={i < 4 ? C.accent : C.line} />
      ))}
      <rect x="22" y="62" width="52" height="10" rx="3" fill={C.fill} />
      <circle cx="48" cy="38" r="22" fill={C.fill} />
      <circle cx="48" cy="38" r="14" fill={C.primary} fillOpacity="0.25" />
      <path d="M48 38L56 27" stroke={C.accent} strokeWidth="3" />
      <circle cx="48" cy="38" r="2.5" fill={C.line} stroke="none" />
      <path d="M32 72V86M48 72V86M64 72V86" />
    </Frame>
  );
}
