import { C, Frame, type IllustrationProps } from './frame';

// Light dependent resistor: disc with a serpentine track, light arriving from the corner.
export function SensorIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M10 10l12 12M22 8l10 10M8 22l10 10" stroke={C.xp} />
      <circle cx="56" cy="46" r="26" fill={C.fill} />
      <path d="M42 34H70V42H42V50H70V58H42" stroke={C.accent} />
      <path d="M48 72V88M64 72V88" />
    </Frame>
  );
}
