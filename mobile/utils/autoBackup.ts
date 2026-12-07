import * as FileSystem from "expo-file-system/legacy";

import { backupIsDue } from "./dates";
import { autoBackupName, backupsToPrune, latestBackupName } from "./backupFiles";
import { buildBackupJson, updateSettings } from "./exportBackup";
import { settings } from "../repositories/records";

const dir = () => `${FileSystem.documentDirectory}backups/`;

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(dir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir(), { intermediates: true });
}

// Writes a local backup file at most once a day and keeps only the newest few.
export async function runAutoBackup() {
  const now = new Date();
  const current = await settings();
  if (!backupIsDue(current.lastAutoBackupAt, now.getTime(), 1)) return;
  await ensureDir();
  await FileSystem.writeAsStringAsync(dir() + autoBackupName(now), await buildBackupJson());
  const names = await FileSystem.readDirectoryAsync(dir());
  for (const name of backupsToPrune(names)) {
    await FileSystem.deleteAsync(dir() + name, { idempotent: true });
  }
  await updateSettings({ lastAutoBackupAt: now.toISOString() });
}

export async function deleteAutoBackups() {
  await FileSystem.deleteAsync(dir(), { idempotent: true });
}

export async function readLatestAutoBackup() {
  await ensureDir();
  const name = latestBackupName(await FileSystem.readDirectoryAsync(dir()));
  if (!name) return undefined;
  return { name, contents: await FileSystem.readAsStringAsync(dir() + name) };
}
