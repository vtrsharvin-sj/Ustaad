// Tasks 15.4 and 15.7: thumbnail size cap and aspect ratio; templates use verified topic circuits and
// only registered component metadata.
import { describe, expect, it } from 'vitest';
import metadataJson from '../../../public/components-metadata.json' with { type: 'json' };
import { stripBrandPrefix, isBoardComponentType } from '../../utils/exampleToBuildNetlistInput';
import { PROJECT_TEMPLATES, templateEntries, templateLesson, templatePayload } from '../../ustaad/projects/templates';
import { isUnopenedTemplate } from '../../ustaad/services/projectFile';
import { buildThumbnail, createThumbnailThrottle, THUMBNAIL_MAX_BYTES, thumbnailSvg } from '../../ustaad/services/thumbnail';
import { LESSONS } from '../../ustaad/lessons';
import { completeWiresOf } from '../../ustaad/lessons/circuits';

const ids = new Set((metadataJson as { components: { id: string }[] }).components.map((c) => c.id));
const payload = (nWires: number) => ({
  files: {},
  boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 50, y: 50 }],
  components: [{ id: 'led1', metadataId: 'led', x: 400, y: 80, properties: {} }],
  wires: Array.from({ length: nWires }, (_, i) => ({
    id: `w${i}`,
    start: { componentId: 'arduino-uno', pinName: '13', x: 100 + i, y: 60 },
    end: { componentId: 'led1', pinName: 'A', x: 410, y: 90 + i },
    waypoints: [{ x: 300, y: 60 + i }],
    color: i % 2 ? '#ef4444' : 'green',
  })),
});

describe('thumbnails', () => {
  it('draws boards, parts and wires in a fixed 16:10 frame that never stretches', () => {
    const svg = thumbnailSvg(payload(3))!;
    expect(svg).toContain('viewBox="0 0 320 200"');
    expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
    expect(svg.match(/<path d="M/g)).toHaveLength(3);
    expect(svg.match(/<rect/g)!.length).toBe(3); // background, board, LED
  });

  it('stays under the 60 KB cap, and returns null instead of exceeding it', () => {
    const url = buildThumbnail(payload(40))!;
    expect(url.startsWith('data:image/svg+xml')).toBe(true);
    expect(new TextEncoder().encode(url).length).toBeLessThanOrEqual(THUMBNAIL_MAX_BYTES);
    expect(buildThumbnail(payload(2000))).toBeNull();
    expect(buildThumbnail(payload(40), 500)).toBeNull();
  });

  it('has nothing to draw for an empty canvas', () => {
    expect(buildThumbnail({ files: {}, boards: [], components: [], wires: [] })).toBeNull();
  });

  it('never copies markup from stored colours', () => {
    const p = payload(1);
    (p.wires[0] as { color: string }).color = '"/><script>alert(1)</script>';
    const svg = thumbnailSvg(p)!;
    expect(svg).not.toContain('<script');
  });

  it('is rebuilt at most once per 30 s', () => {
    let now = 0;
    const th = createThumbnailThrottle(() => now);
    let n = 0;
    const make = () => `t${++n}`;
    expect(th.next(make)).toBe('t1');
    now = 10_000;
    expect(th.next(make)).toBe('t1');
    now = 31_000;
    expect(th.next(make)).toBe('t2');
  });
});

describe('starter templates', () => {
  it('offers 15 starter projects, each from an existing topic', () => {
    expect(PROJECT_TEMPLATES.map((t) => t.id)).toEqual([
      'resistor-basics', 'current-path', 'push-button', 'potentiometer', 'pwm-dimmer',
      'rgb-mixing', 'servo-sweep', 'light-sensor', 'night-light', 'blink',
      'traffic-light', 'button-led', 'temperature', 'ultrasonic', 'buzzer-alarm',
    ]);
    for (const t of PROJECT_TEMPLATES) expect(LESSONS.some((l) => l.id === t.lessonId)).toBe(true);
  });

  it('use only registered component metadata ids and the topic code', () => {
    for (const t of PROJECT_TEMPLATES) {
      const lesson = templateLesson(t);
      expect(lesson.code.length).toBeGreaterThan(20);
      // The finished circuit: Support wires plus every wire the learner builds.
      const wires = completeWiresOf(lesson);
      expect(wires.length, t.id).toBeGreaterThan(0);
      expect(new Set(wires.map((w) => w.id)).size).toBe(wires.length);
      for (const c of lesson.components) {
        if (isBoardComponentType(c.type)) continue;
        expect(ids.has(stripBrandPrefix(c.type)), `${t.id}: ${c.type}`).toBe(true);
      }
    }
  });

  it('start as unopened templates and have localised names', () => {
    for (const t of PROJECT_TEMPLATES) expect(isUnopenedTemplate(templatePayload(t))).toBe(true);
    const entries = templateEntries();
    expect(entries.every((e) => e.name && !e.name.startsWith('templates.'))).toBe(true);
    expect(entries.find((e) => e.id === 'temperature')?.board).toBe('arduino-nano');
  });
});
