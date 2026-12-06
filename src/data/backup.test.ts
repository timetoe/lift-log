import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { backupFilename, createBackup, parseBackup, restoreBackup } from './backup';
import { createDB, SCHEMA_VERSION } from './db';
import { migrateBackup } from './migrations';
import { clearAllData, saveFinishedSession } from './repo';
import { generateSessions, seedDatabase } from './seed';
import { DEFAULT_SETTINGS } from './types';

const db = createDB('test-backup');
afterAll(() => db.delete());
beforeEach(() => clearAllData(db));

async function seedEverything() {
  await seedDatabase(25, db);
  await db.exercises.put({ id: 'c1', name: 'Landmine Press', muscleGroup: 'shoulders', equipment: 'barbell', trackingType: 'weight_reps', isCustom: true, archived: false });
  await db.settings.put({ ...DEFAULT_SETTINGS, units: 'lb', defaultRestSeconds: 120, lastExportAt: '2026-01-01T00:00:00.000Z' });
  const [s] = generateSessions(1);
  await db.activeSession.put({ id: 'active', session: { ...s, finishedAt: undefined }, rest: null, updatedAt: s.startedAt });
}

describe('backup', () => {
  it('export → delete all → import (replace) restores everything identically', async () => {
    await seedEverything();
    const before = await createBackup(db, 'T');
    const text = JSON.stringify(before);

    await clearAllData(db);
    expect(await db.sessions.count()).toBe(0);

    await restoreBackup(parseBackup(text), 'replace', db);
    const after = await createBackup(db, 'T');
    const sortById = <T extends { id?: string; exerciseId?: string }>(a: T[]) =>
      [...a].sort((x, y) => String(x.id ?? x.exerciseId).localeCompare(String(y.id ?? y.exerciseId)));
    for (const key of ['exercises', 'templates', 'sessions', 'lastPerformance'] as const) {
      expect(sortById(after[key] as never[])).toEqual(sortById(before[key] as never[]));
    }
    expect(after.settings).toEqual(before.settings);
    expect(after.activeSession).toEqual(before.activeSession);
    expect(after.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('merge keeps existing data, adds new and keeps the newest lastPerformance', async () => {
    await seedEverything();
    const backup = parseBackup(JSON.stringify(await createBackup(db)));
    await clearAllData(db);

    // Device has one newer session for bench press than anything in the backup
    const [newer] = generateSessions(1, Date.now() + 30 * 86400000);
    await saveFinishedSession(newer, { updateTemplate: false }, db);
    await db.settings.put({ ...DEFAULT_SETTINGS, units: 'kg' });

    await restoreBackup(backup, 'merge', db);
    expect(await db.sessions.count()).toBe(26);
    expect((await db.lastPerformance.get('builtin-bench-press'))?.sessionId).toBe(newer.id);
    expect((await db.settings.get('settings'))?.units).toBe('kg'); // device settings kept
  });

  it('rejects invalid files with a readable message', () => {
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"foo":1}')).toThrow(/not a Lift Log backup/);
    expect(() => parseBackup(JSON.stringify({ app: 'lift-log', schemaVersion: 1, sessions: [{ id: 1 }] }))).toThrow(/sessions/);
    expect(() => parseBackup(JSON.stringify({ app: 'lift-log', schemaVersion: 999 }))).toThrow(/newer version/);
  });

  it('backfills exerciseIds for sessions missing the derived index field', () => {
    const [s] = generateSessions(1);
    const { exerciseIds: _omit, ...rest } = s;
    const parsed = parseBackup(JSON.stringify({ app: 'lift-log', schemaVersion: 1, sessions: [rest] }));
    expect(parsed.sessions[0].exerciseIds.sort()).toEqual([...s.exerciseIds].sort());
  });

  it('names files liftlog-backup-YYYY-MM-DD.json', () => {
    expect(backupFilename(new Date(2026, 2, 7))).toBe('liftlog-backup-2026-03-07.json');
  });
});

describe('migrations', () => {
  it('is a no-op at the current version', () => {
    const data = { app: 'lift-log', schemaVersion: SCHEMA_VERSION, sessions: [] };
    expect(migrateBackup(data)).toEqual(data);
  });

  it('runs migrations in order up to the target version', () => {
    const migrations = {
      1: (d: Record<string, unknown>) => ({ ...d, steps: ['1→2'] }),
      2: (d: Record<string, unknown>) => ({ ...d, steps: [...(d.steps as string[]), '2→3'] }),
    };
    const out = migrateBackup({ schemaVersion: 1 }, 3, migrations);
    expect(out).toEqual({ schemaVersion: 3, steps: ['1→2', '2→3'] });
  });

  it('throws on missing, future, or unmigratable versions', () => {
    expect(() => migrateBackup({})).toThrow(/schemaVersion/);
    expect(() => migrateBackup({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/newer/);
    expect(() => migrateBackup({ schemaVersion: 1 }, 2, {})).toThrow(/No migration/);
  });
});
