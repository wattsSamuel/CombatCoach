import type { SupabaseClient } from "@supabase/supabase-js";
import { stableJson } from "../utils/cloudSync";
import type { SyncKey, SyncRecord, SyncRemoteStore, SyncValue } from "../utils/cloudSyncEngine";

type CloudObject = Record<string, unknown>;

function object(value: unknown): CloudObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The cloud returned an invalid response.");
  }
  return value as CloudObject;
}

function keyFromRow(value: unknown): SyncKey {
  const row = object(value);
  if (typeof row.collection !== "string" || typeof row.record_id !== "string" ||
      !row.collection || !row.record_id) {
    throw new Error("The cloud returned an invalid record key.");
  }
  return { collection: row.collection, id: row.record_id };
}

function recordFromRow(key: SyncKey, value: unknown): SyncRecord {
  const row = object(value);
  if (typeof row.revision !== "number" || !Number.isSafeInteger(row.revision) || row.revision < 1 ||
      (row.document !== null &&
        (!row.document || typeof row.document !== "object" || Array.isArray(row.document)))) {
    throw new Error("The cloud returned an invalid record.");
  }
  return {
    key,
    revision: row.revision,
    value: row.document === null ? null : stableJson(row.document),
  };
}

export function supabaseSyncStore(client: SupabaseClient, ownerId: string): SyncRemoteStore {
  const cached = new Map<string, SyncRecord>();
  const inspected = new Set<string>();
  let listed = false;
  const cacheKey = (key: SyncKey) => JSON.stringify([key.collection, key.id]);
  return {
    async keys() {
      const keys: SyncKey[] = [];
      let after: SyncKey | undefined;
      while (true) {
        const { data, error } = await client.rpc("list_coach_sync_records", {
          p_after_collection: after?.collection ?? null,
          p_after_id: after?.id ?? null,
          p_limit: 100,
        });
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error("The cloud returned an invalid record list.");
        const page = data.map(keyFromRow);
        for (let index = 0; index < page.length; index++) {
          cached.set(cacheKey(page[index]), recordFromRow(page[index], data[index]));
        }
        keys.push(...page);
        if (page.length < 100) {
          listed = true;
          return keys;
        }
        const last = page[page.length - 1];
        if (after && after.collection === last.collection && after.id === last.id) {
          throw new Error("The cloud returned a repeated record page.");
        }
        after = last;
      }
    },
    async read(key) {
      const id = cacheKey(key);
      const cachedRecord = cached.get(id);
      if (cachedRecord) {
        cached.delete(id);
        inspected.add(id);
        return cachedRecord;
      }
      if (listed && !inspected.has(id)) {
        inspected.add(id);
        return undefined;
      }
      const { data, error } = await client.from("coach_sync_records")
        .select("revision,document")
        .eq("owner_id", ownerId)
        .eq("collection", key.collection)
        .eq("record_id", key.id)
        .maybeSingle();
      if (error) throw error;
      return data === null ? undefined : recordFromRow(key, data);
    },
    async write(key, expectedRevision, value: SyncValue) {
      const document: unknown = value === null ? null : JSON.parse(value);
      const { data, error } = await client.rpc("write_coach_sync_record", {
        p_collection: key.collection,
        p_record_id: key.id,
        p_expected_revision: expectedRevision,
        p_document: document,
      });
      if (error) throw error;
      const result = object(data);
      if (typeof result.applied !== "boolean" || typeof result.revision !== "number") {
        throw new Error("The cloud returned an invalid write response.");
      }
      if (result.revision === 0 && result.applied === false && result.document === null) {
        return { applied: false, record: undefined };
      }
      return { applied: result.applied, record: recordFromRow(key, result) };
    },
  };
}
