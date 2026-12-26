import { C, Frame, type IllustrationProps } from './frame';

export function ServoIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M32 22A22 22 0 0 1 72 22" stroke={C.accent} strokeDasharray="2 4" />
      <path d="M72 22l-1-5M72 22l-5-1" stroke={C.accent} />
      <rect x="10" y="54" width="64" height="10" rx="2" fill={C.fill} />
      <circle cx="16" cy="59" r="1.8" />
      <circle cx="68" cy="59" r="1.8" />
      <rect x="20" y="36" width="44" height="36" rx="6" fill={C.fill} />
      <rect x="46" y="28" width="12" height="10" fill={C.fill} />
      <rect x="46" y="12" width="12" height="28" rx="6" fill={C.primary} fillOpacity="0.85" />
      <circle cx="52" cy="34" r="2" fill={C.text} stroke="none" />
      <circle cx="52" cy="18" r="1.6" fill={C.text} stroke="none" />
      <path d="M20 50H8M20 56H8M20 62H8" />
      <path d="M8 50h0M8 56h0" stroke={C.xp} strokeWidth="3" />
      <path d="M8 62h0" stroke={C.danger} strokeWidth="3" />
    </Frame>
  );
}
