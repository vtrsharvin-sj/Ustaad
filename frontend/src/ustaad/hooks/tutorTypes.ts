// Shared types for the tutor hooks.
import type { useLessonSession } from './useLessonSession';

/** The shape the lesson session hook returns (the tutor hooks only read and call it). */
export type UseLessonSessionApi = ReturnType<typeof useLessonSession>;
export type Lang = 'en-IN' | 'hi-IN' | 'ta-IN';
export const LANG_NAMES: Record<Lang, string> = { 'en-IN': 'English', 'hi-IN': 'हिंदी', 'ta-IN': 'தமிழ்' };
export const LANG_SHORT: Record<Lang, string> = { 'en-IN': 'EN', 'hi-IN': 'हि', 'ta-IN': 'த' };
