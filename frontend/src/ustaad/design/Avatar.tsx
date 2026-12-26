// Ustaad tutor avatar: a round-faced teacher with glasses and a small cyan LED
// on a circuit-trace antenna (the same idea as the monogram).
import './avatar.css';

export type AvatarState = 'idle' | 'thinking' | 'happy' | 'concerned';

export interface AvatarProps {
  size?: number;
  state?: AvatarState;
  /** Accessible name. Without it the avatar is decorative (aria-hidden). */
  label?: string;
}

const LINE = 'var(--u-text-muted, #a3b0c8)';
const FILL = 'var(--u-surface-2, #18223a)';
const TEXT = 'var(--u-text, #e8edf7)';
const PRIMARY = 'var(--u-primary, #3b82f6)';
const ACCENT = 'var(--u-accent, #22d3ee)';
const XP = 'var(--u-xp, #f59e0b)';

function Eyes({ state }: { state: AvatarState }) {
  if (state === 'happy') {
    return (
      <>
        <path d="M31 55Q36 48 41 55" stroke={TEXT} strokeWidth="2.2" />
        <path d="M55 55Q60 48 65 55" stroke={TEXT} strokeWidth="2.2" />
      </>
    );
  }
  const dx = state === 'thinking' ? 2.5 : 0;
  const dy = state === 'thinking' ? -2.5 : 0;
  const r = state === 'concerned' ? 2.2 : 2.8;
  return (
    <>
      <circle cx={36 + dx} cy={54 + dy} r={r} fill={TEXT} stroke="none" />
      <circle cx={60 + dx} cy={54 + dy} r={r} fill={TEXT} stroke="none" />
    </>
  );
}

function Mouth({ state }: { state: AvatarState }) {
  switch (state) {
    case 'happy':
      return <path d="M38 66Q48 80 58 66Z" fill={TEXT} fillOpacity="0.85" stroke={TEXT} strokeWidth="1.5" />;
    case 'concerned':
      return <path d="M42 72Q48 66 54 72" stroke={TEXT} strokeWidth="2" />;
    case 'thinking':
      return <path d="M43 69H53" stroke={TEXT} strokeWidth="2" />;
    default:
      return <path d="M41 68Q48 74 55 68" stroke={TEXT} strokeWidth="2" />;
  }
}

export function Avatar({ size = 64, state = 'idle', label }: AvatarProps) {
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
  const ledColour = state === 'concerned' ? XP : ACCENT;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 96 96"
      width={size}
      height={size}
      fill="none"
      stroke={LINE}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      data-state={state}
      {...a11y}
    >
      {/* circuit-trace antenna ending in the LED */}
      <path d="M48 19V12" stroke={ACCENT} />
      <circle cx="48" cy="9" r={state === 'happy' ? 9 : 7} fill={ledColour} fillOpacity="0.22" stroke="none" />
      <circle cx="48" cy="9" r="3.2" fill={ledColour} stroke="none" />
      {/* head */}
      <circle cx="48" cy="54" r="32" fill={FILL} />
      <path d="M17 49A31 31 0 0 1 79 49Q48 40 17 49Z" fill={PRIMARY} fillOpacity="0.9" />
      {/* glasses */}
      <circle cx="36" cy="54" r="10" />
      <circle cx="60" cy="54" r="10" />
      <path d="M46 53Q48 51 50 53M26 52L19 50M70 52L77 50" />
      {state === 'concerned' && <path d="M28 44L42 40M68 44L54 40" stroke={TEXT} strokeWidth="2" />}
      <Eyes state={state} />
      <Mouth state={state} />
      {state === 'thinking' && (
        <g stroke="none" fill={ACCENT}>
          <circle className="u-avatar-dot" cx="76" cy="26" r="2.6" />
          <circle className="u-avatar-dot" cx="84" cy="20" r="2.6" />
          <circle className="u-avatar-dot" cx="92" cy="14" r="2.6" />
        </g>
      )}
    </svg>
  );
}
