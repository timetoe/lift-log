import { create } from 'zustand';
import { BUILTIN_EXERCISES } from '../data/builtinExercises';
import { db } from '../data/db';
import { loadSessionsPage, loadSettings, saveFinishedSession } from '../data/repo';
import type {
  ActiveSessionRecord,
  Exercise,
  ExerciseLastPerformance,
  RestTimerState,
  Settings,
  WorkoutSession,
  WorkoutTemplate,
} from '../data/types';
import { DEFAULT_SETTINGS } from '../data/types';
import { nowIso } from '../lib/id';

function logError(e: unknown) {
  console.error(e);
}

/* ---------------- Settings ---------------- */

interface SettingsState {
  settings: Settings;
  load(): Promise<void>;
  update(patch: Partial<Settings>): Promise<void>;
}

export const useSettings = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  async load() {
    set({ settings: await loadSettings() });
  },
  async update(patch) {
    const settings = { ...get().settings, ...patch, id: 'settings' as const };
    set({ settings });
    await db.settings.put(settings);
  },
}));

/* ---------------- Library: exercises, templates, lastPerformance ---------------- */

const UNKNOWN: Omit<Exercise, 'id'> = {
  name: 'Unknown exercise',
  muscleGroup: 'full body',
  equipment: 'other',
  trackingType: 'weight_reps',
  isCustom: true,
  archived: true,
};

function derive(custom: Exercise[]) {
  const exercises = [...BUILTIN_EXERCISES, ...custom].sort((a, b) => a.name.localeCompare(b.name));
  const exerciseById: Record<string, Exercise> = {};
  for (const e of exercises) exerciseById[e.id] = e;
  return { customExercises: custom, exercises, exerciseById };
}

interface LibraryState {
  customExercises: Exercise[];
  exercises: Exercise[]; // built-in + custom, sorted by name
  exerciseById: Record<string, Exercise>;
  templates: WorkoutTemplate[];
  lastPerformance: Record<string, ExerciseLastPerformance>;
  load(): Promise<void>;
  reloadLastPerformance(): Promise<void>;
  saveExercise(e: Exercise): Promise<void>;
  deleteExercise(id: string): Promise<void>;
  saveTemplate(t: WorkoutTemplate): Promise<void>;
  deleteTemplate(id: string): Promise<void>;
  applyFinish(template: WorkoutTemplate | undefined, perf: ExerciseLastPerformance[]): void;
}

export const useLibrary = create<LibraryState>((set, get) => ({
  ...derive([]),
  templates: [],
  lastPerformance: {},
  async load() {
    const [custom, templates, perf] = await Promise.all([
      db.exercises.toArray(),
      db.templates.toArray(),
      db.lastPerformance.toArray(),
    ]);
    set({ ...derive(custom), templates, lastPerformance: Object.fromEntries(perf.map((p) => [p.exerciseId, p])) });
  },
  async reloadLastPerformance() {
    const perf = await db.lastPerformance.toArray();
    set({ lastPerformance: Object.fromEntries(perf.map((p) => [p.exerciseId, p])) });
  },
  async saveExercise(e) {
    await db.exercises.put(e);
    const others = get().customExercises.filter((x) => x.id !== e.id);
    set(derive([...others, e]));
  },
  async deleteExercise(id) {
    await db.exercises.delete(id);
    set(derive(get().customExercises.filter((x) => x.id !== id)));
  },
  async saveTemplate(t) {
    await db.templates.put(t);
    set({ templates: [...get().templates.filter((x) => x.id !== t.id), t] });
  },
  async deleteTemplate(id) {
    await db.templates.delete(id);
    set({ templates: get().templates.filter((x) => x.id !== id) });
  },
  applyFinish(template, perf) {
    const lastPerformance = { ...get().lastPerformance };
    for (const p of perf) lastPerformance[p.exerciseId] = p;
    const templates = template ? [...get().templates.filter((x) => x.id !== template.id), template] : get().templates;
    set({ lastPerformance, templates });
  },
}));

export function exerciseOf(map: Record<string, Exercise>, id: string): Exercise {
  return map[id] ?? { ...UNKNOWN, id };
}

/* ---------------- Active session ---------------- */

interface ActiveState {
  record: ActiveSessionRecord | null;
  load(): Promise<void>;
  start(session: WorkoutSession): void;
  mutate(fn: (s: WorkoutSession) => WorkoutSession): void;
  setRest(rest: RestTimerState | null): void;
  setNextUpAfter(exerciseId: string | undefined): void;
  discard(): Promise<void>;
  finish(session: WorkoutSession, updateTemplate: boolean): Promise<void>;
}

function persist(record: ActiveSessionRecord | null) {
  // Writes to the same object store are applied in order, so the last write always wins.
  const op: Promise<unknown> = record ? db.activeSession.put(record) : db.activeSession.delete('active');
  op.catch(logError);
}

export const useActive = create<ActiveState>((set, get) => ({
  record: null,
  async load() {
    set({ record: (await db.activeSession.get('active')) ?? null });
  },
  start(session) {
    const record: ActiveSessionRecord = { id: 'active', session, rest: null, updatedAt: nowIso() };
    set({ record });
    persist(record);
  },
  mutate(fn) {
    const cur = get().record;
    if (!cur) return;
    const record = { ...cur, session: fn(cur.session), updatedAt: nowIso() };
    set({ record });
    persist(record);
  },
  setRest(rest) {
    const cur = get().record;
    if (!cur) return;
    const record = { ...cur, rest, updatedAt: nowIso() };
    set({ record });
    persist(record);
  },
  setNextUpAfter(nextUpAfter) {
    const cur = get().record;
    if (!cur) return;
    const record = { ...cur, nextUpAfter, updatedAt: nowIso() };
    set({ record });
    persist(record);
  },
  async discard() {
    set({ record: null });
    await db.activeSession.delete('active');
  },
  async finish(session, updateTemplate) {
    const { template, performances } = await saveFinishedSession(session, { updateTemplate });
    useLibrary.getState().applyFinish(template, performances);
    useHistory.getState().upsert(session);
    set({ record: null });
  },
}));

/* ---------------- History (paged) ---------------- */

interface HistoryState {
  sessions: WorkoutSession[];
  /** Start of the oldest session (index lookup) — used for the backup reminder. */
  oldestStartedAt?: string;
  hasMore: boolean;
  loading: boolean;
  loadInitial(limit?: number): Promise<void>;
  loadMore(limit?: number): Promise<void>;
  upsert(s: WorkoutSession): void;
  remove(id: string): void;
}

export const useHistory = create<HistoryState>((set, get) => ({
  sessions: [],
  hasMore: true,
  loading: false,
  async loadInitial(limit = 10) {
    const [sessions, oldest] = await Promise.all([loadSessionsPage(limit), db.sessions.orderBy('startedAt').first()]);
    set({ sessions, hasMore: sessions.length === limit, oldestStartedAt: oldest?.startedAt });
  },
  async loadMore(limit = 20) {
    const { sessions, hasMore, loading } = get();
    if (!hasMore || loading) return;
    set({ loading: true });
    try {
      const page = await loadSessionsPage(limit, sessions[sessions.length - 1]?.startedAt);
      set({ sessions: [...get().sessions, ...page], hasMore: page.length === limit });
    } finally {
      set({ loading: false });
    }
  },
  upsert(s) {
    const oldest = get().oldestStartedAt;
    if (!oldest || s.startedAt < oldest) set({ oldestStartedAt: s.startedAt });
    const list = [...get().sessions.filter((x) => x.id !== s.id), s].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
    set({ sessions: list });
  },
  remove(id) {
    set({ sessions: get().sessions.filter((x) => x.id !== id) });
  },
}));

/** Startup: settings, templates, custom exercises, lastPerformance, active session, 10 recent sessions. */
export async function loadAll(): Promise<void> {
  await Promise.all([
    useSettings.getState().load(),
    useLibrary.getState().load(),
    useActive.getState().load(),
    useHistory.getState().loadInitial(10),
  ]);
}
