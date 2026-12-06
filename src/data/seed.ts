import { newId } from '../lib/id';
import { db as defaultDb, type LiftLogDB } from './db';
import { newerPerformance, performanceFromSession, sessionExerciseIds } from './lastPerformance';
import type { ExerciseLastPerformance, SessionBlock, WorkoutSession, WorkoutTemplate } from './types';

/** Dev/test helper: generate realistic history (default 500 sessions, every ~2 days). */
export function generateSessions(count: number, now = Date.now()): WorkoutSession[] {
  const plans: { name: string; ex: [string, number][]; superset?: [string, number][] }[] = [
    { name: 'Push', ex: [['builtin-bench-press', 60], ['builtin-overhead-press', 40]], superset: [['builtin-lateral-raise', 8], ['builtin-tricep-pushdown', 25]] },
    { name: 'Pull', ex: [['builtin-deadlift', 100], ['builtin-barbell-row', 55]], superset: [['builtin-lat-pulldown', 50], ['builtin-dumbbell-curl', 12]] },
    { name: 'Legs', ex: [['builtin-back-squat', 80], ['builtin-romanian-deadlift', 70], ['builtin-leg-press', 140]] },
  ];
  const out: WorkoutSession[] = [];
  for (let i = 0; i < count; i++) {
    const plan = plans[i % plans.length];
    const start = new Date(now - (count - i) * 2 * 86400000 + 7 * 3600000);
    const progress = Math.floor(i / 30) * 2.5; // slow, realistic progression
    const mkEx = ([exerciseId, w]: [string, number]) => ({
      id: newId(),
      exerciseId,
      sets: Array.from({ length: 3 }, (_, k) => ({
        weight: w + progress,
        reps: 8 - (k === 2 ? 1 : 0),
        completed: true,
        completedAt: new Date(start.getTime() + k * 120000).toISOString(),
      })),
    });
    const blocks: SessionBlock[] = plan.ex.map((e) => ({ id: newId(), kind: 'single', exercises: [mkEx(e)] }));
    if (plan.superset) blocks.push({ id: newId(), kind: 'superset', exercises: plan.superset.map(mkEx) });
    out.push({
      id: newId(),
      name: plan.name,
      startedAt: start.toISOString(),
      finishedAt: new Date(start.getTime() + 55 * 60000).toISOString(),
      blocks,
      exerciseIds: sessionExerciseIds({ blocks }),
    });
  }
  return out;
}

export async function seedDatabase(count = 500, d: LiftLogDB = defaultDb): Promise<void> {
  const sessions = generateSessions(count);
  const perf = new Map<string, ExerciseLastPerformance>();
  for (const s of sessions) for (const p of performanceFromSession(s)) perf.set(p.exerciseId, newerPerformance(perf.get(p.exerciseId), p));
  const now = new Date().toISOString();
  const templates: WorkoutTemplate[] = ['Push', 'Pull', 'Legs'].map((name) => ({
    id: newId(),
    name: `${name} (seed)`,
    createdAt: now,
    updatedAt: now,
    blocks: sessions
      .filter((s) => s.name === name)
      .slice(-1)[0]
      .blocks.map((b) => ({
        id: newId(),
        kind: b.kind,
        exercises: b.exercises.map((e) => ({ id: newId(), exerciseId: e.exerciseId, restSeconds: 90, sets: e.sets.map(() => ({})) })),
      })),
  }));
  await d.transaction('rw', [d.sessions, d.lastPerformance, d.templates], async () => {
    await d.sessions.bulkPut(sessions);
    const existing = await d.lastPerformance.bulkGet([...perf.keys()]);
    await d.lastPerformance.bulkPut([...perf.values()].map((p, i) => newerPerformance(existing[i], p)));
    await d.templates.bulkPut(templates);
  });
}
