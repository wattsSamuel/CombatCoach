import { useEffect, useState } from "react";
import { Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { Button, Card, Field, FormSection, Label, Page, Title } from "../components/CoachUI";
import { ClockTimePicker, DatePicker, DurationPicker } from "../components/TimePickers";
import { useAppTheme } from "../contexts/ThemeContext";
import { Fields, list, save } from "../repositories/records";
import { findBookingClassConflict, findBookingConflict } from "../utils/bookingSchedule";
import { loadCoachSettings, validateAvailability } from "../utils/schedulingPolicies";
import { startTimestamp, toDateKey } from "../utils/dates";
import { listPublicSlots, PublicSlot, requestPublicSlot } from "../services/publicBooking";

export default function BookingRequest() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const [fields, setFields] = useState<Fields>({
    client: "",
    date: toDateKey(new Date()),
    time: "09:00",
    duration: "60",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [slots, setSlots] = useState<PublicSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");

  useEffect(() => {
    if (token) {
      void listPublicSlots(token)
        .then(rows => {
          setSlots(rows);
          setMessage(rows.length ? "" : "No public booking times are available.");
        })
        .catch(cause => setMessage(String(cause)));
      return;
    }
    void loadCoachSettings().then(settings => {
      if (settings.defaultBookingStartTime) {
        setFields(current => ({ ...current, time: settings.defaultBookingStartTime }));
      }
    });
  }, [token]);

  const set = (key: string, value: string) => setFields(current => ({ ...current, [key]: value }));
  const submit = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!fields.client.trim()) throw new Error("Enter your name.");
      if (token) {
        if (!selectedSlot) throw new Error("Choose an available time.");
        if (!fields.contact?.trim()) throw new Error("Enter an email address or phone number.");
        await requestPublicSlot(token, selectedSlot, fields.client, fields.contact, fields.notes);
        setMessage("Request sent. Your coach will confirm the session.");
        return;
      }
      const [settings, bookings, classes] = await Promise.all([
        loadCoachSettings(),
        list("bookings"),
        list("classes"),
      ]);
      const start = startTimestamp(fields.date, fields.time);
      if (start === undefined) throw new Error("Enter a valid date and time.");
      if (start <= Date.now()) throw new Error("Choose a future session time.");
      const endTimestamp = start + Number(fields.duration) * 60_000;
      const availability = validateAvailability(
        fields.date,
        fields.time,
        new Date(endTimestamp).toTimeString().slice(0, 5),
        settings
      );
      if (availability) throw new Error(availability);
      const candidate = { id: "request-draft", fields: { ...fields, status: "Pending" } };
      if (findBookingConflict(bookings, [candidate])) throw new Error("That time is no longer available.");
      if (findBookingClassConflict(classes, [candidate])) throw new Error("That time is no longer available.");
      await save("booking-requests", { ...fields, status: "Pending" });
      setMessage("Request sent. Your coach will confirm the session.");
    } catch (cause) {
      setMessage(String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page footer={<Button title={busy ? "Sending request…" : "Request session"} disabled={busy} onPress={() => void submit()} />}>
      <Title>Request a session</Title>
      <Card flat>
        <Label>Choose a time within your coach&apos;s availability. This request is not confirmed until approved.</Label>
        <FormSection title="Session request">
          <Field label="Your name" value={fields.client} onChange={value => set("client", value)} />
          <Field label="Email or phone number" value={fields.contact ?? ""} onChange={value => set("contact", value)} />
          {token && slots.map(slot => (
            <Button
              key={slot.id}
              title={`${new Date(slot.starts_at).toLocaleString()} · ${slot.coach}`}
              secondary={selectedSlot !== slot.id}
              onPress={() => setSelectedSlot(slot.id)}
            />
          ))}
          {!token && (
            <>
          <DatePicker label="Preferred date" value={fields.date} onChange={value => set("date", value)} />
          <ClockTimePicker label="Preferred time" value={fields.time} onChange={value => set("time", value)} />
          <DurationPicker
            label="Session length"
            valueSeconds={Number(fields.duration) * 60}
            minSeconds={30 * 60}
            maxSeconds={180 * 60}
            onChange={seconds => set("duration", String(Math.round(seconds / 60)))}
          />
            </>
          )}
          <Field label="Notes or training focus" multiline value={fields.notes} onChange={value => set("notes", value)} />
        </FormSection>
      </Card>
      <Button title="Back to schedule" secondary onPress={() => router.push("/bookings")} />
      {message !== "" && <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{message}</Text>}
    </Page>
  );
}
