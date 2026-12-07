import type { ExerciseLastPerformance, LoggedSet, PlannedSet, WorkoutSession, WorkoutTemplate } from './types';

export function sessionExerciseIds(session: Pick<WorkoutSession, 'blocks'>): string[] {
  const ids = new Set<string>();
  for (const b of session.blocks) for (const ex of b.exercises) ids.add(ex.exerciseId);
  return [...ids];
}

function cleanSet(s: LoggedSet): LoggedSet {
  const out: LoggedSet = { completed: s.completed };
  if (s.reps != null) out.reps = s.reps;
  if (s.weight != null) out.weight = s.weight;
  if (s.seconds != null) out.seconds = s.seconds;
  if (s.completedAt) out.completedAt = s.completedAt;
  return out;
}

/** One entry per exercise with at least one completed set (sets concatenated if repeated). */
export function performanceFromSession(session: WorkoutSession): ExerciseLastPerformance[] {
  const map = new Map<string, LoggedSet[]>();
  for (const b of session.blocks) {
    for (const ex of b.exercises) {
      const done = ex.sets.filter((s) => s.completed).map(cleanSet);
      if (done.length === 0) continue;
      map.set(ex.exerciseId, [...(map.get(ex.exerciseId) ?? []), ...done]);
    }
  }
  return [...map].map(([exerciseId, sets]) => ({
    exerciseId,
    sessionId: session.id,
    date: session.startedAt,
    sets,
  }));
}

/** Keep whichever is more recent. Same session → the incoming one wins (it's an edit). */
export function newerPerformance(
  existing: ExerciseLastPerformance | undefined,
  incoming: ExerciseLastPerformance,
): ExerciseLastPerformance {
  if (!existing) return incoming;
  if (existing.sessionId === incoming.sessionId) return incoming;
  return incoming.date >= existing.date ? incoming : existing;
}

/** Most recent performance of one exercise across a set of sessions (those that contain it). */
export function latestPerformanceFor(
  exerciseId: string,
  sessions: WorkoutSession[],
): ExerciseLastPerformance | undefined {
  let best: ExerciseLastPerformance | undefined;
  for (const s of sessions) {
    const p = performanceFromSession(s).find((x) => x.exerciseId === exerciseId);
    if (p && (!best || p.date > best.date)) best = p;
  }
  return best;
}

/** "Update template with today's weights/reps" */
export function applySessionToTemplate(template: WorkoutTemplate, session: WorkoutSession, now: string): WorkoutTemplate {
  const byPlanned = new Map<string, LoggedSet[]>();
  const notes = new Map<string, string | undefined>();
  for (const b of session.blocks) {
    for (const ex of b.exercises) {
      if (!ex.plannedExerciseId) continue;
      notes.set(`${ex.plannedExerciseId}:${ex.exerciseId}`, ex.planNote);
      const done = ex.sets.filter((s) => s.completed);
      if (done.length) byPlanned.set(`${ex.plannedExerciseId}:${ex.exerciseId}`, done);
    }
  }
  return {
    ...template,
    updatedAt: now,
    blocks: template.blocks.map((b) => ({
      ...b,
      exercises: b.exercises.map((pe) => {
        const key = `${pe.id}:${pe.exerciseId}`;
        if (notes.has(key)) pe = { ...pe, planNote: notes.get(key) };
        const done = byPlanned.get(key);
        if (!done) return pe;
        // Index-wise: planned sets not done today keep their targets; extra sets done today are appended.
        const count = Math.max(pe.sets.length, done.length);
        return {
          ...pe,
          sets: Array.from({ length: count }, (_, i) => {
            const s = done[i];
            const t: PlannedSet = { ...pe.sets[i] };
            if (!s) return t;
            if (s.reps != null) t.targetReps = s.reps;
            if (s.weight != null) t.targetWeight = s.weight;
            if (s.seconds != null) t.targetSeconds = s.seconds;
            return t;
          }),
        };
      }),
    })),
  };
}
