import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDB } from './db';
import { applySessionToTemplate, latestPerformanceFor, newerPerformance, performanceFromSession } from './lastPerformance';
import { deletePastSession, saveFinishedSession, updatePastSession } from './repo';
import type { WorkoutSession, WorkoutTemplate } from './types';

const db = createDB('test-lastperf');
afterAll(() => db.delete());
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function session(id: string, date: string, exercises: Record<string, [number, number, boolean?][]>, templateId?: string): WorkoutSession {
  const blocks = Object.entries(exercises).map(([exerciseId, sets], i) => ({
    id: `${id}-b${i}`,
    kind: 'single' as const,
    exercises: [
      {
        id: `${id}-e${i}`,
        exerciseId,
        plannedExerciseId: `pe-${exerciseId}`,
        sets: sets.map(([weight, reps, completed = true]) => ({ weight, reps, completed })),
      },
    ],
  }));
  return { id, name: id, startedAt: date, finishedAt: date, blocks, templateId, exerciseIds: Object.keys(exercises) };
}

describe('lastPerformance (pure)', () => {
  it('uses only completed sets and skips exercises with none', () => {
    const s = session('s1', '2026-01-01T10:00:00Z', { bench: [[60, 8], [60, 7, false]], squat: [[80, 5, false]] });
    const perf = performanceFromSession(s);
    expect(perf).toHaveLength(1);
    expect(perf[0]).toMatchObject({ exerciseId: 'bench', sessionId: 's1' });
    expect(perf[0].sets).toEqual([{ weight: 60, reps: 8, completed: true }]);
  });

  it('keeps the newer entry; same session overrides', () => {
    const a = { exerciseId: 'x', sessionId: 'a', date: '2026-02-01', sets: [] };
    const b = { exerciseId: 'x', sessionId: 'b', date: '2026-01-01', sets: [] };
    expect(newerPerformance(a, b)).toBe(a);
    expect(newerPerformance(b, a)).toBe(a);
    const a2 = { ...a, date: '2025-01-01' };
    expect(newerPerformance(a, a2)).toBe(a2);
  });

  it('finds the latest performance across sessions', () => {
    const s1 = session('s1', '2026-01-01T10:00:00Z', { bench: [[60, 8]] });
    const s2 = session('s2', '2026-01-05T10:00:00Z', { bench: [[62.5, 8]] });
    expect(latestPerformanceFor('bench', [s2, s1])?.sessionId).toBe('s2');
  });
});

describe('lastPerformance (db updates)', () => {
  it('updates on finish, and recomputes on edit/delete of past sessions', async () => {
    const old = session('old', '2026-01-01T10:00:00Z', { bench: [[60, 8]], squat: [[80, 5]] });
    const recent = session('recent', '2026-01-08T10:00:00Z', { bench: [[65, 6]] });
    await saveFinishedSession(old, { updateTemplate: false }, db);
    await saveFinishedSession(recent, { updateTemplate: false }, db);
    expect((await db.lastPerformance.get('bench'))?.sessionId).toBe('recent');
    expect((await db.lastPerformance.get('squat'))?.sessionId).toBe('old');

    // Finishing an older session (e.g. back-dated) must not clobber a newer one
    await saveFinishedSession(session('older', '2025-12-01T10:00:00Z', { bench: [[50, 8]] }), { updateTemplate: false }, db);
    expect((await db.lastPerformance.get('bench'))?.sessionId).toBe('recent');

    // Edit the latest session's weight
    const edited = structuredClone(recent);
    edited.blocks[0].exercises[0].sets[0].weight = 67.5;
    await updatePastSession(edited, db);
    expect((await db.lastPerformance.get('bench'))?.sets[0].weight).toBe(67.5);

    // Remove bench from the latest session → falls back to 'old'
    await updatePastSession({ ...edited, blocks: [] }, db);
    expect((await db.lastPerformance.get('bench'))?.sessionId).toBe('old');

    // Delete old → falls back to 'older'; squat has no history left
    await deletePastSession('old', db);
    expect((await db.lastPerformance.get('bench'))?.sessionId).toBe('older');
    expect(await db.lastPerformance.get('squat')).toBeUndefined();
  });

  it('updates the template lastPerformedAt and optionally its targets', async () => {
    const t: WorkoutTemplate = {
      id: 't1',
      name: 'Push',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      blocks: [{ id: 'b', kind: 'single', exercises: [{ id: 'pe-bench', exerciseId: 'bench', restSeconds: 90, sets: [{ targetReps: 8, targetWeight: 50 }] }] }],
    };
    await db.templates.put(t);
    const s = session('s', '2026-01-02T10:00:00Z', { bench: [[60, 8], [60, 6]] }, 't1');
    await saveFinishedSession(s, { updateTemplate: false }, db);
    let saved = await db.templates.get('t1');
    expect(saved?.lastPerformedAt).toBe(s.startedAt);
    expect(saved?.blocks[0].exercises[0].sets).toEqual([{ targetReps: 8, targetWeight: 50 }]);

    await saveFinishedSession({ ...s, id: 's2' }, { updateTemplate: true }, db);
    saved = await db.templates.get('t1');
    expect(saved?.blocks[0].exercises[0].sets).toEqual([
      { targetReps: 8, targetWeight: 60 },
      { targetReps: 6, targetWeight: 60 },
    ]);
  });

  it('template update keeps planned sets that were not done today', () => {
    const t: WorkoutTemplate = {
      id: 't1',
      name: 'x',
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b',
          kind: 'single',
          exercises: [{ id: 'pe-bench', exerciseId: 'bench', restSeconds: 90, sets: [{ targetReps: 8, targetWeight: 50 }, { targetReps: 8, targetWeight: 50 }, { targetReps: 8, targetWeight: 50 }] }],
        },
      ],
    };
    const s = session('s', '2026-01-02', { bench: [[60, 8], [60, 7, false]] });
    expect(applySessionToTemplate(t, s, 'now').blocks[0].exercises[0].sets).toEqual([
      { targetReps: 8, targetWeight: 60 },
      { targetReps: 8, targetWeight: 50 },
      { targetReps: 8, targetWeight: 50 },
    ]);
  });

  it('template update ignores swapped exercises', () => {
    const t: WorkoutTemplate = {
      id: 't1',
      name: 'x',
      createdAt: '',
      updatedAt: '',
      blocks: [{ id: 'b', kind: 'single', exercises: [{ id: 'pe-bench', exerciseId: 'bench', restSeconds: 90, sets: [{ targetReps: 8 }] }] }],
    };
    const s = session('s', '2026-01-02', { dips: [[0, 10]] });
    s.blocks[0].exercises[0].plannedExerciseId = 'pe-bench';
    expect(applySessionToTemplate(t, s, 'now').blocks[0].exercises[0].sets).toEqual([{ targetReps: 8 }]);
  });
});
