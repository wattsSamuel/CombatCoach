import { coachSchema } from "./migrations";
import * as SQLite from "expo-sqlite";

const SCHEMA_VERSION = 1;
let databasePromise:
  Promise<SQLite.SQLiteDatabase> | undefined;

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = initializeDatabase().catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }

  return databasePromise;
}

async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync(
    "muaythai.db"
  );
  const schema = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version"
  );
  const currentSchemaVersion = schema?.user_version ?? 0;
  if (currentSchemaVersion > SCHEMA_VERSION) {
    throw new Error("This database was created by a newer Combat Coach version.");
  }

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS combos (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      techniques TEXT NOT NULL,
      notes TEXT,
      difficulty TEXT,
      style TEXT,
      favourite INTEGER NOT NULL DEFAULT 0,
      tags TEXT,
      stance TEXT,
      tempo TEXT,
      equipment TEXT,
      confidence INTEGER,
      useCount INTEGER NOT NULL DEFAULT 0,
      lastUsedAt TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      date TEXT NOT NULL,
      duration INTEGER,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS combo_builder_drafts (
      id TEXT PRIMARY KEY NOT NULL,
      payload TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_techniques (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      styles TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_custom_techniques_name
      ON custom_techniques(name COLLATE NOCASE);
  `);

  const comboColumns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(combos)'
  );

  if (!comboColumns.some(column => column.name === 'style')) {
    await db.execAsync('ALTER TABLE combos ADD COLUMN style TEXT');
  }
  const optionalComboColumns = [
    ['tags', 'TEXT'],
    ['stance', 'TEXT'],
    ['tempo', 'TEXT'],
    ['equipment', 'TEXT'],
    ['confidence', 'INTEGER'],
    ['useCount', 'INTEGER NOT NULL DEFAULT 0'],
    ['lastUsedAt', 'TEXT'],
  ] as const;
  for (const [name, definition] of optionalComboColumns) {
    if (!comboColumns.some(column => column.name === name)) {
      await db.execAsync(`ALTER TABLE combos ADD COLUMN ${name} ${definition}`);
    }
  }

  await db.execAsync(coachSchema);
  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS idx_coach_records_kind_created
      ON coach_records(kind, createdAt DESC);
    CREATE TABLE IF NOT EXISTS cloud_sync_owner (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      owner_id TEXT NOT NULL,
      project_url TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cloud_sync_baselines (
      collection TEXT NOT NULL,
      record_id TEXT NOT NULL,
      revision INTEGER NOT NULL,
      document TEXT,
      PRIMARY KEY (collection, record_id)
    );
    CREATE TABLE IF NOT EXISTS cloud_sync_reminders (
      record_id TEXT PRIMARY KEY NOT NULL,
      old_notification_id TEXT
    );
  `);
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  return db;
}