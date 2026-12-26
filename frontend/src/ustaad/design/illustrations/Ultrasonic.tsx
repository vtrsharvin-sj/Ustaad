import { C, Frame, type IllustrationProps } from './frame';

export function UltrasonicIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M38 22a14 14 0 0 1 20 0" stroke={C.accent} />
      <path d="M31 14a24 24 0 0 1 34 0" stroke={C.accent} strokeOpacity="0.5" />
      <rect x="8" y="28" width="80" height="42" rx="6" fill={C.fill} />
      <circle cx="29" cy="49" r="14" fill={C.surface} />
      <circle cx="29" cy="49" r="8" />
      <circle cx="29" cy="49" r="2.5" fill={C.line} stroke="none" />
      <circle cx="67" cy="49" r="14" fill={C.surface} />
      <circle cx="67" cy="49" r="8" />
      <circle cx="67" cy="49" r="2.5" fill={C.line} stroke="none" />
      <rect x="43" y="43" width="10" height="9" rx="2" />
      <path d="M36 70V80M44 70V80M52 70V80M60 70V80" />
      <circle cx="48" cy="34" r="1.6" fill={C.primary} stroke="none" />
    </Frame>
  );
}
