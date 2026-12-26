import { C, Frame, type IllustrationProps } from './frame';

export function RgbIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="48" cy="36" r="30" fill={C.accent} fillOpacity="0.1" stroke="none" />
      <path d="M32 54V38a16 16 0 0 1 32 0V54Z" fill={C.fill} />
      <circle cx="42" cy="40" r="7" fill={C.danger} fillOpacity="0.55" stroke="none" />
      <circle cx="54" cy="40" r="7" fill={C.success} fillOpacity="0.55" stroke="none" />
      <circle cx="48" cy="31" r="7" fill={C.primary} fillOpacity="0.6" stroke="none" />
      <rect x="28" y="54" width="40" height="6" rx="3" fill={C.fill} />
      <path d="M36 60V78M44 60V86M52 60V78M60 60V78" />
      <path d="M36 82h0" stroke={C.danger} strokeWidth="3" />
      <path d="M52 82h0" stroke={C.success} strokeWidth="3" />
      <path d="M60 82h0" stroke={C.primary} strokeWidth="3" />
    </Frame>
  );
}
