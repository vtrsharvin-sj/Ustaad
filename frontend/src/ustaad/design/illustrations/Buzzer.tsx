import { C, Frame, type IllustrationProps } from './frame';

export function BuzzerIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="42" cy="44" r="23" fill={C.fill} />
      <circle cx="42" cy="44" r="14" />
      <circle cx="42" cy="44" r="4" fill={C.line} stroke="none" />
      <path d="M32 21l2 4" />
      <path d="M33 67V86M51 67V80" />
      <path d="M29 76h-4M27 74v4" stroke={C.accent} />
      <path d="M72 30a18 18 0 0 1 0 28" stroke={C.accent} />
      <path d="M80 24a28 28 0 0 1 0 40" stroke={C.accent} />
      <path d="M86 20a35 35 0 0 1 0 48" stroke={C.accent} strokeOpacity="0.45" />
    </Frame>
  );
}
