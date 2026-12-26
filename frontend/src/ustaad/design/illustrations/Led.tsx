import { C, Frame, type IllustrationProps } from './frame';

export function LedIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="48" cy="36" r="30" fill={C.danger} fillOpacity="0.12" stroke="none" />
      <path d="M48 6V10M20 18l3 3M76 18l-3 3M12 36h4M80 36h4" stroke={C.danger} />
      <path d="M32 54V38a16 16 0 0 1 32 0V54Z" fill={C.danger} fillOpacity="0.35" />
      <path d="M39 40a9 9 0 0 1 6-8" stroke={C.text} strokeOpacity="0.8" />
      <rect x="28" y="54" width="40" height="6" rx="3" fill={C.fill} />
      <path d="M40 60V86" />
      <path d="M56 60V76" />
      <path d="M33 86h14" stroke={C.accent} />
    </Frame>
  );
}
