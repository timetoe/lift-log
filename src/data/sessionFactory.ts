import { newId } from '../lib/id';
import { sessionExerciseIds } from './lastPerformance';
import type {
  ExerciseLastPerformance,
  LoggedSet,
  PlannedExercise,
  PlannedSet,
  SessionBlock,
  SessionExercise,
  WorkoutSession,
  WorkoutTemplate,
} from './types';

type LastMap = Record<string, ExerciseLastPerformance | undefined>;

/** Prefill a set: last time first (same set index, else the last set), falling back to template targets. */
export function prefillSet(index: number, target: PlannedSet | undefined, last: ExerciseLastPerformance | undefined): LoggedSet {
  const prev = last?.sets[index] ?? last?.sets[last.sets.length - 1];
  const s: LoggedSet = { completed: false };
  const weight = prev?.weight ?? target?.targetWeight;
  const reps = prev?.reps ?? target?.targetReps;
  const seconds = prev?.seconds ?? target?.targetSeconds;
  if (weight != null) s.weight = weight;
  if (reps != null) s.reps = reps;
  if (seconds != null) s.seconds = seconds;
  return s;
}

/** Planned targets for a newly added exercise in the editor, from last performance. */
export function plannedSetsFromLast(last: ExerciseLastPerformance | undefined, fallbackCount = 3): PlannedSet[] {
  if (!last || last.sets.length === 0) return Array.from({ length: fallbackCount }, () => ({}));
  return last.sets.map((s) => {
    const p: PlannedSet = {};
    if (s.reps != null) p.targetReps = s.reps;
    if (s.weight != null) p.targetWeight = s.weight;
    if (s.seconds != null) p.targetSeconds = s.seconds;
    return p;
  });
}

function sessionExerciseFromPlan(pe: PlannedExercise, last: LastMap): SessionExercise {
  const l = last[pe.exerciseId];
  const count = Math.max(1, pe.sets.length);
  const ex: SessionExercise = {
    id: newId(),
    exerciseId: pe.exerciseId,
    plannedExerciseId: pe.id,
    restSeconds: pe.restSeconds,
    sets: Array.from({ length: count }, (_, i) => prefillSet(i, pe.sets[i], l)),
  };
  if (pe.planNote) ex.planNote = pe.planNote;
  return ex;
}

export function sessionFromTemplate(t: WorkoutTemplate, last: LastMap, now: string): WorkoutSession {
  const blocks: SessionBlock[] = t.blocks.map((b) => ({
    id: newId(),
    kind: b.kind,
    exercises: b.exercises.map((pe) => sessionExerciseFromPlan(pe, last)),
  }));
  return { id: newId(), templateId: t.id, name: t.name, startedAt: now, blocks, exerciseIds: sessionExerciseIds({ blocks }) };
}

export function emptySession(now: string, name = 'Quick workout'): WorkoutSession {
  return { id: newId(), name, startedAt: now, blocks: [], exerciseIds: [] };
}

/** A new exercise added mid-workout (or a swap target). */
export function newSessionExercise(exerciseId: string, last: LastMap, restSeconds: number, setCount = 3): SessionExercise {
  const l = last[exerciseId];
  const count = l?.sets.length || setCount;
  return {
    id: newId(),
    exerciseId,
    restSeconds,
    sets: Array.from({ length: count }, (_, i) => prefillSet(i, undefined, l)),
  };
}

/**
 * Apply `patch` to set `index`, and carry each changed field forward into later sets that were
 * blank or "following" (had the same value as the edited set did before the change).
 * Type 60 in set 1 → sets 2–3 become 60; a later set with a different value is left alone.
 */
export function patchSetFillForward<S extends object>(sets: S[], index: number, patch: Partial<S>, skip?: (s: S) => boolean): S[] {
  const old = sets[index];
  if (!old) return sets;
  const keys = Object.keys(patch) as (keyof S)[];
  return sets.map((s, i) => {
    if (i === index) return { ...s, ...patch };
    if (i < index || skip?.(s)) return s;
    let next = s;
    for (const k of keys) {
      if (s[k] === patch[k]) continue;
      const following = s[k] == null || s[k] === old[k];
      if (following && !(patch[k] == null && s[k] == null)) next = { ...next, [k]: patch[k] };
    }
    return next;
  });
}

/** Copy the previous set's values for a new set. */
export function nextSetFrom(sets: LoggedSet[]): LoggedSet {
  const prev = sets[sets.length - 1];
  const s: LoggedSet = { completed: false };
  if (prev?.weight != null) s.weight = prev.weight;
  if (prev?.reps != null) s.reps = prev.reps;
  if (prev?.seconds != null) s.seconds = prev.seconds;
  return s;
}

/**
 * Prepare an active session for saving: keep only completed sets, drop exercises with nothing
 * done (unless they carry a comment), drop empty blocks.
 */
export function finalizeSession(session: WorkoutSession, finishedAt: string): WorkoutSession {
  const blocks: SessionBlock[] = [];
  for (const b of session.blocks) {
    const exercises = b.exercises
      .map((ex) => ({ ...ex, sets: ex.sets.filter((s) => s.completed) }))
      .filter((ex) => ex.sets.length > 0 || (ex.comment && ex.comment.trim()));
    if (exercises.length) blocks.push({ ...b, exercises, kind: exercises.length > 1 ? 'superset' : 'single' });
  }
  return { ...session, blocks, finishedAt, exerciseIds: sessionExerciseIds({ blocks }) };
}

export function countCompletedSets(session: WorkoutSession): number {
  let n = 0;
  for (const b of session.blocks) for (const ex of b.exercises) for (const s of ex.sets) if (s.completed) n++;
  return n;
}

export function countExercisesDone(session: WorkoutSession): number {
  let n = 0;
  for (const b of session.blocks) for (const ex of b.exercises) if (ex.sets.some((s) => s.completed)) n++;
  return n;
}

export function hasIncompleteSets(session: WorkoutSession): boolean {
  return session.blocks.some((b) => b.exercises.some((ex) => !ex.skipped && ex.sets.some((s) => !s.completed)));
}
