import { SCHEMA_VERSION } from './db';

type Json = Record<string, unknown>;
export type BackupMigration = (data: Json) => Json;

/**
 * MIGRATIONS[n] upgrades backup data from schemaVersion n to n + 1.
 * When the Dexie schema changes: bump SCHEMA_VERSION, add `db.version(n+1).upgrade(...)` in db.ts,
 * and add the equivalent transform for backup files here.
 */
export const MIGRATIONS: Record<number, BackupMigration> = {};

export function migrateBackup(raw: Json, target = SCHEMA_VERSION, migrations = MIGRATIONS): Json {
  let version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('Backup is missing a valid schemaVersion');
  }
  if (version > target) {
    throw new Error(`Backup is from a newer version of the app (schema ${version}). Update the app first.`);
  }
  let data: Json = { ...raw };
  while (version < target) {
    const m = migrations[version];
    if (!m) throw new Error(`No migration from schema ${version}`);
    data = m(data);
    version++;
    data.schemaVersion = version;
  }
  return data;
}
