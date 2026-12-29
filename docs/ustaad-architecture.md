# How Ustaad works

[Run locally](ustaad/setup.md) · [Explore the course](ustaad/course.md) · [Contributor guide](../CONTRIBUTING.md)

The browser owns the learning sequence. It can check a connection, award XP and reopen a saved circuit without waiting for a language model. Online services add explanations, voice, account sync and compilation.

```mermaid
flowchart TD
  UI["Dashboard · Learning Path · Workspace"]
  UI --> Engine["Topic steps and assessment rules"]
  UI --> Sim["Velxio editor and simulator"]
  Sim --> Nets["Electrical connections"]
  Nets --> Engine
  Engine --> DB[("IndexedDB on this device")]
  UI --> API["FastAPI"]
  API --> AI["Sarvam AI"]
  API --> Compiler["AVR and ESP32 compilers"]
  DB <-->|"Signed-in sync"| Account["Account API"]
  Account --> Store[("SQLite")]
  Clerk["Clerk"] -->|"Verified identity"| Account
```

## Follow a learner action

### 1. Open a topic

[Routes](../frontend/src/App.tsx) put the dashboard and learning path inside the application shell. A topic opens its own workspace at `/learn/l1` through `/learn/l50`. The [catalogue](../frontend/src/ustaad/lessons/index.ts) combines five source files. [Module metadata](../frontend/src/ustaad/lessons/modules.ts) derives each topic list, duration and assessment. The stored names `level` and `lesson` correspond to the visible words **module** and **topic**.

The [step machine](../frontend/src/ustaad/core/lessonMachine.ts) decides what action is still required. [Progression](../frontend/src/ustaad/core/progression.ts) checks the sequence of completed topics. Opening a route cannot award XP.

### 2. Connect a wire

[Topic specifications](../frontend/src/ustaad/lessons/circuits.ts) describe the expected connections. The [validator](../frontend/src/ustaad/core/circuitValidator.ts) compares electrical nets with these specifications. Drawing the same connection from the opposite end does not change the result. [Hints](../frontend/src/ustaad/core/hintMachine.ts) guide a learner through the next correction.

### 3. Ask for help

The [tutor context](../frontend/src/ustaad/core/tutorContext.ts) supplies information about the current task. The [local proxy](../backend/app/api/routes/ustaad.py) and [deployment routes](../deploy/instabox/app/api/routes/ustaad.py) handle Sarvam requests. When changing an endpoint, check both entry points.

| Under `/api/ustaad` | Model configured by the deployment | Role |
| --- | --- | --- |
| `/chat` | `sarvam-105b-conversations` | Explanations and debugging |
| `/stt` | `saaras:v4` | Speech to text |
| `/tts` | `bulbul:v4-flash` | Spoken replies and narration |
| `/translate` | `mayura:v1` | Translation fallback |
| `/topic-search` | `embeddinggemma-2` | Topic ranking |
| `/score-quiz` | `sarvam-prism` | Open-answer scoring |

The [language resources](../frontend/src/ustaad/i18n) cover the interface. [Topic translations](../frontend/src/ustaad/lessons/i18n) supply content in Hindi and Tamil. [Translation protection](../frontend/src/ustaad/core/translationProtect.ts) preserves technical tokens. The [quiz grader](../frontend/src/ustaad/core/quizGrader.ts) handles exact answers locally.

### 4. Save and resume

[Autosave](../frontend/src/ustaad/services/autosave.ts) queues writes for both topic workspaces and personal projects. The [storage layer](../frontend/src/ustaad/services/storage/db.ts) uses IndexedDB with stores for progress, lesson workspaces, projects, cached translations and backups. Preferences and recovery copies use browser storage. If IndexedDB fails, the in-memory fallback cannot guarantee persistence after reload.

[Progress events](../frontend/src/ustaad/services/progressStore.ts) identify work by kind and key. A step earns 5 XP, or 2 with a revealed solution. A correct quiz earns 10 and topic completion earns 20. Replaying the same event does not award it again. [Gamification](../frontend/src/ustaad/core/gamification.ts) derives streaks from actual study days.

### 5. Sign in later

[AuthRoot](../frontend/src/ustaad/components/AuthRoot.tsx) flushes pending work before sign-in. Each account has its own local database. [Account sync](../frontend/src/ustaad/services/accountSync.ts) compares the local snapshot, the last synced copy and the server revision. A successful transfer records which guest items have already been imported. The original guest copy remains on the device.

The [merge rules](../frontend/src/ustaad/services/accountMerge.ts) preserve separate edits and retain both study dates for matching steps. A revision conflict triggers a fresh read. The [deployment account service](../deploy/instabox/app/accounts.py) verifies the Clerk token and stores snapshots in SQLite.

## Deployment boundary

The [Pages builder](../frontend/scripts/build-pages.mjs) emits static route entry points, the custom domain and the bundled starter sketches. The [deployment service](../deploy/instabox) runs separately. It handles the account database, service budgets and compiler jobs. The browser handles the USB connection to the learner’s board.

See [deployment notes](../deploy/instabox/README.md) for operational limits, backup considerations and checks that require real hardware.
