import { C, Frame, type IllustrationProps } from './frame';

const MEGA = Array.from({ length: 11 }, (_, i) => 18 + i * 6.5);
const NANO = Array.from({ length: 6 }, (_, i) => 32 + i * 6.5);

export function NanoMegaIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="6" y="12" width="84" height="40" rx="5" fill={C.fill} />
      <rect x="6" y="18" width="14" height="14" rx="2" fill={C.surface} />
      <rect x="40" y="26" width="24" height="12" rx="2" fill={C.primary} fillOpacity="0.3" />
      {MEGA.map((x) => (
        <rect key={`m${x}`} x={x + 6} y="15" width="3" height="3" rx="0.7" fill={C.line} stroke="none" />
      ))}
      {MEGA.map((x) => (
        <rect key={`n${x}`} x={x + 6} y="46" width="3" height="3" rx="0.7" fill={C.line} stroke="none" />
      ))}
      <rect x="18" y="56" width="62" height="26" rx="5" fill={C.surface} />
      <rect x="12" y="62" width="10" height="14" rx="2" fill={C.fill} />
      <rect x="46" y="64" width="16" height="10" rx="2" fill={C.primary} fillOpacity="0.3" />
      {NANO.map((x) => (
        <rect key={`a${x}`} x={x + 12} y="59" width="3" height="3" rx="0.7" fill={C.line} stroke="none" />
      ))}
      {NANO.map((x) => (
        <rect key={`c${x}`} x={x + 12} y="76" width="3" height="3" rx="0.7" fill={C.line} stroke="none" />
      ))}
      <circle cx="73" cy="69" r="2.2" fill={C.accent} stroke="none" />
    </Frame>
  );
}
