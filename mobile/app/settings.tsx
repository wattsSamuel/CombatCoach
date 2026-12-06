import { useCallback, useState } from "react";
import { Share, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useFocusEffect } from "expo-router";

import { Button, Card, Field, Label, Page, Title } from "../components/CoachUI";
import { DurationPicker } from "../components/TimePickers";
import { useAppTheme } from "../contexts/ThemeContext";
import { Fields, Kind, list, save } from "../repositories/records";
import { getCombos } from "../repositories/comboRepository";
import {
  BackupRestorePreview,
  previewBackupRestore,
  restoreBackup,
} from "../utils/backupRestore";
import { phases } from "../utils/timer";

export default function Settings() {
  const [values, setValues] = useState<Fields>({
    rounds: "5",
    work: "180",
    rest: "60",
    sound: "on",
    vibration: "on",
  });
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<string>();
  const [backupPreview, setBackupPreview] = useState<BackupRestorePreview>();
  const {
    colors,
    colorScheme,
    setColorScheme,
    ready: themeReady,
    error: themeError,
  } = useAppTheme();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void list("settings")
        .then((rows) => {
          if (active) {
            const timerSettings =
              rows.find((row) => row.id === "timer-defaults") ?? rows[0];
            setValues((current) => ({
              ...current,
              ...timerSettings?.fields,
            }));
            setReady(true);
          }
        })
        .catch((cause) => {
          if (active) setMessage(String(cause));
        });
      return () => {
        active = false;
      };
    }, [])
  );

  const set = (key: string, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const toggleLightMode = async () => {
    const nextScheme = colorScheme === "light" ? "dark" : "light";
    setThemeBusy(true);
    try {
      await setColorScheme(nextScheme);
      set("colorScheme", nextScheme);
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setThemeBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      phases({
        rounds: Number(values.rounds),
        work: Number(values.work),
        rest: Number(values.rest),
      });
      await save("settings", { ...values, colorScheme }, "timer-defaults");
      setMessage("Preferences saved.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const importData = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 25 * 1024 * 1024) {
        throw new Error("Backup files must be smaller than 25 MB.");
      }
      const contents = asset.file
        ? await asset.file.text()
        : await FileSystem.readAsStringAsync(asset.uri);
      const preview = await previewBackupRestore(contents);
      setPendingBackup(contents);
      setBackupPreview(preview);
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!pendingBackup) return;
    setBusy(true);
    try {
      const result = await restoreBackup(pendingBackup);
      setMessage(
        `Merged ${result.comboCount} combos and ${result.recordCount} records.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""}`
      );
      setPendingBackup(undefined);
      setBackupPreview(undefined);
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const exportData = async () => {
    setBusy(true);
    try {
      const kinds: Kind[] = [
        "students",
        "coaches",
        "classes",
        "class-templates",
        "journal",
        "history",
        "settings",
        "bookings",
        "timer-presets",
      ];
      const records = Object.fromEntries(
        await Promise.all(
          kinds.map(async (kind) => [kind, await list(kind)] as const)
        )
      );
      await Share.share({
        message: JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            combos: await getCombos(),
            records,
          },
          null,
          2
        ),
        title: "Coach Tracker export",
      });
      setMessage("Export prepared.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <Title>Settings</Title>

      <Card>
        <Label>Appearance</Label>
        <Button
          title={`Light mode: ${colorScheme === "light" ? "On" : "Off"}`}
          secondary={colorScheme !== "light"}
          disabled={!themeReady || themeBusy}
          onPress={() => void toggleLightMode()}
        />
        {themeError !== "" && (
          <Label>Could not load appearance preferences: {themeError}</Label>
        )}
      </Card>

      <Card>
        <Label>Timer defaults</Label>
        <Field
          label="Rounds"
          numeric
          value={values.rounds}
          onChange={(value) => set("rounds", value)}
        />
        <DurationPicker
          label="Round duration"
          minSeconds={1}
          valueSeconds={Number(values.work)}
          onChange={(seconds) => set("work", String(seconds))}
        />
        <DurationPicker
          label="Rest duration"
          valueSeconds={Number(values.rest)}
          onChange={(seconds) => set("rest", String(seconds))}
        />
        <Button
          title={`Sound: ${values.sound}`}
          secondary
          onPress={() => set("sound", values.sound === "on" ? "off" : "on")}
        />
        <Button
          title={`Vibration: ${values.vibration}`}
          secondary
          onPress={() =>
            set("vibration", values.vibration === "on" ? "off" : "on")
          }
        />
        <Button
          title="Save preferences"
          disabled={!ready || !themeReady || busy}
          onPress={() => void submit()}
        />
      </Card>

      <Card>
        <Label>Data export and restore</Label>
        <Label>
          Exports include student and coaching information. Imports update
          matching IDs and keep local records not included in the backup.
        </Label>
        <Button
          title="Share JSON export"
          disabled={busy}
          onPress={() => void exportData()}
        />
        <Button
          title="Import JSON backup"
          secondary
          disabled={busy}
          onPress={() => void importData()}
        />
      </Card>

      {backupPreview && (
        <Card>
          <Title>Review backup before merging</Title>
          <Label>
            Combinations: {backupPreview.comboCount} total ·{" "}
            {backupPreview.newCombos} new · {backupPreview.updatedCombos} updates
          </Label>
          <Label>Records: {backupPreview.recordCount} total</Label>
          {backupPreview.records.map((record) => (
            <Label key={record.kind}>
              {record.kind.replace("-", " ")}: {record.newCount} new ·{" "}
              {record.updatedCount} updates
            </Label>
          ))}
          <Label>
            Matching IDs will be updated. Local records not present in the
            backup will be kept.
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

      {message !== "" && (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {message}
        </Text>
      )}
    </Page>
  );
}
