import { C, Frame, type IllustrationProps } from './frame';

const HEADER = Array.from({ length: 9 }, (_, i) => 32 + i * 7);

export function UnoIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="6" y="22" width="84" height="52" rx="6" fill={C.fill} />
      <rect x="6" y="28" width="18" height="18" rx="2" fill={C.surface} />
      <rect x="6" y="54" width="15" height="14" rx="2" fill={C.surface} />
      <circle cx="33" cy="40" r="4" stroke={C.accent} />
      <rect x="42" y="38" width="28" height="14" rx="2" fill={C.primary} fillOpacity="0.3" />
      <path d="M47 38v-3M53 38v-3M59 38v-3M65 38v-3M47 52v3M53 52v3M59 52v3M65 52v3" />
      {HEADER.map((x) => (
        <rect key={`t${x}`} x={x} y="25" width="3.5" height="3.5" rx="0.8" fill={C.line} stroke="none" />
      ))}
      {HEADER.map((x) => (
        <rect key={`b${x}`} x={x} y="67" width="3.5" height="3.5" rx="0.8" fill={C.line} stroke="none" />
      ))}
      <circle cx="82" cy="46" r="7" fill={C.accent} fillOpacity="0.18" stroke="none" />
      <circle cx="82" cy="46" r="2.4" fill={C.accent} stroke="none" />
    </Frame>
  );
}
