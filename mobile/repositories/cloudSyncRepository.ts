import type { SQLiteDatabase } from "expo-sqlite";
import { getDatabase } from "../database/database";
import { backupKinds } from "../utils/recordKinds";
import { cloudFields, restoreLocalFields, stableJson } from "../utils/cloudSync";
import type { SyncKey, SyncLocalStore, SyncRecord, SyncValue } from "../utils/cloudSyncEngine";
import { markRecordsChanged } from "../utils/recordRevision";
import type { Fields } from "./records";

type RecordRow = { id: string; kind: string; payload: string; createdAt: string };
type BaselineRow = { collection: string; record_id: string; revision: number; document: string | null };
type JsonObject = Record<string, unknown>;

const collections = new Set(["records", "combos", "custom_techniques", "combo_builder_drafts"]);
const kinds = new Set<string>(backupKinds);
let writes: Promise<void> = Promise.resolve();

function serializeWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = writes.then(operation);
  writes = result.then(() => undefined, () => undefined);
  return result;
}

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The cloud record has an invalid format.");
  }
  return value as JsonObject;
}

function text(value: unknown): string {
  if (typeof value !== "string") throw new Error("The cloud record contains invalid text.");
  return value;
}

function optionalText(value: unknown): string | null {
  return value === null ? null : text(value);
}

function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("The cloud record contains an invalid number.");
  }
  return value;
}

function optionalNumber(value: unknown): number | null {
  return value === null ? null : number(value);
}

function fields(value: unknown): Fields {
  const parsed = object(value);
  if (!Object.values(parsed).every(item => typeof item === "string")) {
    throw new Error("The cloud record contains invalid fields.");
  }
  return parsed as Fields;
}

function arrayText(value: unknown): string {
  const raw = text(value);
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(item => typeof item === "string")) {
    throw new Error("The cloud record contains an invalid list.");
  }
  return raw;
}

function assertKey(key: SyncKey) {
  if (!collections.has(key.collection) || !key.id) throw new Error("Invalid sync record key.");
}

async function localDocument(db: SQLiteDatabase, key: SyncKey): Promise<SyncValue> {
  assertKey(key);
  if (key.collection === "records") {
    const row = await db.getFirstAsync<RecordRow>(
      "SELECT id, kind, payload, createdAt FROM coach_records WHERE id = ?", [key.id]
    );
    if (!row || !kinds.has(row.kind)) return null;
    return stableJson({
      kind: row.kind,
      createdAt: row.createdAt,
      fields: cloudFields(row.kind, fields(JSON.parse(row.payload))),
    });
  }
  const table = key.collection === "combos" ? "combos"
    : key.collection === "custom_techniques" ? "custom_techniques" : "combo_builder_drafts";
  const row = await db.getFirstAsync<JsonObject>(`SELECT * FROM ${table} WHERE id = ?`, [key.id]);
  return row ? stableJson(row) : null;
}

function baselineFromRow(row: BaselineRow): SyncRecord {
  return {
    key: { collection: row.collection, id: row.record_id },
    revision: row.revision,
    value: row.document,
  };
}

async function saveBaseline(db: SQLiteDatabase, record: SyncRecord) {
  await db.runAsync(
    `INSERT INTO cloud_sync_baselines(collection, record_id, revision, document)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, record_id) DO UPDATE SET
       revision = excluded.revision, document = excluded.document`,
    [record.key.collection, record.key.id, record.revision, record.value]
  );
}

function reminderSignature(kind: string, value: Fields) {
  if (kind === "bookings") {
    return stableJson([value.client ?? "", value.date ?? "", value.time ?? "", value.status ?? ""]);
  }
  return stableJson([
    value.name ?? "", value.date ?? "", value.startTime ?? value.time ?? "",
    value.status ?? "", value.classReminderEnabled ?? "", value.classReminderMinutes ?? "",
  ]);
}

async function applyRecord(db: SQLiteDatabase, key: SyncKey, value: SyncValue) {
  const existing = await db.getFirstAsync<RecordRow>(
    "SELECT id, kind, payload, createdAt FROM coach_records WHERE id = ?", [key.id]
  );
  const oldFields = existing ? fields(JSON.parse(existing.payload)) : {};
  const doc = value === null ? null : object(JSON.parse(value));
  const kind = doc ? text(doc.kind) : existing?.kind;
  if (doc && (!kind || !kinds.has(kind))) throw new Error("Unsupported cloud record type.");
  if (existing && kind !== existing.kind) throw new Error("A cloud record ID belongs to another record type.");

  let merged: Fields | undefined;
  if (doc && kind) {
    merged = restoreLocalFields(kind, fields(doc.fields), oldFields);
    text(doc.createdAt);
  }

  if (kind === "bookings" || kind === "classes") {
    const notificationField = kind === "bookings" ? "notificationId" : "classNotificationId";
    if (!merged || !existing || reminderSignature(kind, oldFields) !== reminderSignature(kind, merged)) {
      await db.runAsync(
        `INSERT INTO cloud_sync_reminders(record_id, old_notification_id) VALUES (?, ?)
         ON CONFLICT(record_id) DO NOTHING`,
        [key.id, oldFields[notificationField] ?? null]
      );
      if (merged) delete merged[notificationField];
    }
  }
  if (!doc || !kind || !merged) {
    if (existing && !kinds.has(existing.kind)) {
      throw new Error("A cloud record ID belongs to a device-only record.");
    }
    await db.runAsync("DELETE FROM coach_records WHERE id = ?", [key.id]);
    return;
  }
  await db.runAsync(
    `INSERT INTO coach_records(id, kind, payload, createdAt) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, createdAt=excluded.createdAt`,
    [key.id, kind, JSON.stringify(merged), text(doc.createdAt)]
  );
}

async function applyCombo(db: SQLiteDatabase, key: SyncKey, value: SyncValue) {
  if (value === null) {
    await db.runAsync("DELETE FROM combos WHERE id = ?", [key.id]);
    return;
  }
  const doc = object(JSON.parse(value));
  if (doc.id !== key.id) throw new Error("The cloud combo ID does not match.");
  await db.runAsync(
    `INSERT INTO combos
      (id,name,techniques,notes,difficulty,style,favourite,tags,stance,tempo,equipment,confidence,useCount,lastUsedAt,createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, techniques=excluded.techniques,
       notes=excluded.notes, difficulty=excluded.difficulty, style=excluded.style,
       favourite=excluded.favourite, tags=excluded.tags, stance=excluded.stance,
       tempo=excluded.tempo, equipment=excluded.equipment, confidence=excluded.confidence,
       useCount=excluded.useCount, lastUsedAt=excluded.lastUsedAt, createdAt=excluded.createdAt`,
    [key.id, text(doc.name), arrayText(doc.techniques), optionalText(doc.notes),
      optionalText(doc.difficulty), optionalText(doc.style), number(doc.favourite),
      doc.tags === null ? null : arrayText(doc.tags), optionalText(doc.stance),
      optionalText(doc.tempo), optionalText(doc.equipment), optionalNumber(doc.confidence),
      number(doc.useCount), optionalText(doc.lastUsedAt), text(doc.createdAt)]
  );
}

async function applyTechnique(db: SQLiteDatabase, key: SyncKey, value: SyncValue) {
  if (value === null) {
    await db.runAsync("DELETE FROM custom_techniques WHERE id = ?", [key.id]);
    return;
  }
  const doc = object(JSON.parse(value));
  if (doc.id !== key.id) throw new Error("The cloud technique ID does not match.");
  const name = text(doc.name);
  const duplicate = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM custom_techniques WHERE name = ? COLLATE NOCASE AND id <> ? LIMIT 1",
    [name, key.id]
  );
  if (duplicate) throw new Error(`Another custom technique is already named "${name}".`);
  await db.runAsync(
    `INSERT INTO custom_techniques(id, name, category, styles, createdAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, category=excluded.category,
       styles=excluded.styles, createdAt=excluded.createdAt`,
    [key.id, name, text(doc.category), arrayText(doc.styles), text(doc.createdAt)]
  );
}

async function applyDraft(db: SQLiteDatabase, key: SyncKey, value: SyncValue) {
  if (key.id !== "current") throw new Error("Unsupported combo builder draft.");
  if (value === null) {
    await db.runAsync("DELETE FROM combo_builder_drafts WHERE id = ?", [key.id]);
    return;
  }
  const doc = object(JSON.parse(value));
  if (doc.id !== key.id) throw new Error("The cloud draft ID does not match.");
  const payload = text(doc.payload);
  const draft = object(JSON.parse(payload));
  for (const name of ["name", "notes", "difficulty", "style"]) text(draft[name]);
  for (const name of ["techniques", "favoriteTechniques", "recentTechniques"]) {
    if (!Array.isArray(draft[name]) || !draft[name].every((item: unknown) => typeof item === "string")) {
      throw new Error("The cloud draft contains an invalid list.");
    }
  }
  if (draft.tags !== undefined && (!Array.isArray(draft.tags) ||
      !draft.tags.every((item: unknown) => typeof item === "string"))) {
    throw new Error("The cloud draft contains invalid tags.");
  }
  for (const name of ["stance", "tempo", "equipment", "editingId"]) {
    if (draft[name] !== undefined) text(draft[name]);
  }
  if (draft.confidence !== undefined) number(draft.confidence);
  await db.runAsync(
    `INSERT INTO combo_builder_drafts(id, payload, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updatedAt=excluded.updatedAt`,
    [key.id, payload, text(doc.updatedAt)]
  );
}

export async function bindCloudOwner(ownerId: string, projectUrl: string) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async txn => {
    const current = await txn.getFirstAsync<{ owner_id: string; project_url: string }>(
      "SELECT owner_id, project_url FROM cloud_sync_owner WHERE singleton = 1"
    );
    if (current && (current.owner_id !== ownerId || current.project_url !== projectUrl)) {
      throw new Error("This device's data is linked to another account. Sign in to that account or delete the local data before switching.");
    }
    if (!current) {
      await txn.runAsync(
        "INSERT INTO cloud_sync_owner(singleton, owner_id, project_url) VALUES (1, ?, ?)",
        [ownerId, projectUrl]
      );
    }
  });
}

export async function cloudOwner() {
  const db = await getDatabase();
  return db.getFirstAsync<{ owner_id: string; project_url: string }>(
    "SELECT owner_id, project_url FROM cloud_sync_owner WHERE singleton = 1"
  );
}

export async function disconnectCloudOwner() {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM cloud_sync_owner WHERE singleton = 1");
    await db.runAsync("DELETE FROM cloud_sync_baselines");
    await db.runAsync("DELETE FROM cloud_sync_reminders");
  });
}

export const cloudSyncRepository: SyncLocalStore = {
  async keys() {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ collection: string; id: string }>(
      `SELECT 'records' AS collection, id FROM coach_records WHERE kind IN (${backupKinds.map(() => "?").join(",")})
       UNION SELECT 'combos', id FROM combos
       UNION SELECT 'custom_techniques', id FROM custom_techniques
       UNION SELECT 'combo_builder_drafts', id FROM combo_builder_drafts
       UNION SELECT collection, record_id FROM cloud_sync_baselines`,
      backupKinds
    );
    return rows.map(({ collection, id }) => ({ collection, id }));
  },
  async read(key) {
    return localDocument(await getDatabase(), key);
  },
  async baseline(key) {
    assertKey(key);
    const db = await getDatabase();
    const row = await db.getFirstAsync<BaselineRow>(
      "SELECT collection, record_id, revision, document FROM cloud_sync_baselines WHERE collection = ? AND record_id = ?",
      [key.collection, key.id]
    );
    return row ? baselineFromRow(row) : undefined;
  },
  async acknowledge(record) {
    assertKey(record.key);
    await serializeWrite(async () => saveBaseline(await getDatabase(), record));
  },
  async applyIfUnchanged(expected, record) {
    return serializeWrite(async () => {
      const db = await getDatabase();
      let applied = false;
      await db.withExclusiveTransactionAsync(async txn => {
        if (await localDocument(txn, record.key) !== expected) return;
        if (record.key.collection === "records") await applyRecord(txn, record.key, record.value);
        else if (record.key.collection === "combos") await applyCombo(txn, record.key, record.value);
        else if (record.key.collection === "custom_techniques") await applyTechnique(txn, record.key, record.value);
        else if (record.key.collection === "combo_builder_drafts") await applyDraft(txn, record.key, record.value);
        else throw new Error("Unsupported cloud record collection.");
        await saveBaseline(txn, record);
        applied = true;
      });
      if (applied) markRecordsChanged();
      return applied;
    });
  },
};
