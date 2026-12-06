# Lift Log — App Spec

Personal workout logger. Two users (me + wife), each on own iPhone, data local to each phone. Built as PWA, hosted on GitHub Pages.

## Goals / Anti-goals
**Goals:** fast to use mid-workout, one-handed, minimal taps. Easy to customise workouts and add exercises. Works offline.
**Anti-goals:** no gamification (streaks, badges, points), no social/sharing, no accounts, no server, no analytics/tracking.

---

## 1. Tech stack
- **Vite + React + TypeScript** (strict mode).
- **vite-plugin-pwa** for manifest + service worker (offline-first, precache all assets).
- **State:** Zustand (or React context + useReducer if simpler). No Redux.
- **Storage:** IndexedDB via **Dexie**. Records are plain JSON objects. (Not localStorage — 5MB cap and blocks main thread.)
- **Routing:** `HashRouter` (avoids GitHub Pages 404s on refresh).
- **Styling:** plain CSS modules or Tailwind. No heavy UI library.
- **Tests:** Vitest for data/logic layer.
- **Deploy:** GitHub Actions workflow → GitHub Pages. Set Vite `base` to `/<repo-name>/`.
- Keep dependencies minimal.

## 2. Data model
All IDs = `crypto.randomUUID()`. All timestamps = ISO strings. Include `schemaVersion` in DB for future migrations.

```ts
type Units = 'kg' | 'lb';

interface Exercise {
  id: string;
  name: string;
  muscleGroup: 'chest'|'back'|'shoulders'|'arms'|'legs'|'glutes'|'core'|'full body'|'cardio';
  equipment: 'barbell'|'dumbbell'|'machine'|'cable'|'bodyweight'|'kettlebell'|'band'|'other';
  trackingType: 'weight_reps' | 'reps_only' | 'time';   // e.g. pull-ups = reps_only, plank = time
  isCustom: boolean;      // false = built-in (hardcoded)
  archived: boolean;      // hide without deleting (keeps history intact)
}

interface PlannedSet { targetReps?: number; targetWeight?: number; targetSeconds?: number; }

interface PlannedExercise {
  id: string;
  exerciseId: string;
  sets: PlannedSet[];
  restSeconds: number;    // default from settings
  planNote?: string;      // Note type 1: shown every time, e.g. "last set to failure"
}

interface Block {          // a block = single exercise OR superset
  id: string;
  kind: 'single' | 'superset';
  exercises: PlannedExercise[];   // length 1 for single, 2+ for superset
}

interface WorkoutTemplate {
  id: string; name: string; blocks: Block[];
  createdAt: string; updatedAt: string; lastPerformedAt?: string;
}

interface LoggedSet {
  reps?: number; weight?: number; seconds?: number;
  completed: boolean; completedAt?: string;
}

interface SessionExercise {
  exerciseId: string;
  planNote?: string;      // copied from template at session start
  sets: LoggedSet[];
  comment?: string;       // Note type 2: one-off, e.g. "short set, back pain"
}

interface WorkoutSession {
  id: string; templateId?: string; name: string;
  startedAt: string; finishedAt?: string;
  blocks: { kind: 'single'|'superset'; exercises: SessionExercise[] }[];
  sessionComment?: string;
}

// Fast lookup: updated whenever a session finishes
interface ExerciseLastPerformance {
  exerciseId: string;     // primary key
  sessionId: string; date: string;
  sets: LoggedSet[];
}

interface Settings {
  units: Units; defaultRestSeconds: number; // default 90
  weightIncrement: number;                  // default 2.5
  soundEnabled: boolean; lastExportAt?: string;
}
```

**Dexie tables:** `exercises` (custom only), `templates`, `sessions` (index: `startedAt`, `*exerciseIds` multi-entry), `lastPerformance`, `settings`, `activeSession` (single row).

**Built-in exercises:** hardcoded TS array (~60 common exercises across muscle groups), stable IDs like `builtin-bench-press`. Merged with custom ones at runtime. Never written to DB.

## 3. Performance
- Startup loads only: settings, templates, custom exercises, `lastPerformance`, active session, and the **10 most recent sessions**.
- History screen paginates by date via `startedAt` index (load 20 at a time on scroll).
- Exercise history queries the `*exerciseIds` index — never scan all sessions.
- Old data (>3 months) is never loaded unless user scrolls/opens it.
- "Previous weight/reps" comes from `lastPerformance` table — O(1), no history scan.

## 4. Screens

### Home
- List of workout templates (sorted by last performed). Tap → start. Long-press/menu → edit, duplicate, delete.
- "Resume workout" banner if an active session exists.
- "New workout" button. "Quick start" (empty session, add exercises on the fly).
- Bottom tab bar: **Workouts · History · Exercises · Settings**.

### Workout editor
- Name field. List of blocks.
- "Add exercise" → exercise picker (search + filter by muscle group, recent at top, "Create new" at bottom).
- Per exercise: sets list (add/remove set, target reps/weight), rest time, plan note.
- Group into superset: select 2+ adjacent exercises → "Superset". Ungroup option.
- Reorder via drag handle (or up/down buttons if simpler).
- When adding an exercise, prefill targets from `lastPerformance`.

### Active workout (most important screen — optimise heavily)
- Each exercise card shows: name, plan note (highlighted), previous performance ("Last: 3×8 @ 60kg"), set rows.
- Set row: set #, weight input, reps input, ✓ button. Prefilled from last time (or template targets). Tap ✓ = done.
- **Supersets visually grouped:** shared coloured left border/bracket + labels A1, A2, B1… Rest timer starts only after last exercise in the round.
- Per-exercise "Add comment" (note type 2).
- On the fly: add set, remove set, add exercise, skip exercise, swap exercise.
- Elapsed workout time in header.
- "Finish" → summary (duration, exercises done) → save. Ask "Update template with today's weights/reps?" (yes/no).
- "Discard workout" with confirm.
- Persist to `activeSession` on **every change** so app kill/reload loses nothing.

### Rest timer
- Starts automatically on set ✓. Shown as sticky bar at bottom: countdown, −15s / +15s, skip.
- Compute from end timestamp (`endsAt`), not by counting ticks — stays correct after backgrounding.
- Beep at 0 via Web Audio API. **iOS:** unlock AudioContext on first user tap (play silent buffer). Sound only plays if app is in foreground — accept this limitation, no push notifications.
- Use Screen Wake Lock API during active workout (feature-detect, fail silently).
- No vibration (unsupported on iOS Safari).

### History
- Reverse-chronological session list: date, name, duration, exercise count.
- Tap → session detail (all sets, notes, comments). Allow edit/delete of past sessions (recompute `lastPerformance` if needed).

### Exercises
- Searchable library, filter by muscle group. Built-in + custom (custom marked).
- Create/edit custom exercise (name, muscle group, equipment, tracking type). Prevent duplicate names (case-insensitive).
- Archive custom exercises (no hard delete if used in history).
- Tap exercise → **exercise history**: list of past sessions with sets, best set, simple line chart of top weight over time (one lightweight chart, optional — skip if adds big dependency).

### Settings
- Units (kg/lb, default kg), default rest time, weight increment, sound on/off + "Test sound".
- **Export:** full JSON backup (`liftlog-backup-YYYY-MM-DD.json`) containing all tables + `schemaVersion`. Use `navigator.share({ files })` on iOS (lets user save to Files/iCloud); fall back to download link.
- **Import:** pick JSON file → validate → choose "Replace all" or "Merge" (by ID) → confirm.
- Show "Last backup: X days ago". Gentle reminder on Home if >30 days (dismissable, not nagging).
- "Delete all data" with double confirm.
- App version number.

## 5. UI / UX
- **True black background (#000)**, dark greys for cards (#111–#1c1c1e), white/light grey text, one accent colour (e.g. iOS blue or green) for primary actions and ✓.
- Follow iOS feel: system font (`-apple-system`), large tap targets (min 44px), bottom tab bar, safe-area insets (`env(safe-area-inset-*)`).
- Inputs: `inputmode="decimal"` (weight) / `"numeric"` (reps), font-size ≥16px (stops iOS zoom). Tapping input selects contents.
- Weight steppers (± increment) beside weight input.
- No modals stacked deep; max 2 taps to log a set.
- Respect `prefers-reduced-motion`. Minimal animation.
- Disable pull-to-refresh / overscroll bounce where it interferes.

## 6. PWA / iOS specifics
- Manifest: `display: standalone`, `background_color` + `theme_color` = `#000000`, name + short name, icons (192, 512, maskable).
- `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-status-bar-style` = `black-translucent`, `apple-touch-icon` 180×180.
- Call `navigator.storage.persist()` on first launch (reduces risk of iOS clearing data).
- Service worker: precache everything, auto-update with a small "Update available — reload" toast.
- Must work fully offline after first load.

## 7. Privacy
- No network requests except loading the app itself. No analytics, fonts from CDN, or external APIs.
- Anyone with URL sees an empty app; all data stays on device.

## 8. Project structure (suggested)
```
src/
  data/        db.ts (Dexie), builtinExercises.ts, types.ts, migrations.ts, backup.ts
  state/       stores (templates, activeSession, settings)
  features/    workouts/, active/, history/, exercises/, settings/
  components/  shared UI (Button, NumberInput, SetRow, SupersetGroup, RestTimerBar)
  lib/         timer.ts, audio.ts, wakeLock.ts, format.ts
```

## 9. Build order
1. Scaffold Vite + React + TS + PWA plugin + GitHub Actions deploy. Confirm it installs to iPhone home screen.
2. Data layer + types + built-in exercises + unit tests.
3. Exercise library + create custom exercise.
4. Workout editor (incl. supersets).
5. Active workout + rest timer + sound + resume after reload.
6. History + exercise history.
7. Settings + export/import.
8. Polish: icons, empty states, update toast.

## 10. Acceptance criteria
- Log a 5-exercise workout incl. one superset with no lag; ≤2 taps per set.
- Kill app mid-workout → reopen → workout resumes exactly.
- Rest timer correct after locking phone for 60s and returning.
- Previous weight/reps prefilled for every exercise performed before.
- Export → delete all → import restores everything identically.
- With 500 seeded sessions (test script), app startup < 1s and history scrolls smoothly.
- Works offline in airplane mode.
- Vitest passes for: lastPerformance updates, backup round-trip, superset grouping, migrations.

## 11. Out of scope (v1)
Profiles/multi-user on one phone, cloud sync, push notifications, plate calculator, 1RM calculators, workout programs/periodisation, Apple Health integration.
