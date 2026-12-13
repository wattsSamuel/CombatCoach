import { Share } from "react-native";

import { getCombos, getCustomTechniques } from "../repositories/comboRepository";
import { list, save } from "../repositories/records";
import { DATA_VERSION } from "./migrations";
import { backupKinds } from "./recordKinds";

const SETTINGS_ID = "timer-defaults";

export async function buildBackupJson() {
  const records = Object.fromEntries(
    await Promise.all(backupKinds.map(async (kind) => [kind, await list(kind)] as const))
  );
  return JSON.stringify(
    {
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      combos: await getCombos(),
      customTechniques: await getCustomTechniques(),
      records,
    },
    null,
    2
  );
}

export async function updateSettings(changes: Record<string, string>) {
  const existing = (await list("settings")).find((row) => row.id === SETTINGS_ID);
  await save("settings", { ...existing?.fields, ...changes }, SETTINGS_ID);
}

// Opens the share sheet with a full JSON backup and records the time when it was not dismissed.
export async function shareBackup() {
  const result = await Share.share({
    message: await buildBackupJson(),
    title: "Coach Tracker export",
  });
  if (result.action === Share.dismissedAction) return undefined;

  const lastBackupAt = new Date().toISOString();
  await updateSettings({ lastBackupAt });
  return lastBackupAt;
}
