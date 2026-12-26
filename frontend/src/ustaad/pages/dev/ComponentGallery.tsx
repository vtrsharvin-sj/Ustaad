import React, { useState, useSyncExternalStore } from 'react';
import { Moon, Sun, Plus, Settings, Trash2, ArrowRight, Check, Flame, Inbox, Zap, Play } from 'lucide-react';
import { getResolvedTheme, setThemeMode, subscribeTheme } from '../../../lib/theme';
import '../../design/index.css';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorCard, IconButton, Kbd, ProgressBar, ProgressRing,
  SegmentedControl, Skeleton, Tabs, ToastProvider, Tooltip, useToast,
} from '../../design/components';

import { LessonCard, LessonCardSkeleton } from '../../components/LessonCard/LessonCard';
import { LESSONS } from '../../lessons';
// Real lesson content, with sample (made-up) states for review.
const byNum = (n: number) => LESSONS.find((l) => l.num === n) ?? LESSONS[0];
const SAMPLE_LESSONS = { done: byNum(1), active: byNum(3), available: byNum(4), locked: byNum(11), challenge: byNum(10) };
/** Dev-only review page for every Ustaad primitive. Route: /ustaad-dev/components (DEV builds only). */

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--u-space-4)' }}>
    <h2 className="u-h2" style={{ margin: 0 }}>{title}</h2>
    {children}
  </section>
);
const Row: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => (
  <div>
    {label && <div className="u-small" style={{ color: 'var(--u-text-muted)', marginBottom: 'var(--u-space-2)' }}>{label}</div>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--u-space-3)', alignItems: 'center' }}>{children}</div>
  </div>
);

const ToastDemo: React.FC = () => {
  const toast = useToast();
  return (
    <Row>
      <Button onClick={() => toast.show({ title: 'Circuit complete', description: '+5 XP for wiring the LED.', variant: 'success' })}>Success toast</Button>
      <Button onClick={() => toast.show({ title: 'Check your wiring', description: 'The LED is backwards.', variant: 'warning' })}>Warning toast</Button>
      <Button onClick={() => toast.show({ title: 'Voice unavailable', description: 'The text is still here.', variant: 'error' })}>Error toast</Button>
      <Button onClick={() => toast.show({ title: 'Saved on this device', variant: 'info' })}>Info toast</Button>
    </Row>
  );
};

const Gallery: React.FC = () => {
  const theme = useSyncExternalStore(subscribeTheme, getResolvedTheme, getResolvedTheme);
  const [seg, setSeg] = useState('guided');
  const [dialog, setDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('overview');

  return (
    <main className="u-root" style={{ minHeight: '100vh', fontFamily: 'var(--u-font-sans)' }}>
      <div style={{ maxWidth: 960, margin: '0 auto', padding: 'var(--u-space-6) var(--u-space-4) var(--u-space-8)', display: 'flex', flexDirection: 'column', gap: 'var(--u-space-6)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--u-space-4)', flexWrap: 'wrap' }}>
          <div>
            <h1 className="u-h1" style={{ margin: 0 }}>Component gallery</h1>
            <p className="u-body" style={{ margin: 0, color: 'var(--u-text-muted)' }}>Ustaad primitives. Development only.</p>
          </div>
          <SegmentedControl
            label="Theme"
            value={theme}
            onChange={(v) => setThemeMode(v)}
            options={[
              { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
              { value: 'light', label: 'Light', icon: <Sun size={14} /> },
            ]}
          />
        </header>

        <Section title="Button">
          <Row label="Variants (md)">
            <Button variant="primary">Continue learning</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" leadingIcon={<Trash2 size={16} />}>Delete</Button>
          </Row>
          <Row label="Large, with icons">
            <Button variant="primary" size="lg" trailingIcon={<ArrowRight size={18} />}>Start topic 1</Button>
            <Button variant="secondary" size="lg" leadingIcon={<Plus size={18} />}>New project</Button>
          </Row>
          <Row label="States: disabled, loading (click to toggle)">
            <Button variant="primary" disabled>Disabled</Button>
            <Button variant="secondary" disabled>Disabled</Button>
            <Button variant="primary" loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1800); }}>
              {loading ? 'Saving' : 'Save changes'}
            </Button>
            <Button variant="secondary" loading>Loading</Button>
          </Row>
        </Section>

        <Section title="IconButton and Tooltip">
          <Row>
            <IconButton label="Run simulation" icon={<Play size={18} />} />
            <IconButton label="Settings" icon={<Settings size={18} />} variant="secondary" />
            <IconButton label="Delete project" icon={<Trash2 size={18} />} variant="danger" />
            <IconButton label="Add" icon={<Plus size={20} />} size="lg" variant="secondary" />
            <IconButton label="Unavailable" icon={<Zap size={18} />} disabled />
            <Tooltip content="Shown on hover and keyboard focus. Escape closes it." placement="bottom">
              <Button variant="ghost">Hover or focus me</Button>
            </Tooltip>
            <span className="u-small" style={{ color: 'var(--u-text-muted)' }}>Shortcut <Kbd>Ctrl</Kbd> + <Kbd>Z</Kbd></span>
          </Row>
        </Section>

        <Section title="Card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--u-space-4)' }}>
            <Card>
              <div className="u-h2" style={{ marginBottom: 'var(--u-space-1)' }}>Static card</div>
              <p className="u-body" style={{ margin: 0, color: 'var(--u-text-muted)' }}>16px radius, 1px border, shadow-1.</p>
            </Card>
            <Card interactive as="button" style={{ font: 'inherit' }}>
              <div className="u-h2" style={{ marginBottom: 'var(--u-space-1)' }}>Interactive card</div>
              <p className="u-body" style={{ margin: 0, color: 'var(--u-text-muted)' }}>Lifts on hover, focusable.</p>
            </Card>
            <Card raised>
              <div className="u-h2" style={{ marginBottom: 'var(--u-space-1)' }}>Raised card</div>
              <p className="u-body" style={{ margin: 0, color: 'var(--u-text-muted)' }}>Uses surface-2.</p>
            </Card>
          </div>
        </Section>

        <Section title="Badge">
          <Row>
            <Badge>Beginner</Badge>
            <Badge tone="primary">Module 2</Badge>
            <Badge tone="success" icon={<Check size={12} />}>Completed</Badge>
            <Badge tone="xp" icon={<Zap size={12} />}>+10 XP</Badge>
            <Badge tone="danger">Locked</Badge>
            <Badge tone="xp" icon={<Flame size={12} />}>3 day streak</Badge>
          </Row>
        </Section>

        <Section title="Progress">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--u-space-5)', alignItems: 'center' }}>
            <ProgressBar label="Module 1" value={6} max={10} showLabel />
            <ProgressBar label="Topic steps" value={2} max={4} showLabel tone="accent" />
            <ProgressBar label="Course" value={100} showLabel tone="success" />
            <ProgressBar label="Slim bar" value={40} size="sm" tone="xp" />
          </div>
          <Row>
            <ProgressRing label="Course progress" value={4} size={72} />
            <ProgressRing label="Weekly goal" value={2} max={3} size={72} tone="xp">2/3</ProgressRing>
            <ProgressRing label="Mastery" value={100} size={72} tone="success" />
            <ProgressRing label="Empty" value={0} size={72} tone="accent" />
          </Row>
        </Section>

        <Section title="Tabs and SegmentedControl">
          <Tabs
            label="Topic sections"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'overview', label: 'Overview', panel: <p className="u-body" style={{ margin: 0 }}>Arrow keys, Home and End move between tabs.</p> },
              { id: 'code', label: 'Code', panel: <p className="u-body u-code" style={{ margin: 0 }}>digitalWrite(13, HIGH);</p> },
              { id: 'notes', label: 'Notes', panel: <p className="u-body" style={{ margin: 0 }}>Only the active tab is in the tab order.</p> },
              { id: 'off', label: 'Disabled', disabled: true, panel: null },
            ]}
          />
          <Row label="Wiring difficulty">
            <SegmentedControl
              label="Wiring difficulty"
              value={seg}
              onChange={setSeg}
              options={[
                { value: 'guided', label: 'Guided' },
                { value: 'practice', label: 'Practice' },
                { value: 'challenge', label: 'Assessment' },
              ]}
            />
          </Row>
        </Section>

        <Section title="Topic card">
          <p className="u-small" style={{ margin: 0, color: 'var(--u-text-muted)' }}>
            Sample states for review. Real lessons and progress are used on the Dashboard and Learning Path.
          </p>
          <div data-testid="lessoncard-gallery" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--u-space-4)', alignItems: 'stretch' }}>
            <LessonCard lesson={SAMPLE_LESSONS.done} state="completed" />
            <LessonCard lesson={SAMPLE_LESSONS.active} state="active" resumeStep={2} />
            <LessonCard lesson={SAMPLE_LESSONS.available} state="available" />
            <LessonCard
              lesson={SAMPLE_LESSONS.locked}
              state="locked"
              unlockInfo={{ level: 2, prevLevel: 1, lessonsNeeded: 5, challengeDone: false, challengeLessonId: 'l10', satisfied: false }}
            />
            <LessonCard lesson={SAMPLE_LESSONS.challenge} state="available" />
            <LessonCardSkeleton />
          </div>
        </Section>
        <Section title="Dialog and Toast">
          <Row>
            <Button variant="secondary" onClick={() => setDialog(true)}>Open dialog</Button>
          </Row>
          <ToastDemo />
          <Dialog
            open={dialog}
            onClose={() => setDialog(false)}
            title="Reset circuit?"
            description="This removes the wires you added in this step. Your code stays as it is."
            footer={
              <>
                <Button variant="ghost" onClick={() => setDialog(false)}>Cancel</Button>
                <Button variant="danger" onClick={() => setDialog(false)}>Reset circuit</Button>
              </>
            }
          >
            Focus stays inside this dialog until it closes. Press Escape to dismiss it.
          </Dialog>
        </Section>

        <Section title="Skeleton">
          <Card>
            <div style={{ display: 'flex', gap: 'var(--u-space-4)', alignItems: 'center' }}>
              <Skeleton variant="circle" width={48} height={48} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--u-space-2)' }}>
                <Skeleton variant="text" width="40%" height={16} />
                <Skeleton variant="text" />
                <Skeleton variant="text" width="80%" />
              </div>
            </div>
          </Card>
        </Section>

        <Section title="EmptyState and ErrorCard">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 'var(--u-space-4)', alignItems: 'start' }}>
            <EmptyState
              illustration={<Inbox size={40} strokeWidth={1.5} />}
              title="No projects yet"
              body="Build something of your own and it will show up here."
              action={<Button variant="primary" leadingIcon={<Plus size={16} />}>New project</Button>}
            />
            <ErrorCard
              title="The tutor could not load"
              message="This part of the page had a problem. The rest of Ustaad is still working."
              onRetry={() => undefined}
            />
          </div>
        </Section>
      </div>
    </main>
  );
};

export const ComponentGallery: React.FC = () => (
  <ToastProvider>
    <Gallery />
  </ToastProvider>
);
