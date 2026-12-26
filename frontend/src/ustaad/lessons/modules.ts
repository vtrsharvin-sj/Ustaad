// Module metadata for the course "Electronics & Arduino" (5 modules x 10 topics).
// Topic ids, skills and duration are derived from LESSONS; text lives in i18n under `module.<n>.*`.
import type { IllustrationId, LessonV2, SkillId } from '../core/types';
import { estimateMinutes } from '../core/duration';
import { LESSONS } from './index';

export type ModuleNumber = 1 | 2 | 3 | 4 | 5;

export interface ModuleInfo {
  number: ModuleNumber;
  /** i18n prefix: `module.<n>`. Keys: `.build`, `.outcome`, `.objectives.0..` (title is `levels.<n>`). */
  i18nPrefix: string;
  titleKey: string;
  objectiveCount: number;
  topicIds: string[];
  assessmentTopicId: string;
  skills: SkillId[];
  illustration: IllustrationId;
  durationMinutes: number;
}

export const MODULE_NUMBERS: readonly ModuleNumber[] = [1, 2, 3, 4, 5];

const OBJECTIVE_COUNTS: Record<ModuleNumber, number> = { 1: 4, 2: 4, 3: 4, 4: 4, 5: 4 };

const MODULE_ILLUSTRATIONS: Record<ModuleNumber, IllustrationId> = {
  1: 'breadboard-circuit',
  2: 'button-pullup',
  3: 'sound-wave',
  4: 'temp-light-sensor',
  5: 'smart-home',
};

function buildModule(n: ModuleNumber): ModuleInfo {
  const topics: LessonV2[] = LESSONS.filter((l) => l.level === n);
  const skills: SkillId[] = [];
  for (const t of topics) for (const s of t.skills) if (!skills.includes(s)) skills.push(s);
  const assessment = topics.find((t) => t.isChallenge);
  return {
    number: n,
    i18nPrefix: `module.${n}`,
    titleKey: `levels.${n}`,
    objectiveCount: OBJECTIVE_COUNTS[n],
    topicIds: topics.map((t) => t.id),
    assessmentTopicId: assessment ? assessment.id : `l${n * 10}`,
    skills,
    illustration: MODULE_ILLUSTRATIONS[n],
    durationMinutes: topics.reduce((sum, t) => sum + estimateMinutes(t), 0),
  };
}

export const MODULES: readonly ModuleInfo[] = MODULE_NUMBERS.map(buildModule);

export function getModule(n: number): ModuleInfo | undefined {
  return MODULES.find((m) => m.number === n);
}

export function moduleOfTopic(topicId: string): ModuleInfo | undefined {
  return MODULES.find((m) => m.topicIds.includes(topicId));
}