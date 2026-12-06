import { db as defaultDb, type LiftLogDB } from './db';
import { applySessionToTemplate, latestPerformanceFor, newerPerformance, performanceFromSession, sessionExerciseIds } from './lastPerformance';
import { DEFAULT_SETTINGS, type ExerciseLastPerformance, type Settings, type WorkoutSession, type WorkoutTemplate } from './types';

export async function loadSettings(d: LiftLogDB = defaultDb): Promise<Settings> {
  const s = await d.settings.get('settings');
  return { ...DEFAULT_SETTINGS, ...s };
}

/** Newest first. Pass the last loaded `startedAt` to page backwards. */
export async function loadSessionsPage(limit: number, beforeStartedAt?: string, d: LiftLogDB = defaultDb): Promise<WorkoutSession[]> {
  const coll = beforeStartedAt ? d.sessions.where('startedAt').below(beforeStartedAt) : d.sessions.orderBy('startedAt');
  return coll.reverse().limit(limit).toArray();
}

export async function sessionsForExercise(exerciseId: string, d: LiftLogDB = defaultDb): Promise<WorkoutSession[]> {
  const list = await d.sessions.where('exerciseIds').equals(exerciseId).toArray();
  return list.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

/** Recompute lastPerformance for specific exercises via the multi-entry index (no full scan). */
export async function recomputeLastPerformance(exerciseIds: Iterable<string>, d: LiftLogDB = defaultDb): Promise<void> {
  for (const id of new Set(exerciseIds)) {
    const sessions = await d.sessions.where('exerciseIds').equals(id).toArray();
    const latest = latestPerformanceFor(id, sessions);
    if (latest) await d.lastPerformance.put(latest);
    else await d.lastPerformance.delete(id);
  }
}

/** Save a finished session, update lastPerformance + template, clear the active session — atomically. */
export async function saveFinishedSession(
  session: WorkoutSession,
  opts: { updateTemplate: boolean },
  d: LiftLogDB = defaultDb,
): Promise<{ template?: WorkoutTemplate; performances: ExerciseLastPerformance[] }> {
  const s = { ...session, exerciseIds: sessionExerciseIds(session) };
  return d.transaction('rw', [d.sessions, d.lastPerformance, d.templates, d.activeSession], async () => {
    await d.sessions.put(s);
    const performances: ExerciseLastPerformance[] = [];
    for (const p of performanceFromSession(s)) {
      const merged = newerPerformance(await d.lastPerformance.get(p.exerciseId), p);
      await d.lastPerformance.put(merged);
      performances.push(merged);
    }
    let template: WorkoutTemplate | undefined;
    if (s.templateId) {
      const t = await d.templates.get(s.templateId);
      if (t) {
        const now = s.finishedAt ?? new Date().toISOString();
        template = opts.updateTemplate ? applySessionToTemplate(t, s, now) : { ...t };
        if (!template.lastPerformedAt || template.lastPerformedAt < s.startedAt) template.lastPerformedAt = s.startedAt;
        await d.templates.put(template);
      }
    }
    await d.activeSession.delete('active');
    return { template, performances };
  });
}

/** Edit a past session; lastPerformance recomputed for every exercise touched before or after. */
export async function updatePastSession(session: WorkoutSession, d: LiftLogDB = defaultDb): Promise<void> {
  const s = { ...session, exerciseIds: sessionExerciseIds(session) };
  await d.transaction('rw', [d.sessions, d.lastPerformance], async () => {
    const before = await d.sessions.get(s.id);
    await d.sessions.put(s);
    await recomputeLastPerformance([...(before?.exerciseIds ?? []), ...s.exerciseIds], d);
  });
}

export async function deletePastSession(id: string, d: LiftLogDB = defaultDb): Promise<void> {
  await d.transaction('rw', [d.sessions, d.lastPerformance], async () => {
    const before = await d.sessions.get(id);
    if (!before) return;
    await d.sessions.delete(id);
    await recomputeLastPerformance(before.exerciseIds, d);
  });
}

export async function isExerciseUsed(exerciseId: string, d: LiftLogDB = defaultDb): Promise<boolean> {
  const inSessions = await d.sessions.where('exerciseIds').equals(exerciseId).count();
  if (inSessions > 0) return true;
  const templates = await d.templates.toArray();
  return templates.some((t) => t.blocks.some((b) => b.exercises.some((e) => e.exerciseId === exerciseId)));
}

export async function clearAllData(d: LiftLogDB = defaultDb): Promise<void> {
  await d.transaction('rw', [d.exercises, d.templates, d.sessions, d.lastPerformance, d.settings, d.activeSession], async () => {
    await Promise.all([
      d.exercises.clear(),
      d.templates.clear(),
      d.sessions.clear(),
      d.lastPerformance.clear(),
      d.settings.clear(),
      d.activeSession.clear(),
    ]);
  });
}
