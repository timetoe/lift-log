import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveSessionRecord,
  Exercise,
  ExerciseLastPerformance,
  Settings,
  WorkoutSession,
  WorkoutTemplate,
} from './types';

/** Bump together with a new `db.version(n)` block and a backup migration in migrations.ts. */
export const SCHEMA_VERSION = 1;

export type LiftLogDB = Dexie & {
  exercises: EntityTable<Exercise, 'id'>; // custom exercises only
  templates: EntityTable<WorkoutTemplate, 'id'>;
  sessions: EntityTable<WorkoutSession, 'id'>;
  lastPerformance: EntityTable<ExerciseLastPerformance, 'exerciseId'>;
  settings: EntityTable<Settings, 'id'>;
  activeSession: EntityTable<ActiveSessionRecord, 'id'>;
};

export function createDB(name = 'liftlog'): LiftLogDB {
  const d = new Dexie(name) as LiftLogDB;
  d.version(1).stores({
    exercises: 'id, name',
    templates: 'id, updatedAt',
    sessions: 'id, startedAt, *exerciseIds',
    lastPerformance: 'exerciseId',
    settings: 'id',
    activeSession: 'id',
  });
  // Future: d.version(2).stores({...}).upgrade(tx => ...)
  return d;
}

export const db = createDB();

export const ALL_TABLES = [
  'exercises',
  'templates',
  'sessions',
  'lastPerformance',
  'settings',
  'activeSession',
] as const;
