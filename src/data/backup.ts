import { localDateStamp } from '../lib/format';
import { db as defaultDb, SCHEMA_VERSION, type LiftLogDB } from './db';
import { newerPerformance, sessionExerciseIds } from './lastPerformance';
import { migrateBackup } from './migrations';
import {
  DEFAULT_SETTINGS,
  type ActiveSessionRecord,
  type Exercise,
  type ExerciseLastPerformance,
  type Settings,
  type WorkoutSession,
  type WorkoutTemplate,
} from './types';

export const BACKUP_APP_ID = 'lift-log';

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  lastPerformance: ExerciseLastPerformance[];
  settings: Settings | null;
  activeSession: ActiveSessionRecord | null;
}

export async function createBackup(d: LiftLogDB = defaultDb, now = new Date().toISOString()): Promise<BackupFile> {
  return d.transaction('r', [d.exercises, d.templates, d.sessions, d.lastPerformance, d.settings, d.activeSession], async () => {
    const [exercises, templates, sessions, lastPerformance, settings, activeSession] = await Promise.all([
      d.exercises.toArray(),
      d.templates.toArray(),
      d.sessions.toArray(),
      d.lastPerformance.toArray(),
      d.settings.get('settings'),
      d.activeSession.get('active'),
    ]);
    return {
      app: BACKUP_APP_ID,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: now,
      exercises,
      templates,
      sessions,
      lastPerformance,
      settings: settings ?? null,
      activeSession: activeSession ?? null,
    };
  });
}

export function backupFilename(d = new Date()): string {
  return `liftlog-backup-${localDateStamp(d)}.json`;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function arrayOf<T>(data: Record<string, unknown>, key: string, check: (x: Record<string, unknown>) => boolean): T[] {
  const v = data[key] ?? [];
  if (!Array.isArray(v)) throw new Error(`"${key}" should be a list`);
  v.forEach((item, i) => {
    if (!isObj(item) || !check(item)) throw new Error(`Invalid entry in "${key}" at position ${i + 1}`);
  });
  return v as T[];
}

const str = (x: unknown) => typeof x === 'string' && x.length > 0;

/** Parse + validate + migrate a backup file. Throws a readable Error on bad input. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON');
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP_ID) throw new Error('This is not a Lift Log backup file');
  const data = migrateBackup(raw);

  const exercises = arrayOf<Exercise>(data, 'exercises', (e) => str(e.id) && str(e.name) && str(e.muscleGroup) && str(e.trackingType));
  const templates = arrayOf<WorkoutTemplate>(data, 'templates', (t) => str(t.id) && typeof t.name === 'string' && Array.isArray(t.blocks));
  const sessions = arrayOf<WorkoutSession>(data, 'sessions', (s) => str(s.id) && str(s.startedAt) && Array.isArray(s.blocks)).map(
    (s) => (Array.isArray(s.exerciseIds) ? s : { ...s, exerciseIds: sessionExerciseIds(s) }),
  );
  const lastPerformance = arrayOf<ExerciseLastPerformance>(
    data,
    'lastPerformance',
    (p) => str(p.exerciseId) && str(p.date) && Array.isArray(p.sets),
  );
  const settings = isObj(data.settings) ? ({ ...DEFAULT_SETTINGS, ...data.settings, id: 'settings' } as Settings) : null;
  const activeSession =
    isObj(data.activeSession) && isObj(data.activeSession.session) ? (data.activeSession as unknown as ActiveSessionRecord) : null;

  return {
    app: BACKUP_APP_ID,
    schemaVersion: data.schemaVersion as number,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    exercises,
    templates,
    sessions,
    lastPerformance,
    settings,
    activeSession,
  };
}

export function summarizeBackup(b: BackupFile) {
  return {
    sessions: b.sessions.length,
    templates: b.templates.length,
    exercises: b.exercises.length,
    exportedAt: b.exportedAt,
  };
}

export type RestoreMode = 'replace' | 'merge';

export async function restoreBackup(b: BackupFile, mode: RestoreMode, d: LiftLogDB = defaultDb): Promise<void> {
  await d.transaction('rw', [d.exercises, d.templates, d.sessions, d.lastPerformance, d.settings, d.activeSession], async () => {
    if (mode === 'replace') {
      await Promise.all([
        d.exercises.clear(),
        d.templates.clear(),
        d.sessions.clear(),
        d.lastPerformance.clear(),
        d.settings.clear(),
        d.activeSession.clear(),
      ]);
      await d.exercises.bulkPut(b.exercises);
      await d.templates.bulkPut(b.templates);
      await d.sessions.bulkPut(b.sessions);
      await d.lastPerformance.bulkPut(b.lastPerformance);
      if (b.settings) await d.settings.put(b.settings);
      if (b.activeSession) await d.activeSession.put(b.activeSession);
      return;
    }

    // Merge by ID. Device settings and any in-progress workout are kept.
    await d.exercises.bulkPut(b.exercises);
    await d.sessions.bulkPut(b.sessions);
    const existingTemplates = new Map((await d.templates.bulkGet(b.templates.map((t) => t.id))).map((t, i) => [b.templates[i].id, t]));
    await d.templates.bulkPut(
      b.templates.filter((t) => {
        const cur = existingTemplates.get(t.id);
        return !cur || t.updatedAt >= cur.updatedAt;
      }),
    );
    const existingPerf = await d.lastPerformance.bulkGet(b.lastPerformance.map((p) => p.exerciseId));
    await d.lastPerformance.bulkPut(b.lastPerformance.map((p, i) => newerPerformance(existingPerf[i], p)));
  });
}
