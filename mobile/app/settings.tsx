import { useCallback, useState } from "react";
import { Text } from "react-native";
import { useFocusEffect } from "expo-router";

import { Button, Card, Field, Label, Page, Title } from "../components/CoachUI";
import DataSafetyCards from "../components/settings/DataSafetyCards";
import { ClockTimePicker, DurationPicker } from "../components/TimePickers";
import { ThemePreference, useAppTheme } from "../contexts/ThemeContext";
import { Fields, list, save } from "../repositories/records";
import { phases } from "../utils/timer";
import { syncDailySummaries } from "../utils/dailySummary";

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
  const {
    colors,
    preference,
    setThemePreference,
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

  const cycleTheme = async () => {
    const order: ThemePreference[] = ["system", "dark", "light"];
    const nextPreference = order[(order.indexOf(preference) + 1) % order.length];
    setThemeBusy(true);
    try {
      await setThemePreference(nextPreference);
      set("colorScheme", nextPreference);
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
      const nextValues: Fields = { ...values, colorScheme: preference };
      let warning = "";
      await save("settings", nextValues, "timer-defaults");
      try {
        await syncDailySummaries();
      } catch (cause) {
        nextValues.dailyReminder = "off";
        await save("settings", nextValues, "timer-defaults");
        warning = ` Daily reminder was not enabled: ${cause instanceof Error ? cause.message : String(cause)}`;
      }
      setValues(nextValues);
      setMessage(`Preferences saved.${warning}`);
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
          title={`Theme: ${preference === "system" ? "Follow device" : preference === "dark" ? "Dark" : "Light"}`}
          secondary
          disabled={!themeReady || themeBusy}
          onPress={() => void cycleTheme()}
        />
        {themeError !== "" && (
          <Label>Could not load appearance preferences: {themeError}</Label>
        )}
      </Card>

      <Card>
        <Label>Reminders</Label>
        <Button
          title={`Daily schedule summary: ${values.dailyReminder === "on" ? "On" : "Off"}`}
          secondary={values.dailyReminder !== "on"}
          onPress={() => set("dailyReminder", values.dailyReminder === "on" ? "off" : "on")}
        />
        {values.dailyReminder === "on" && (
          <ClockTimePicker
            label="Reminder time"
            value={values.dailyReminderTime || "07:00"}
            onChange={(value) => set("dailyReminderTime", value)}
          />
        )}
        <Button
          title="Save preferences"
          disabled={!ready || !themeReady || busy}
          onPress={() => void submit()}
        />
      </Card>

      <Card>
        <Label>Coaching profile</Label>
        <Field
          label="Your name (used in the dashboard greeting)"
          value={values.coachName ?? ""}
          onChange={(value) => set("coachName", value)}
        />
        <Button
          title="Save preferences"
          disabled={!ready || !themeReady || busy}
          onPress={() => void submit()}
        />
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

      <DataSafetyCards
        lastBackupAt={values.lastBackupAt}
        onBackedUp={(iso) => set("lastBackupAt", iso)}
        onMessage={setMessage}
        onWiped={() => {
          setValues({ rounds: "5", work: "180", rest: "60", sound: "on", vibration: "on" });
        }}
      />

      {message !== "" && (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {message}
        </Text>
      )}
    </Page>
  );
}
