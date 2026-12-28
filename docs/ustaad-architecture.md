# Ustaad architecture notes

For contributors. The requirements, design and task list are in `.kiro/specs/ustaad-learning-platform/` at the
workspace root. This page is the short version of how the code is organised and which rules keep it safe to change.

## Layers

```
frontend/src/ustaad/
  core/        pure logic: lesson state machine, circuit validator, progression, quiz grader, hints, layout
  lessons/     the 50 topics (data), circuits, quizzes, bundled Hindi and Tamil text, module mapping
  services/    anything with side effects: storage, autosave, sessions, narration, translation, API, notifications
  hooks/       React bindings for services
  components/  UI by feature (AppShell, Dashboard, Roadmap, Workspace, Tutor, WiringGuide, Quiz, Celebration, Projects)
  pages/       one file per route (Settings is split into pages/settings/)
  design/      tokens, base CSS, shared components (Button, Dialog, Card...), illustrations, brand
  i18n/        en.json, hi.json, ta.json and the i18next instance
```

Rules: `core/` imports nothing from React, the DOM or storage. `lessons/` data is never edited by code; extra
fields (circuits, quizzes, hints) live in separate files keyed by topic id. Components do not call `fetch`; they
go through `services/`.

## Preserved structure

Topic ids are `l1` to `l50`; module (level) numbers 1 to 5; step order and the saved-data keys are unchanged.
`src/__tests__/ustaad/lessons-regression.test.ts` compares every topic with a snapshot of the original data, so a
change to topic text, code, parts or wires fails the test. Learner-facing text says Module, Topic and Module
Assessment; the internal names stay `level` and `lesson`. `terminology-source-scan.test.ts` and
`i18n-terminology.test.ts` enforce this.

## Routes

`/` dashboard, `/onboarding`, `/learn`, `/learn/:topicId?step=n`, `/projects`, `/projects/:projectId`,
`/playground`, `/achievements`, `/certificate`, `/settings`, `/about`, and Velxio's own `/editor`, `/examples`.
Pages in `ustaad/routes.ts` (`SHELL_PATHS`) render inside `AppShell`; workspaces bring their own header. Heavy
pages are lazy so `/` does not load Monaco, avr8js, rp2040js or ngspice (`scripts/check-ustaad-chunks.mjs`).

## Storage (all on the device)

- IndexedDB `ustaad`: `progress`, `lessonWorkspaces`, `projects`, `translations`, `backups`. Repositories in
  `services/storage/`, with an in-memory fallback when IndexedDB is unavailable.
- `localStorage`: `ustaad-prefs-v1` (preferences), `ustaad-recovery-v1:<kind>:<id>` (crash-safe copies).
- Progress is an append-only event list. XP, unlocks, streak, achievements and mastery are pure functions of it
  (`core/progression.ts`, `core/gamification.ts`), so recording an event twice changes nothing.
- Migration from the old `ustaad-progress-v1` key backs the old data up first and never deletes it.

## Autosave and recovery

`services/autosave.ts` is the one engine, used for topic workspaces (`topicWorkspace.ts`) and personal projects
(`projectWorkspace.ts`). A save is debounced (1.5 s), serialised, verified by reading the revision back, and only
then shown as Saved. Failures keep the work dirty and retry with backoff; a full disk gives one persistent
notice with an Export action (`saveNotices.ts`). While there are unsaved changes a synchronous copy is kept in
`localStorage` (`recovery.ts`); on the next open the learner is offered Restore or Discard, never silently
overwritten. A project that is opened without being changed is not rewritten (`isUnchanged`).

## Wiring validation

`netAdapter.ts` turns wires into nets; `core/circuitValidator.ts` compares them with the step's `CircuitSpec`
(from `lessons/circuits.ts`) and returns per-connection status and typed mistakes. It is order- and
direction-independent (property tests). Hints and the solution for each wire step are generated from the same
definition, in English by `circuits.ts` and in Hindi and Tamil by `lessons/circuitText.ts` from the bundles in
`lessons/i18n/circuits.{hi,ta}.json`. A test proves the English builder reproduces `circuits.ts` exactly.

## Translation

Bundled first, runtime second, English last: `lessons/bundledSteps.ts` (step text), `localizeQuiz.ts` (quizzes),
`circuitText.ts` (wiring hints and explanations), then the Mayura service for anything else, with a visible
fallback notice. Protected tokens (code, pins, units, ids) are kept literally; tests check them.

## Backend

`backend/app/api/routes/ustaad.py` proxies Sarvam: chat, tts, stt, translate, score-quiz, health. It validates
size and type, rate-limits per client, never returns upstream details, and works without a key (health reports
`ai_available: false`). Property tests (hypothesis) cover validation and the limiter.

## Where Velxio was changed

Everything else is Velxio as shipped. Compared with the first commit of this repository (`62e7f50`, which already
contained Velxio), these are the only files outside `src/ustaad` that differ (`git diff --name-status 62e7f50 HEAD
-- frontend/src backend/app`, plus the uncommitted work):

| File | Change |
|---|---|
| `src/App.tsx` | Ustaad routes under `AppShell`; the docked tutor is lazy |
| `src/main.tsx` | Loads the Ustaad design CSS and i18n first |
| `src/pages/EditorPage.tsx` | `workspaceMode` and `workspaceHeader` props (Beginner, Advanced, Velxio); names for the view-mode buttons |
| `src/components/editor/EditorToolbar.tsx` | Two lines for the workspace mode |
| `src/components/editor/NewProjectDialog.tsx` | The lesson picker replaces the starter dialog; exports `clearWorkspaceForStarter` |
| `src/components/editor/CodeEditor.tsx` | Ustaad theme, mono font and key-line highlights in the Ustaad workspace |
| `src/components/editor/CompilationConsole.tsx` | A one-line change |
| `src/components/simulator/SimulatorCanvas.tsx` | A selected wire owns Delete; a name for the board selector |
| `src/lib/canvasView.ts` | Reads and sets the canvas zoom and pan, so the workspace can frame the circuit |
| `backend/run_dev.py`, `backend/run_velxio.py` | Startup scripts |
## Adding things

- **A topic's wiring text in a new language:** add `lessons/i18n/circuits.<lng>.json` with the same keys
  (`circuitText.test.tsx` lists what is required) and register it in `circuitText.ts`.
- **A UI string:** add it to `en.json`, `hi.json` and `ta.json`; `node scripts/check-ustaad-i18n-keys.mjs` lists
  any key used in code that a language is missing.
- **A starter template:** add an entry to `projects/templates.ts` from an existing topic, and a name and
  description under `templates.<id>` in all three dictionaries.
- **A setting:** put it in `Prefs` (`services/storage/prefs.ts`) with a sanitising default, add a control under
  `pages/settings/` or `pages/Settings.tsx`, and a test in `settings.test.tsx`.

## Accessibility and design rules

Tokens only (`design/tokens.css`); no raw colours in components. Every control has a name that starts with its
visible text; focus rings are visible in both themes (`:focus-visible`, and a keyboard-input marker for parts on
the canvas); touch targets are at least 44 px; text and icons meet 4.5:1. `e2e-ustaad/a11y.spec.mjs` runs
axe-core on every page in both themes and walks the main journeys by keyboard.
