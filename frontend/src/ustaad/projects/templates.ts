// Starter templates for personal projects (task 15.7).
//
// Each template is a topic's complete, verified circuit and its working sketch: every part and every wire of
// the topic (Support and Learner wires), loaded through the same loader the topics use. A new project made
// from a template stores only `templateLessonId`; the first time it is opened the workspace builds the
// circuit with the topic loader and saves the result as the project's own circuit.
import { getLesson } from '../lessons';
import type { LessonV2 } from '../core/types';
import { ustaadI18n } from '../i18n/instance';
import { registerProjectTemplates, type ProjectTemplateEntry } from '../services/projectActions';
import type { WorkspacePayload } from '../services/storage/types';

export interface ProjectTemplate {
  id: string;
  /** Topic whose circuit and code the template uses. */
  lessonId: string;
}

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  { id: 'resistor-basics', lessonId: 'l25' },
  { id: 'current-path', lessonId: 'l26' },
  { id: 'push-button', lessonId: 'l11' },
  { id: 'potentiometer', lessonId: 'l19' },
  { id: 'pwm-dimmer', lessonId: 'l25' },
  { id: 'rgb-mixing', lessonId: 'l28' },
  { id: 'servo-sweep', lessonId: 'l29' },
  { id: 'light-sensor', lessonId: 'l34' },
  { id: 'night-light', lessonId: 'l35' },
  { id: 'blink', lessonId: 'l4' },
  { id: 'traffic-light', lessonId: 'l20' },
  { id: 'button-led', lessonId: 'l12' },
  { id: 'temperature', lessonId: 'l32' },
  { id: 'ultrasonic', lessonId: 'l37' },
  { id: 'buzzer-alarm', lessonId: 'l23' },
];

export function templateLesson(t: ProjectTemplate): LessonV2 {
  const lesson = getLesson(t.lessonId);
  if (!lesson) throw new Error(`Template ${t.id}: topic ${t.lessonId} does not exist`);
  return lesson;
}

/** Payload of a project made from a template before it is first opened. */
export function templatePayload(t: ProjectTemplate): WorkspacePayload {
  return { templateLessonId: t.lessonId, files: {}, components: [], wires: [], boards: [], activeBoardId: null };
}

/** Localised entries for the My Projects page and the Playground. Names follow the current language. */
export function templateEntries(): ProjectTemplateEntry[] {
  return PROJECT_TEMPLATES.map((tpl) => {
    const lesson = templateLesson(tpl);
    return {
      id: tpl.id,
      get name() {
        return ustaadI18n.t(`templates.${tpl.id}.name`);
      },
      get description() {
        return ustaadI18n.t(`templates.${tpl.id}.description`);
      },
      board: lesson.board,
      createPayload: () => templatePayload(tpl),
    };
  });
}

let registered = false;
/** Registers the templates with the My Projects page. Safe to call more than once. */
export function registerTemplates(): void {
  if (registered) return;
  registered = true;
  registerProjectTemplates(templateEntries());
}
