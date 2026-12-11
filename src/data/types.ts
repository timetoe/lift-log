export type Units = 'kg' | 'lb';

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'glutes',
  'core',
  'full body',
  'cardio',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const TRACKING_TYPES = ['weight_reps', 'reps_only', 'time'] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  trackingType: TrackingType;
  isCustom: boolean; // false = built-in (hardcoded)
  archived: boolean; // hide without deleting (keeps history intact)
}

export interface PlannedSet {
  targetReps?: number;
  targetWeight?: number;
  targetSeconds?: number;
}

export interface PlannedExercise {
  id: string;
  exerciseId: string;
  sets: PlannedSet[];
  restSeconds: number;
  planNote?: string; // Note type 1: shown every time
}

export type BlockKind = 'single' | 'superset';

export interface Block {
  id: string;
  kind: BlockKind;
  exercises: PlannedExercise[]; // length 1 for single, 2+ for superset
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  blocks: Block[];
  createdAt: string;
  updatedAt: string;
  lastPerformedAt?: string;
}

export interface LoggedSet {
  reps?: number;
  weight?: number;
  seconds?: number;
  completed: boolean;
  completedAt?: string;
  /** Seconds since the previous set completed in this session (any exercise). Unset for the first set. */
  restBeforeSeconds?: number;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  plannedExerciseId?: string; // links back to the template exercise it came from
  restSeconds?: number;
  planNote?: string; // copied from template at session start
  sets: LoggedSet[];
  comment?: string; // Note type 2: one-off
  skipped?: boolean;
}

export interface SessionBlock {
  id: string;
  kind: BlockKind;
  exercises: SessionExercise[];
}

export interface WorkoutSession {
  id: string;
  templateId?: string;
  name: string;
  startedAt: string;
  finishedAt?: string;
  blocks: SessionBlock[];
  sessionComment?: string;
  /** Derived: unique exercise ids in this session (multi-entry index). */
  exerciseIds: string[];
}

// Fast lookup: updated whenever a session finishes
export interface ExerciseLastPerformance {
  exerciseId: string; // primary key
  sessionId: string;
  date: string;
  sets: LoggedSet[];
}

export interface Settings {
  id: 'settings';
  units: Units;
  defaultRestSeconds: number;
  weightIncrement: number;
  soundEnabled: boolean;
  lastExportAt?: string;
  backupReminderDismissedAt?: string;
}

export interface RestTimerState {
  endsAt: string;
  durationSeconds: number;
}

export interface ActiveSessionRecord {
  id: 'active';
  session: WorkoutSession;
  rest: RestTimerState | null;
  /** Set when a rest starts; the set following this exercise is flagged until another set is ticked. */
  nextUpAfter?: string;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  units: 'kg',
  defaultRestSeconds: 90,
  weightIncrement: 2.5,
  soundEnabled: true,
};
