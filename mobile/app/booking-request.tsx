import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { Button, Card, Field, FormSection, Label, Page, Title } from "../components/CoachUI";
import { ClockTimePicker, DatePicker, DurationPicker } from "../components/TimePickers";
import { useAppTheme } from "../contexts/ThemeContext";
import { Fields, list, save } from "../repositories/records";
import { findBookingClassConflict, findBookingConflict } from "../utils/bookingSchedule";
import { loadCoachSettings, validateAvailability } from "../utils/schedulingPolicies";
import { startTimestamp, toDateKey } from "../utils/dates";
import { listPublicSlots, PublicSlot, requestPublicSlot } from "../services/publicBooking";

function localDateKey(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayHeading(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function PublicBookingForm({ token }: { token: string }) {
  const { colors } = useAppTheme();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [slots, setSlots] = useState<PublicSlot[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const groupedSlots = useMemo(() => {
    const grouped = new Map<string, PublicSlot[]>();
    for (const slot of slots) {
      const key = localDateKey(slot.starts_at);
      grouped.set(key, [...(grouped.get(key) ?? []), slot]);
    }
    return [...grouped.entries()];
  }, [slots]);

  const loadSlots = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const next = await listPublicSlots(token);
      setSlots(next);
      if (next[0]) {
        setSelectedDay(current => current || localDateKey(next[0].starts_at));
      }
    } catch (cause) {
      setSlots([]);
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadSlots());
  }, [loadSlots]);

  const selected = slots.find(slot => slot.id === selectedSlot);
  const coachName = slots[0]?.coach || "your coach";
  const submit = async () => {
    setError("");
    if (!selectedSlot) {
      setError("Choose an available session time.");
      return;
    }
    if (!name.trim()) {
      setError("Enter your name.");
      return;
    }
    if (!contact.trim()) {
      setError("Enter an email address or phone number.");
      return;
    }
    if (!consent) {
      setError("Confirm that your coach may contact you about this request.");
      return;
    }
    setSubmitting(true);
    try {
      await requestPublicSlot(token, selectedSlot, name.trim(), contact.trim(), notes.trim());
      setSubmitted(true);
    } catch (cause) {
      setError(String(cause));
      await loadSlots();
      setSelectedSlot("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.publicPage, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.publicContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.publicShell}>
        <View style={styles.hero}>
          <Text style={[styles.brand, { color: colors.primary }]}>COMBAT COACH</Text>
          <Text style={[styles.heroTitle, { color: colors.text }]}>Book a coaching session</Text>
          <Text style={[styles.heroSubtitle, { color: colors.secondaryText }]}>
            Choose an available time with {coachName}. Your coach will review and confirm the request.
          </Text>
        </View>

        {!token ? (
          <View style={[styles.messageCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.messageTitle, { color: colors.text }]}>Booking link required</Text>
            <Text style={[styles.messageText, { color: colors.secondaryText }]}>
              Ask your coach to send you their current personal booking link.
            </Text>
          </View>
        ) : submitted ? (
          <View style={[styles.messageCard, styles.successCard, { backgroundColor: colors.card, borderColor: colors.success }]}>
            <Text style={[styles.messageTitle, { color: colors.success }]}>Request sent</Text>
            <Text style={[styles.messageText, { color: colors.text }]}>
              {selected
                ? `${dayHeading(selected.starts_at)} at ${timeLabel(selected.starts_at)} has been requested.`
                : "Your requested time was sent."}
            </Text>
            <Text style={[styles.messageText, { color: colors.secondaryText }]}>
              This is not a confirmed booking. Your coach will contact you using the details provided.
            </Text>
          </View>
        ) : (
          <>
            <View style={[styles.publicCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.stepHeading}>
                <View style={[styles.stepNumber, { backgroundColor: colors.primary }]}>
                  <Text style={styles.stepNumberText}>1</Text>
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Choose a time</Text>
              </View>

              {loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={{ color: colors.secondaryText }}>Loading available times…</Text>
                </View>
              ) : groupedSlots.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={[styles.messageTitle, { color: colors.text }]}>No times available</Text>
                  <Text style={{ color: colors.secondaryText, textAlign: "center" }}>
                    Your coach has no currently published appointments. Try again later or contact them directly.
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => void loadSlots()}
                    style={[styles.retryButton, { borderColor: colors.border }]}
                  >
                    <Text style={{ color: colors.text, fontWeight: "700" }}>Refresh availability</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.dayPills}>
                    {groupedSlots.map(([day, daySlots]) => (
                      <TouchableOpacity
                        key={day}
                        accessibilityRole="button"
                        accessibilityState={{ selected: selectedDay === day }}
                        onPress={() => {
                          setSelectedDay(day);
                          setSelectedSlot("");
                        }}
                        style={[
                          styles.dayPill,
                          {
                            backgroundColor: selectedDay === day ? colors.primary : colors.secondaryButton,
                            borderColor: selectedDay === day ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ color: selectedDay === day ? "#FFFFFF" : colors.text, fontWeight: "800" }}>
                          {new Date(day + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" })}
                        </Text>
                        <Text style={{ color: selectedDay === day ? "#FFFFFF" : colors.secondaryText }}>
                          {new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.slotGrid}>
                    {(groupedSlots.find(([day]) => day === selectedDay)?.[1] ?? []).map(slot => {
                      const isSelected = selectedSlot === slot.id;
                      const duration = Math.round(
                        (new Date(slot.ends_at).getTime() - new Date(slot.starts_at).getTime()) / 60_000
                      );
                      return (
                        <TouchableOpacity
                          key={slot.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          accessibilityLabel={`${timeLabel(slot.starts_at)}, ${duration} minutes`}
                          onPress={() => setSelectedSlot(slot.id)}
                          style={[
                            styles.slot,
                            {
                              backgroundColor: isSelected ? colors.primary : colors.input,
                              borderColor: isSelected ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text style={{ color: isSelected ? "#FFFFFF" : colors.text, fontWeight: "900", fontSize: 16 }}>
                            {timeLabel(slot.starts_at)}
                          </Text>
                          <Text style={{ color: isSelected ? "#FFFFFF" : colors.secondaryText, fontSize: 12 }}>
                            {duration} min
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </View>

            <View style={[styles.publicCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.stepHeading}>
                <View style={[styles.stepNumber, { backgroundColor: colors.primary }]}>
                  <Text style={styles.stepNumberText}>2</Text>
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Your details</Text>
              </View>
              {selected && (
                <View style={[styles.selection, { backgroundColor: colors.input, borderColor: colors.border }]}>
                  <Text style={{ color: colors.secondaryText, fontSize: 12 }}>SELECTED SESSION</Text>
                  <Text style={{ color: colors.text, fontWeight: "800" }}>
                    {dayHeading(selected.starts_at)} at {timeLabel(selected.starts_at)}
                  </Text>
                </View>
              )}
              <Field label="Your name" required value={name} onChange={setName} />
              <Field
                label="Email or mobile number"
                required
                helper="Your coach will use this only to respond to your booking request."
                value={contact}
                onChange={setContact}
              />
              <Field label="Training goals or notes" multiline value={notes} onChange={setNotes} />
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}
                onPress={() => setConsent(current => !current)}
                style={styles.consent}
              >
                <View style={[
                  styles.checkbox,
                  {
                    borderColor: consent ? colors.primary : colors.border,
                    backgroundColor: consent ? colors.primary : colors.input,
                  },
                ]}>
                  {consent && <Text style={{ color: "#FFFFFF", fontWeight: "900" }}>✓</Text>}
                </View>
                <Text style={{ color: colors.secondaryText, flex: 1, lineHeight: 20 }}>
                  I agree that {coachName} may use these details to respond to and arrange this booking request.
                </Text>
              </TouchableOpacity>
              <Button
                title={submitting ? "Sending request…" : "Send booking request"}
                disabled={submitting || loading || groupedSlots.length === 0}
                accessibilityState={{ busy: submitting }}
                onPress={() => void submit()}
              />
            </View>
          </>
        )}

        {error !== "" && (
          <Text accessibilityRole="alert" style={[styles.publicError, { color: colors.accentText, backgroundColor: colors.card }]}>
            {error}
          </Text>
        )}
        <Text style={[styles.publicFooter, { color: colors.secondaryText }]}>
          Powered by Combat Coach · Requests are reviewed by your coach before confirmation.
        </Text>
      </View>
    </ScrollView>
  );
}

function LocalBookingForm() {
  const { colors } = useAppTheme();
  const [fields, setFields] = useState<Fields>({
    client: "",
    date: toDateKey(new Date()),
    time: "09:00",
    duration: "60",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void loadCoachSettings().then(settings => {
      if (settings.defaultBookingStartTime) {
        setFields(current => ({ ...current, time: settings.defaultBookingStartTime }));
      }
    });
  }, []);

  const set = (key: string, value: string) => setFields(current => ({ ...current, [key]: value }));
  const submit = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!fields.client.trim()) throw new Error("Enter a client name.");
      const [settings, bookings, classes, availabilityWindows] = await Promise.all([
        loadCoachSettings(),
        list("bookings"),
        list("classes"),
        list("pt-availability"),
      ]);
      const start = startTimestamp(fields.date, fields.time);
      if (start === undefined) throw new Error("Enter a valid date and time.");
      if (start <= Date.now()) throw new Error("Choose a future session time.");
      const endTimestamp = start + Number(fields.duration) * 60_000;
      const availability = validateAvailability(
        fields.date,
        fields.time,
        new Date(endTimestamp).toTimeString().slice(0, 5),
        settings,
        Date.now(),
        availabilityWindows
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
    <Page footer={<Button title={busy ? "Saving request…" : "Create request"} disabled={busy} onPress={() => void submit()} />}>
      <Title>Booking request preview</Title>
      <Card flat>
        <Label>This local preview creates a request inside the coach app. Public links use the web form.</Label>
        <FormSection title="Session request">
          <Field label="Client name" value={fields.client} onChange={value => set("client", value)} />
          <Field label="Email or phone number" value={fields.contact ?? ""} onChange={value => set("contact", value)} />
          <DatePicker label="Preferred date" value={fields.date} onChange={value => set("date", value)} />
          <ClockTimePicker label="Preferred time" value={fields.time} onChange={value => set("time", value)} />
          <DurationPicker
            label="Session length"
            valueSeconds={Number(fields.duration) * 60}
            minSeconds={30 * 60}
            maxSeconds={180 * 60}
            onChange={seconds => set("duration", String(Math.round(seconds / 60)))}
          />
          <Field label="Notes or training focus" multiline value={fields.notes} onChange={value => set("notes", value)} />
        </FormSection>
      </Card>
      <Button title="Back to schedule" secondary onPress={() => router.push("/bookings")} />
      {message !== "" && <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{message}</Text>}
    </Page>
  );
}

export default function BookingRequest() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  return Platform.OS === "web" ? <PublicBookingForm token={token} /> : <LocalBookingForm />;
}

const styles = StyleSheet.create({
  publicPage: { flex: 1 },
  publicContent: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 20 },
  publicShell: { width: "100%", maxWidth: 840, gap: 24 },
  hero: { alignItems: "center", gap: 10, paddingHorizontal: 12 },
  brand: { fontSize: 13, fontWeight: "900", letterSpacing: 2 },
  heroTitle: { fontSize: 38, lineHeight: 45, fontWeight: "900", textAlign: "center" },
  heroSubtitle: { maxWidth: 600, fontSize: 17, lineHeight: 25, textAlign: "center" },
  publicCard: { borderWidth: 1, borderRadius: 18, padding: 22, gap: 18 },
  stepHeading: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepNumber: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "#FFFFFF", fontWeight: "900" },
  cardTitle: { fontSize: 21, fontWeight: "900" },
  dayPills: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  dayPill: { minWidth: 82, minHeight: 58, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", padding: 10, gap: 2 },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  slot: { minWidth: 120, minHeight: 62, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, gap: 3 },
  selection: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 3 },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 },
  checkbox: { width: 24, height: 24, borderWidth: 2, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  loading: { minHeight: 130, alignItems: "center", justifyContent: "center", gap: 12 },
  empty: { minHeight: 130, alignItems: "center", justifyContent: "center", gap: 14 },
  retryButton: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
  messageCard: { borderWidth: 1, borderRadius: 18, padding: 28, alignItems: "center", gap: 10 },
  successCard: { borderWidth: 2 },
  messageTitle: { fontSize: 24, fontWeight: "900", textAlign: "center" },
  messageText: { fontSize: 16, lineHeight: 24, textAlign: "center" },
  publicError: { borderRadius: 12, padding: 16, fontSize: 15, fontWeight: "700", textAlign: "center" },
  publicFooter: { fontSize: 12, lineHeight: 18, textAlign: "center", paddingHorizontal: 20 },
});
