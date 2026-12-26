import { C, Frame, type IllustrationProps } from './frame';

export function ResistorIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M8 48H27M69 48H88" />
      <rect x="24" y="33" width="48" height="30" rx="15" fill={C.fill} />
      <path d="M36 35.5V60.5" stroke={C.xp} strokeWidth="5" strokeLinecap="butt" />
      <path d="M46 34.5V61.5" stroke={C.primary} strokeWidth="5" strokeLinecap="butt" />
      <path d="M56 34.5V61.5" stroke={C.xp} strokeWidth="5" strokeLinecap="butt" />
      <path d="M64 37V59" stroke={C.line} strokeWidth="2" strokeLinecap="butt" />
      <path d="M30 18l-6 6M48 14v7M66 18l6 6" stroke={C.accent} />
      <path d="M36 80h24" stroke={C.accent} />
    </Frame>
  );
}
