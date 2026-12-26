import { C, Frame, type IllustrationProps } from './frame';

const SIDE = Array.from({ length: 6 }, (_, i) => 52 + i * 6);

export function Esp32Illustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="20" y="12" width="52" height="72" rx="6" fill={C.fill} />
      <path d="M28 30V20H36V28H44V20H52V28H60V20H64" stroke={C.accent} />
      <rect x="28" y="38" width="36" height="28" rx="3" fill={C.surface} />
      <path d="M33 46h26M33 52h26M33 58h18" stroke={C.line} strokeOpacity="0.55" />
      {SIDE.map((y) => (
        <circle key={`l${y}`} cx="25" cy={y + 10} r="1.5" fill={C.line} stroke="none" />
      ))}
      {SIDE.map((y) => (
        <circle key={`r${y}`} cx="67" cy={y + 10} r="1.5" fill={C.line} stroke="none" />
      ))}
      <rect x="40" y="72" width="12" height="8" rx="1.5" fill={C.fill} />
      <path d="M80 30a9 9 0 0 1 0 14" stroke={C.accent} />
      <path d="M86 24a18 18 0 0 1 0 26" stroke={C.accent} strokeOpacity="0.5" />
    </Frame>
  );
}
