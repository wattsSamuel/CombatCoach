import { useCallback, useState } from "react";
import { Alert, Share, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Notifications from "expo-notifications";
import { useFocusEffect } from "expo-router";

import { Button, Card, Label, Title } from "../CoachUI";
import { clearAllData } from "../../repositories/backupRepository";
import { deleteAutoBackups, readLatestAutoBackup } from "../../utils/autoBackup";
import { deleteAllAttachments } from "../../utils/attachmentFiles";
import {
  BackupRestorePreview,
  previewBackupRestore,
  restoreBackup,
} from "../../utils/backupRestore";
import { clearErrorLog, formatErrorLog, readErrorLog } from "../../utils/errorLog";
import { shareBackup } from "../../utils/exportBackup";
import { clearDeviceBackupKey, deviceBackupPassword, decryptBackup, isEncryptedBackup } from "../../utils/encryptedBackup";
import { clearUserAiApiKey } from "../../services/aiCredentials";

export default function DataSafetyCards({
  lastBackupAt,
  onBackedUp,
  onMessage,
  onWiped,
  prepareForWipe,
  finishWipe,
}: {
  lastBackupAt?: string;
  onBackedUp: (iso: string) => void;
  onMessage: (message: string) => void;
  onWiped: () => void;
  prepareForWipe?: () => Promise<void>;
  finishWipe?: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [errorCount, setErrorCount] = useState(0);
  const [pendingBackup, setPendingBackup] = useState<string>();
  const [backupPreview, setBackupPreview] = useState<BackupRestorePreview>();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void readErrorLog().then((entries) => {
        if (active) setErrorCount(entries.length);
      });
      return () => {
        active = false;
      };
    }, [])
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    onMessage("");
    try {
      await action();
    } catch (cause) {
      onMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const review = async (contents: string) => {
    const readable = isEncryptedBackup(contents)
      ? await decryptBackup(contents, await deviceBackupPassword())
      : contents;
    setBackupPreview(await previewBackupRestore(readable));
    setPendingBackup(readable);
  };

  const importData = () =>
    run(async () => {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 25 * 1024 * 1024) {
        throw new Error("Backup files must be smaller than 25 MB.");
      }
      await review(
        asset.file ? await asset.file.text() : await FileSystem.readAsStringAsync(asset.uri)
      );
    });

  const restoreLatestAuto = () =>
    run(async () => {
      const latest = await readLatestAutoBackup();
      if (!latest) {
        onMessage("No automatic backup exists yet. One is made daily when the app opens.");
        return;
      }
      await review(latest.contents);
      onMessage(`Reviewing ${latest.name}.`);
    });

  const confirmImport = () =>
    run(async () => {
      if (!pendingBackup) return;
      const result = await restoreBackup(pendingBackup);
      onMessage(
        `Merged ${result.comboCount} combos and ${result.recordCount} records.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""}`
      );
      setPendingBackup(undefined);
      setBackupPreview(undefined);
    });

  const exportData = () =>
    run(async () => {
      const saved = await shareBackup();
      if (saved) {
        onBackedUp(saved);
        onMessage("Backup shared.");
      }
    });

  const shareLog = () =>
    run(async () => {
      await Share.share({ message: formatErrorLog(await readErrorLog()), title: "Coach Tracker error log" });
    });

  const clearLog = () =>
    run(async () => {
      await clearErrorLog();
      setErrorCount(0);
    });

  const wipe = () =>
    run(async () => {
      await prepareForWipe?.();
      try {
        await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
        await clearAllData();
        await deleteAutoBackups().catch(() => undefined);
        await deleteAllAttachments().catch(() => undefined);
        await clearErrorLog();
        await clearDeviceBackupKey();
        await clearUserAiApiKey();
        setPendingBackup(undefined);
        setBackupPreview(undefined);
        setErrorCount(0);
        onWiped();
        onMessage("All data was deleted from this device.");
      } finally {
        await finishWipe?.();
      }
    });

  const confirmWipe = () =>
    Alert.alert(
      "Delete all data?",
      "This permanently removes every student, booking, class, drill, combo and automatic backup from this device. Unsynced changes will be lost. Cloud records are not deleted. Share a backup first if you may need it.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete everything", style: "destructive", onPress: () => void wipe() },
      ]
    );

  return (
    <>
      <Card>
        <Label>Data export and restore</Label>
        <Label>
          Exports include student and coaching information, so store the file somewhere private.
          Imports update matching IDs and keep local records not included in the backup.
        </Label>
        <Label>
          Photos and videos stay on this device and are not included in JSON backups. Restoring on a new phone
          brings back the records but not the media.
        </Label>
        <Label>
          Last backup: {lastBackupAt ? new Date(lastBackupAt).toLocaleString() : "never"}
        </Label>
        <Label>
          Save the shared file to Files, Drive or iCloud so a lost phone does not mean lost data.
        </Label>
        <Button title="Share JSON export" disabled={busy} onPress={() => void exportData()} />
        <Button title="Import JSON backup" secondary disabled={busy} onPress={() => void importData()} />
        <Button
          title="Restore from latest automatic backup"
          secondary
          disabled={busy}
          onPress={() => void restoreLatestAuto()}
        />
      </Card>

      <Card>
        <Label>Diagnostics</Label>
        <Label>
          Errors are logged on this device only ({errorCount} recorded). Share the log if you need help.
        </Label>
        <Button title="Share error log" secondary disabled={busy || errorCount === 0} onPress={() => void shareLog()} />
        <Button title="Clear error log" secondary disabled={busy || errorCount === 0} onPress={() => void clearLog()} />
      </Card>

      <Card>
        <Label>Privacy</Label>
        <Label>Remove this device&apos;s data and disconnect sync. Cloud records are not deleted.</Label>
        <Button title="Delete all data" secondary disabled={busy} onPress={confirmWipe} />
      </Card>

      {backupPreview && (
        <Card>
          <Title>Review backup before merging</Title>
          <Label>Integrity check passed: this backup has a valid Combat Coach structure.</Label>
          <Label>
            Combinations: {backupPreview.comboCount} total · {backupPreview.newCombos} new ·{" "}
            {backupPreview.updatedCombos} updates
          </Label>
          <Label>Records: {backupPreview.recordCount} total</Label>
          {backupPreview.records.map((record) => (
            <Label key={record.kind}>
              {record.kind.replace("-", " ")}: {record.newCount} new · {record.updatedCount} updates
            </Label>
          ))}
          <Label>
            Matching IDs will be updated. Local records not present in the backup will be kept.
          </Label>
          <View style={{ gap: 8 }}>
            <Button
              title={busy ? "Merging backup…" : "Confirm merge"}
              disabled={busy}
              onPress={() => void confirmImport()}
            />
            <Button
              title="Cancel import"
              secondary
              disabled={busy}
              onPress={() => {
                setPendingBackup(undefined);
                setBackupPreview(undefined);
              }}
            />
          </View>
        </Card>
      )}
    </>
  );
}
