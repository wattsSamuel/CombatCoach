import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Text } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { useFocusEffect } from "expo-router";

import { Button, Card, Field, FormSection, Label, Page, Title } from "../components/CoachUI";
import DataSafetyCards from "../components/settings/DataSafetyCards";
import CloudSyncCard from "../components/settings/CloudSyncCard";
import TimerSoundSettings from "../components/settings/TimerSoundSettings";
import { ClockTimePicker, DurationPicker, OptionPicker } from "../components/TimePickers";
import { ThemePreference, useAppTheme } from "../contexts/ThemeContext";
import { Fields, list, save } from "../repositories/records";
import { phases } from "../utils/timer";
import { syncDailySummaries } from "../utils/dailySummary";
import { readTimerSoundSettings } from "../utils/timerSounds";
import { useTimer } from "../contexts/TimerContext";
import { useCloudSync } from "../contexts/cloudSyncState";
import { weekDays } from "../utils/schedulingPolicies";
import * as Calendar from "expo-calendar";
import { clearUserAiApiKey, readUserAiApiKey, saveUserAiApiKey } from "../services/aiCredentials";

export default function Settings() {
  const [values, setValues] = useState<Fields>({
    rounds: "5",
    work: "180",
    rest: "60",
    sound: "on",
    vibration: "on",
    currency: "GBP",
  });
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiCredentialBusy, setAiCredentialBusy] = useState(false);
  const [aiKeyStored, setAiKeyStored] = useState(false);
  const cloud = useCloudSync();
  const syncRevision = useRef(cloud?.revision ?? 0);
  const { setSound, setSoundSettings, setVibrate } = useTimer();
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

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void readUserAiApiKey()
        .then(key => {
          if (active) {
            setAiApiKey("");
            setAiKeyStored(key !== "");
          }
        })
        .catch(cause => active && setMessage(String(cause)));
      return () => {
        active = false;
      };
    }, [])
  );

  useEffect(() => {
    if (!cloud || cloud.revision === syncRevision.current) return;
    syncRevision.current = cloud.revision;
    void list("settings").then(rows => {
      const current = rows.find(row => row.id === "timer-defaults") ?? rows[0];
      setValues({
        rounds: "5", work: "180", rest: "60", sound: "on", vibration: "on", currency: "GBP",
        ...current?.fields,
      });
    }).catch(cause => setMessage(String(cause)));
  }, [cloud, cloud?.revision]);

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

  const chooseCalendar = async () => {
    setBusy(true);
    try {
      const permission = await Calendar.requestCalendarPermissions();
      if (permission.status !== "granted") throw new Error("Calendar access is required to select a destination.");
      const calendars = (await Calendar.getCalendars(Calendar.EntityTypes.EVENT))
        .filter(calendar => calendar.allowsModifications);
      if (calendars.length === 0) throw new Error("No writable calendars are available.");
      Alert.alert("Calendar destination", "Choose where Combat Coach creates linked events.", [
        ...calendars.slice(0, 8).map(calendar => ({
          text: calendar.title,
          onPress: () => {
            set("calendarId", calendar.id);
            set("calendarTitle", calendar.title);
            setMessage(`Calendar selected: ${calendar.title}. Save preferences to apply.`);
          },
        })),
        { text: "Cancel", style: "cancel" },
      ]);
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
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
      const timerSounds = readTimerSoundSettings(values);
      const nextValues: Fields = { ...values, colorScheme: preference };
      let warning = "";
      await save("settings", nextValues, "timer-defaults");
      setSoundSettings(timerSounds);
      setSound(nextValues.sound !== "off");
      setVibrate(nextValues.vibration !== "off");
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

  const toggleLock = async () => {
    setBusy(true);
    try {
      if (values.appLock === "on") {
        const nextValues = { ...values, appLock: "off" };
        await save("settings", nextValues, "timer-defaults");
        setValues(nextValues);
        setMessage("App lock turned off.");
        return;
      }
      if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) {
        setMessage("Set up a screen lock, fingerprint or face unlock in your device settings first.");
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: "Confirm to turn on app lock" });
      if (!result.success) return;
      const nextValues = { ...values, appLock: "on" };
      await save("settings", nextValues, "timer-defaults");
      setValues(nextValues);
      setMessage("App lock turned on. It applies after the app has been in the background for 30 seconds.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const saveAiCredential = async () => {
    setAiCredentialBusy(true);
    try {
      await saveUserAiApiKey(aiApiKey);
      setAiApiKey("");
      setAiKeyStored(true);
      setMessage("AI API key saved securely on this device.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setAiCredentialBusy(false);
    }
  };

  const removeAiCredential = async () => {
    setAiCredentialBusy(true);
    try {
      await clearUserAiApiKey();
      setAiApiKey("");
      setAiKeyStored(false);
      set("aiAssistEnabled", "false");
      setMessage("AI API key removed from this device.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setAiCredentialBusy(false);
    }
  };

  return (
    <Page footer={<Button title="Save preferences" disabled={!ready || !themeReady || busy} onPress={() => void submit()} />}>
      <Title>Settings</Title>

      <Card flat>
        <FormSection title="Appearance">
        <Button
          title={`Theme: ${preference === "system" ? "Follow device" : preference === "dark" ? "Dark" : "Light"}`}
          secondary
          disabled={!themeReady || themeBusy}
          onPress={() => void cycleTheme()}
        />
        {themeError !== "" && (
          <Label>Could not load appearance preferences: {themeError}</Label>
        )}
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Security" description="Protect client details when the app is left unattended.">
        <Label>Require fingerprint, face or your device passcode to open the app. Client details stay private.</Label>
        <Button
          title={`App lock: ${values.appLock === "on" ? "On" : "Off"}`}
          secondary={values.appLock !== "on"}
          disabled={!ready || busy}
          onPress={() => void toggleLock()}
        />
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Device calendar" description="Choose the calendar used for new linked sessions.">
          <Label>Destination: {values.calendarTitle || "Automatic (primary writable calendar)"}</Label>
          <Button title="Choose calendar" secondary disabled={busy} onPress={() => void chooseCalendar()} />
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Reminders" collapsedSummary={values.dailyReminder === "on" ? `Daily at ${values.dailyReminderTime || "07:00"}` : "Off"} defaultOpen={values.dailyReminder === "on"}>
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
        </FormSection>
      </Card>

      <Card flat>
        <FormSection
          title="Booking policies"
          description="Apply cancellation and notice rules to PT bookings and self-booking requests."
          collapsedSummary={`Cancel: ${values.cancellationNoticeHours || "24"}h · Notice: ${values.minimumBookingNoticeHours || "0"}h`}
          defaultOpen={false}
        >
          <Field
            label="Minimum booking notice (hours)"
            numeric
            value={values.minimumBookingNoticeHours ?? "0"}
            onChange={value => set("minimumBookingNoticeHours", value)}
          />
          <Field
            label="Cancellation notice (hours)"
            numeric
            value={values.cancellationNoticeHours ?? "24"}
            onChange={value => set("cancellationNoticeHours", value)}
          />
          <Field
            label="Late cancellation fee"
            decimal
            value={values.lateCancellationFee ?? "0"}
            onChange={value => set("lateCancellationFee", value)}
          />
          <Button
            title={`Restore package credit after on-time cancellation: ${values.restoreCreditOnTimeCancellation === "true" ? "On" : "Off"}`}
            secondary={values.restoreCreditOnTimeCancellation !== "true"}
            onPress={() => set("restoreCreditOnTimeCancellation", values.restoreCreditOnTimeCancellation === "true" ? "false" : "true")}
          />
        </FormSection>
      </Card>

      <Card flat>
        <FormSection
          title="Coach availability"
          description="Enforce working hours for staff-created and self-booked sessions."
          collapsedSummary={values.coachAvailabilityEnabled === "true" ? "Enabled" : "Off"}
          defaultOpen={values.coachAvailabilityEnabled === "true"}
        >
          <Button
            title={`Enforce availability: ${values.coachAvailabilityEnabled === "true" ? "On" : "Off"}`}
            secondary={values.coachAvailabilityEnabled !== "true"}
            onPress={() => set("coachAvailabilityEnabled", values.coachAvailabilityEnabled === "true" ? "false" : "true")}
          />
          <Field
            label="Public booking duration (minutes)"
            numeric
            value={values.publicBookingDurationMinutes ?? "60"}
            onChange={value => set("publicBookingDurationMinutes", value)}
          />
          <Field
            label="Public slot increment (minutes)"
            numeric
            value={values.publicBookingIncrementMinutes ?? "30"}
            onChange={value => set("publicBookingIncrementMinutes", value)}
          />
          <Field
            label="Public booking window (days)"
            numeric
            value={values.publicBookingWindowDays ?? "30"}
            onChange={value => set("publicBookingWindowDays", value)}
          />
          {weekDays.map((day, index) => {
            const enabled = values[`availability${index}Enabled`] !== "false";
            return (
              <Card key={day} flat>
                <Button
                  title={`${day}: ${enabled ? "Available" : "Unavailable"}`}
                  secondary={!enabled}
                  onPress={() => set(`availability${index}Enabled`, enabled ? "false" : "true")}
                />
                {enabled && (
                  <>
                    <ClockTimePicker
                      label={`${day} start`}
                      value={values[`availability${index}Start`] ?? "09:00"}
                      onChange={value => set(`availability${index}Start`, value)}
                    />
                    <ClockTimePicker
                      label={`${day} end`}
                      value={values[`availability${index}End`] ?? "17:00"}
                      onChange={value => set(`availability${index}End`, value)}
                    />
                  </>
                )}
              </Card>
            );
          })}
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Coaching profile">
        <Field
          label="Your name (used as the coach for all classes and PT sessions)"
          value={values.coachName ?? ""}
          onChange={(value) => set("coachName", value)}
        />
        <OptionPicker
          label="Currency"
          title="Select payment currency"
          placeholder="Select currency"
          value={values.currency ?? "GBP"}
          options={[
            { label: "British Pounds (£)", value: "GBP" },
            { label: "US Dollars ($)", value: "USD" },
            { label: "Euros (€)", value: "EUR" },
            { label: "Australian Dollars (AUD)", value: "AUD" },
            { label: "Canadian Dollars (CAD)", value: "CAD" },
          ]}
          onChange={(value) => set("currency", value)}
        />
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Payment follow-up" description="Choose where payment reminders open and customize the message.">
          <OptionPicker
            label="Payment reminder channel"
            title="Choose payment reminder channel"
            placeholder="Choose channel"
            value={values.paymentChannel ?? "share"}
            options={[
              { label: "Share sheet", value: "share" },
              { label: "SMS", value: "sms" },
              { label: "Email", value: "email" },
            ]}
            onChange={value => set("paymentChannel", value)}
          />
          <Field
            label="Payment reminder message"
            multiline
            value={values.paymentReminderTemplate ?? "Hi {{client}}, this is a reminder for your PT session on {{date}} at {{time}}. Amount due: {{amount}}. {{coach}}"}
            onChange={value => set("paymentReminderTemplate", value)}
          />
          <Label>Available placeholders: client, date, time, amount, coach.</Label>
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Communication templates" description="Placeholders: {{client}}, {{date}}, {{time}}, {{class}}, {{coach}}." defaultOpen={false}>
          <Field
            label="Booking confirmation"
            multiline
            value={values.bookingConfirmationTemplate ?? "Hi {{client}}, your session with {{coach}} is confirmed for {{date}} at {{time}}."}
            onChange={value => set("bookingConfirmationTemplate", value)}
          />
          <Field
            label="Schedule change"
            multiline
            value={values.scheduleChangeTemplate ?? "Hi {{client}}, your session has moved to {{date}} at {{time}}. {{coach}}"}
            onChange={value => set("scheduleChangeTemplate", value)}
          />
          <Field
            label="Class announcement"
            multiline
            value={values.classAnnouncementTemplate ?? "Hi {{client}}, an update for {{class}}. {{coach}}"}
            onChange={value => set("classAnnouncementTemplate", value)}
          />
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="AI coach assistant" description="Optional cloud-based drafting. Review every suggestion before use." collapsedSummary={values.aiAssistEnabled === "true" ? "Enabled" : "Off"} defaultOpen={false}>
          <Label>When enabled, class goals and progress summaries are sent to the configured assistant provider. Do not include medical, sensitive, or unnecessary client information.</Label>
          <Button
            title={`AI drafting: ${values.aiAssistEnabled === "true" ? "On" : "Off"}`}
            secondary={values.aiAssistEnabled !== "true"}
            disabled={values.aiAssistEnabled !== "true" && !aiKeyStored}
            onPress={() => set("aiAssistEnabled", values.aiAssistEnabled === "true" ? "false" : "true")}
          />
          <Field
            label={aiKeyStored ? "Replace OpenAI API key" : "Your OpenAI API key"}
            value={aiApiKey}
            secureTextEntry
            helper="Stored in the device secure keystore. It is never included in cloud sync or backups."
            onChange={setAiApiKey}
          />
          <Button
            title={aiKeyStored ? "Replace secure API key" : "Save secure API key"}
            secondary
            disabled={aiCredentialBusy || !aiApiKey.trim()}
            onPress={() => void saveAiCredential()}
          />
          {aiKeyStored && (
            <Button
              title="Remove AI API key"
              secondary
              disabled={aiCredentialBusy}
              onPress={() => void removeAiCredential()}
            />
          )}
        </FormSection>
      </Card>

      <Card flat>
        <FormSection title="Timer defaults" collapsedSummary={`${values.rounds} rounds · ${values.work}s work · ${values.rest}s rest`} defaultOpen={false}>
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
        <TimerSoundSettings values={values} set={set} onError={setMessage} />
        </FormSection>
      </Card>

      <CloudSyncCard />

      <DataSafetyCards
        lastBackupAt={values.lastBackupAt}
        onBackedUp={(iso) => set("lastBackupAt", iso)}
        onMessage={setMessage}
        onWiped={() => {
          setValues({ rounds: "5", work: "180", rest: "60", sound: "on", vibration: "on" });
        }}
        prepareForWipe={cloud?.prepareForWipe}
        finishWipe={cloud?.finishWipe}
      />

      {message !== "" && (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {message}
        </Text>
      )}
    </Page>
  );
}
