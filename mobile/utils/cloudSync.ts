import type { Fields } from "../repositories/records";

const localFields = new Set([
  "attachments",
  "notificationId",
  "classNotificationId",
]);

const localSettingsFields = new Set([
  "appLock",
  "colorScheme",
  "dailyReminder",
  "dailyReminderTime",
  "dailyReminderIds",
  "lastAutoBackupAt",
  "lastBackupAt",
  "rounds",
  "work",
  "rest",
  "sound",
  "vibration",
  "roundStartSound",
  "restStartSound",
  "workWarningSound",
  "restCountdownSound",
  "completeSound",
  "timerVolume",
]);

function isLocalField(kind: string, key: string) {
  return localFields.has(key) || (kind === "settings" && localSettingsFields.has(key));
}

function templatePayload(value: string, localValue?: string) {
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("The reusable template payload is invalid.");
  }
  const fields = parsed as Record<string, unknown>;
  if (!Object.values(fields).every(field => typeof field === "string")) {
    throw new Error("The reusable template payload is invalid.");
  }
  const parsedLocal: unknown = localValue ? JSON.parse(localValue) : {};
  if (!parsedLocal || typeof parsedLocal !== "object" || Array.isArray(parsedLocal)) {
    throw new Error("The local reusable template payload is invalid.");
  }
  const local = parsedLocal as Record<string, unknown>;
  const result = Object.fromEntries(
    Object.entries(fields).filter(([key]) => !isLocalField("", key))
  );
  for (const [key, field] of Object.entries(local)) {
    if (isLocalField("", key) && typeof field === "string") result[key] = field;
  }
  return stableJson(result);
}

export function cloudFields(kind: string, fields: Fields): Fields {
  const result = Object.fromEntries(
    Object.entries(fields).filter(([key]) => !isLocalField(kind, key))
  );
  if (kind === "reusable-templates" && result.payload !== undefined) {
    result.payload = templatePayload(result.payload);
  }
  return result;
}

export function restoreLocalFields(kind: string, remote: Fields, local: Fields): Fields {
  const result = cloudFields(kind, remote);
  for (const [key, value] of Object.entries(local)) {
    if (isLocalField(kind, key)) result[key] = value;
  }
  if (kind === "reusable-templates" && result.payload !== undefined) {
    result.payload = templatePayload(result.payload, local.payload);
  }
  return result;
}

export type SyncDecision = "none" | "upload" | "download" | "conflict";

// Undefined is an unknown baseline or missing remote row; null is a deletion.
export function decideSync(
  local: string | null,
  remote: string | null | undefined,
  baseline: string | null | undefined
): SyncDecision {
  if (baseline === undefined) {
    if (remote === undefined) return local === null ? "none" : "upload";
    if (local === remote) return "none";
    if (local === null && remote !== null) return "download";
    if (local === null) return "none";
    return "conflict";
  }
  if (remote === undefined) throw new Error("A previously synced cloud record is missing.");
  if (local === remote) return "none";
  if (local === baseline) return "download";
  if (remote === baseline) return "upload";
  return "conflict";
}

export function stableJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (typeof value !== "object") throw new Error("Sync data must contain only JSON values.");
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  return `{${Object.entries(value)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`)
    .join(",")}}`;
}
