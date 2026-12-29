import { BookOpen, CircleCheck, Lightbulb, LoaderCircle } from 'lucide-react';
import './avatar.css';

export type AvatarState = 'idle' | 'thinking' | 'happy' | 'concerned';

export interface AvatarProps {
  size?: number;
  state?: AvatarState;
  /** Accessible name. Without it the avatar is decorative (aria-hidden). */
  label?: string;
}

const statusIcons = { idle: BookOpen, thinking: LoaderCircle, happy: CircleCheck, concerned: Lightbulb };

export function Avatar({ size = 32, state = 'idle', label }: AvatarProps) {
  const Icon = statusIcons[state];
  return (
    <Icon size={size} strokeWidth={1.8} data-state={state} className="u-tutor-status-icon"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label} />
  );
}
