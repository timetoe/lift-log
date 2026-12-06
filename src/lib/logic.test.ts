import { describe, expect, it } from 'vitest';
import { BUILTIN_EXERCISES } from '../data/builtinExercises';
import { finalizeSession, patchSetFillForward, prefillSet, sessionFromTemplate } from '../data/sessionFactory';
import type { WorkoutTemplate } from '../data/types';
import { bestSet, formatClock, formatElapsed, summarizeSets } from './format';
import { adjustRest, remainingSeconds, startRest } from './timer';

describe('format', () => {
  it('summarises sets compactly', () => {
    const s = (weight: number, reps: number) => ({ weight, reps, completed: true });
    expect(summarizeSets([s(60, 8), s(60, 8), s(60, 8)], 'weight_reps', 'kg')).toBe('3×8 @ 60kg');
    expect(summarizeSets([s(60, 8), s(60, 6)], 'weight_reps', 'kg')).toBe('8, 6 @ 60kg');
    expect(summarizeSets([s(60, 8), s(62.5, 6)], 'weight_reps', 'kg')).toBe('60×8, 62.5×6 kg');
    expect(summarizeSets([{ reps: 10, completed: true }, { reps: 8, completed: true }], 'reps_only', 'kg')).toBe('10, 8');
    expect(summarizeSets([{ seconds: 45, completed: true }, { seconds: 45, completed: true }], 'time', 'kg')).toBe('2×0:45');
  });

  it('formats clocks and elapsed time', () => {
    expect(formatClock(75)).toBe('1:15');
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(3_723_000)).toBe('1:02:03');
  });

  it('picks the best set', () => {
    const sets = [
      { weight: 60, reps: 8, completed: true },
      { weight: 65, reps: 5, completed: true },
      { weight: 65, reps: 6, completed: true },
    ];
    expect(bestSet(sets, 'weight_reps')).toEqual(sets[2]);
  });
});

describe('rest timer', () => {
  it('computes remaining time from the end timestamp, not ticks', () => {
    const t0 = Date.parse('2026-01-01T10:00:00Z');
    const rest = startRest(90, t0);
    expect(remainingSeconds(rest, t0)).toBe(90);
    // phone locked for 60s
    expect(remainingSeconds(rest, t0 + 60_000)).toBe(30);
    expect(remainingSeconds(rest, t0 + 120_000)).toBe(0);
  });

  it('adjusts ±15s without going into the past', () => {
    const t0 = 1_000_000;
    const rest = startRest(20, t0);
    expect(remainingSeconds(adjustRest(rest, 15, t0), t0)).toBe(35);
    expect(remainingSeconds(adjustRest(rest, -15, t0), t0)).toBe(5);
    expect(remainingSeconds(adjustRest(adjustRest(rest, -15, t0), -15, t0), t0)).toBe(0);
  });
});

describe('session factory', () => {
  const last = { exerciseId: 'x', sessionId: 's', date: '', sets: [{ weight: 60, reps: 8, completed: true }, { weight: 62.5, reps: 6, completed: true }] };

  it('prefills from last time, then template targets', () => {
    expect(prefillSet(1, { targetWeight: 50, targetReps: 10 }, last)).toEqual({ weight: 62.5, reps: 6, completed: false });
    expect(prefillSet(3, undefined, last)).toEqual({ weight: 62.5, reps: 6, completed: false });
    expect(prefillSet(0, { targetWeight: 50, targetReps: 10 }, undefined)).toEqual({ weight: 50, reps: 10, completed: false });
  });

  it('builds a session from a template and finalises it', () => {
    const t: WorkoutTemplate = {
      id: 't',
      name: 'Push',
      createdAt: '',
      updatedAt: '',
      blocks: [
        { id: 'b1', kind: 'single', exercises: [{ id: 'p1', exerciseId: 'x', restSeconds: 90, sets: [{}, {}, {}], planNote: 'last set to failure' }] },
        {
          id: 'b2',
          kind: 'superset',
          exercises: [
            { id: 'p2', exerciseId: 'y', restSeconds: 60, sets: [{ targetReps: 12 }] },
            { id: 'p3', exerciseId: 'z', restSeconds: 60, sets: [{ targetReps: 15 }] },
          ],
        },
      ],
    };
    const s = sessionFromTemplate(t, { x: last }, '2026-01-01T10:00:00Z');
    expect(s.blocks[0].exercises[0].sets).toHaveLength(3);
    expect(s.blocks[0].exercises[0].planNote).toBe('last set to failure');
    expect(s.blocks[1].kind).toBe('superset');
    expect(s.exerciseIds).toEqual(['x', 'y', 'z']);

    s.blocks[0].exercises[0].sets[0].completed = true;
    s.blocks[1].exercises[1].sets[0].completed = true;
    const f = finalizeSession(s, '2026-01-01T11:00:00Z');
    expect(f.blocks).toHaveLength(2);
    expect(f.blocks[0].exercises[0].sets).toHaveLength(1);
    expect(f.blocks[1].kind).toBe('single'); // only one exercise of the superset was done
    expect(f.exerciseIds).toEqual(['x', 'z']);
  });

  it('fills edits forward into blank or following sets, never completed ones', () => {
    type S = { weight?: number; reps?: number; completed?: boolean };
    const sets: S[] = [{}, {}, {}];
    // typing "6" then "60" into set 1
    let out = patchSetFillForward(sets, 0, { weight: 6 });
    out = patchSetFillForward(out, 0, { weight: 60 });
    expect(out.map((s) => s.weight)).toEqual([60, 60, 60]);
    // a set with its own value is left alone
    out = patchSetFillForward([{ weight: 60 }, { weight: 60 }, { weight: 55 }], 0, { weight: 62.5 });
    expect(out.map((s) => s.weight)).toEqual([62.5, 62.5, 55]);
    // completed sets are skipped; earlier sets untouched
    out = patchSetFillForward<S>([{ reps: 8, completed: true }, { reps: 8 }, { reps: 8, completed: true }, { reps: 8 }], 1, { reps: 6 }, (s) => !!s.completed);
    expect(out.map((s) => s.reps)).toEqual([8, 6, 8, 6]);
  });

  it('built-in exercises have unique stable ids and names', () => {
    const ids = BUILTIN_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('builtin-bench-press');
    expect(BUILTIN_EXERCISES.length).toBeGreaterThanOrEqual(60);
  });
});
