import { decideSync } from "./cloudSync";

export type SyncKey = { collection: string; id: string };
export type SyncValue = string | null;
export type SyncRecord = { key: SyncKey; value: SyncValue; revision: number };
export type SyncConflict = { key: SyncKey; local: SyncValue; remote: SyncRecord };

export interface SyncLocalStore {
  keys(): Promise<SyncKey[]>;
  read(key: SyncKey): Promise<SyncValue>;
  baseline(key: SyncKey): Promise<SyncRecord | undefined>;
  acknowledge(record: SyncRecord): Promise<void>;
  applyIfUnchanged(expected: SyncValue, record: SyncRecord): Promise<boolean>;
}

export interface SyncRemoteStore {
  keys(): Promise<SyncKey[]>;
  read(key: SyncKey): Promise<SyncRecord | undefined>;
  write(
    key: SyncKey,
    expectedRevision: number,
    value: SyncValue
  ): Promise<{ applied: boolean; record: SyncRecord | undefined }>;
}

function keyString(key: SyncKey) {
  return JSON.stringify([key.collection, key.id]);
}

function validateRecord(key: SyncKey, record: SyncRecord | undefined) {
  if (!record) return;
  if (record.key.collection !== key.collection || record.key.id !== key.id ||
      !Number.isSafeInteger(record.revision) || record.revision < 1 ||
      (record.value !== null && typeof record.value !== "string")) {
    throw new Error("The cloud returned an invalid sync record.");
  }
}

export class CloudSyncEngine {
  private busy = false;

  constructor(
    private readonly local: SyncLocalStore,
    private readonly remote: SyncRemoteStore,
  ) {}

  private async exclusive<T>(action: () => Promise<T>): Promise<T> {
    if (this.busy) throw new Error("A sync operation is already in progress.");
    this.busy = true;
    try {
      return await action();
    } finally {
      this.busy = false;
    }
  }

  async sync(): Promise<SyncConflict[]> {
    return this.exclusive(async () => {
      const [localKeys, remoteKeys] = await Promise.all([this.local.keys(), this.remote.keys()]);
      const keys = new Map<string, SyncKey>();
      for (const key of [...localKeys, ...remoteKeys]) keys.set(keyString(key), key);
      const entries = [...keys.values()];
      const results: (SyncConflict | undefined)[] = new Array(entries.length);
      let next = 0;
      const workers = Array.from({ length: Math.min(6, entries.length) }, async () => {
        while (next < entries.length) {
          const index = next++;
          results[index] = await this.syncOne(entries[index]);
        }
      });
      const completed = await Promise.allSettled(workers);
      const failure = completed.find(result => result.status === "rejected");
      if (failure?.status === "rejected") {
        throw failure.reason;
      }
      return results.filter((item): item is SyncConflict => item !== undefined);
    });
  }

  private async syncOne(key: SyncKey): Promise<SyncConflict | undefined> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const [local, baseline, remote] = await Promise.all([
        this.local.read(key),
        this.local.baseline(key),
        this.remote.read(key),
      ]);
      validateRecord(key, baseline);
      validateRecord(key, remote);
      if (baseline && remote && remote.revision < baseline.revision) {
        throw new Error("The cloud record is older than its saved sync baseline.");
      }

      const decision = decideSync(local, remote?.value, baseline?.value);
      if (decision === "conflict") {
        if (!remote) throw new Error("The conflicting cloud record is missing.");
        return { key, local, remote };
      }
      if (decision === "none") {
        if (remote) await this.local.acknowledge(remote);
        return undefined;
      }
      if (decision === "download") {
        if (!remote) throw new Error("The cloud record is missing.");
        if (await this.local.applyIfUnchanged(local, remote)) return undefined;
        continue;
      }

      const result = await this.remote.write(key, remote?.revision ?? 0, local);
      validateRecord(key, result.record);
      if (result.applied) {
        if (!result.record || result.record.value !== local ||
            result.record.revision !== (remote?.revision ?? 0) + 1) {
          throw new Error("The cloud returned an invalid write result.");
        }
        await this.local.acknowledge(result.record);
        return undefined;
      }
    }
    throw new Error("The record kept changing during sync. Try again.");
  }

  async resolve(conflict: SyncConflict, choice: "local" | "remote"): Promise<void> {
    return this.exclusive(async () => {
      const [local, remote] = await Promise.all([
        this.local.read(conflict.key),
        this.remote.read(conflict.key),
      ]);
      validateRecord(conflict.key, remote);
      if (local !== conflict.local || !remote ||
          remote.revision !== conflict.remote.revision ||
          remote.value !== conflict.remote.value) {
        throw new Error("This conflict changed. Sync again before resolving it.");
      }
      if (choice === "remote") {
        if (!await this.local.applyIfUnchanged(local, remote)) {
          throw new Error("This record changed. Sync again before resolving it.");
        }
        return;
      }
      const result = await this.remote.write(conflict.key, remote.revision, local);
      validateRecord(conflict.key, result.record);
      if (!result.applied || !result.record || result.record.value !== local ||
          result.record.revision !== remote.revision + 1) {
        throw new Error("This conflict changed. Sync again before resolving it.");
      }
      await this.local.acknowledge(result.record);
    });
  }
}
