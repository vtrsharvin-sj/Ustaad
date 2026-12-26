// Pure mapping from onboarding answers to the defaults they set (Requirements 8.5, 8.6, 13.16, 8.7).
import type { ProgressDoc } from '../services/storage/types';
import type { PrefLang, WiringDifficulty } from '../services/storage/prefs';

export type Experience = ProgressDoc['profile']['experience'];
export type Preference = ProgressDoc['profile']['preference'];

export const EXPERIENCES: readonly Experience[] = ['beginner', 'some', 'programmer'];
export const PREFERENCES: readonly Preference[] = ['text', 'voice', 'hands-on'];
export const LANGUAGES: readonly PrefLang[] = ['en-IN', 'hi-IN', 'ta-IN'];

/** Complete beginners are guided, learners with some knowledge practise, programmers are challenged. */
export function difficultyFor(experience: Experience): WiringDifficulty {
  return experience === 'beginner' ? 'guided' : experience === 'some' ? 'practice' : 'challenge';
}

/** Only "voice and text" turns automatic narration on. */
export function autoNarrationFor(preference: Preference): boolean {
  return preference === 'voice';
}

export interface OnboardingAnswers {
  lang: PrefLang;
  experience: Experience;
  preference: Preference;
  displayName?: string;
}

/** Skip saves English, complete beginner and text. */
export const SKIP_ANSWERS: OnboardingAnswers = { lang: 'en-IN', experience: 'beginner', preference: 'text' };

/** Trimmed, length-limited display name, or undefined when empty. */
export function cleanName(raw: string | undefined): string | undefined {
  const n = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return n || undefined;
}
