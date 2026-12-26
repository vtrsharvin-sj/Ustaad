import { C, Frame, type IllustrationProps } from './frame';

export function ButtonIllustration(props: IllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M22 54H12M22 68H12M74 54H84M74 68H84" />
      <rect x="22" y="44" width="52" height="34" rx="7" fill={C.fill} />
      <rect x="42" y="38" width="12" height="8" fill={C.fill} />
      <rect x="32" y="26" width="32" height="14" rx="7" fill={C.primary} fillOpacity="0.85" />
      <path d="M38 31h8" stroke={C.text} strokeOpacity="0.7" />
      <circle cx="29" cy="71" r="1.6" fill={C.line} stroke="none" />
      <circle cx="67" cy="71" r="1.6" fill={C.line} stroke="none" />
      <circle cx="29" cy="51" r="1.6" fill={C.line} stroke="none" />
      <circle cx="67" cy="51" r="1.6" fill={C.line} stroke="none" />
      <path d="M48 8v8M44 12l4 4 4-4" stroke={C.accent} />
    </Frame>
  );
}
