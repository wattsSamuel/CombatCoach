import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { Entry, list } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Button, Field, Label } from "../CoachUI";
import { OptionPicker } from "../TimePickers";
import {
  CommunicationChannel,
  recordCommunication,
  sendCommunication,
  templateMessage,
} from "../../utils/communications";

export default function StudentCommunications({
  student,
  coachName,
  settings,
}: {
  student: Entry;
  coachName: string;
  settings: Record<string, string>;
}) {
  const { colors } = useAppTheme();
  const [channel, setChannel] = useState<CommunicationChannel>("share");
  const [purpose, setPurpose] = useState("confirmation");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void list("communications")
      .then(rows => setHistory(rows.filter(row => row.fields.studentId === student.id)))
      .catch(cause => setError(String(cause)));
  }, [student.id]);

  const templateFor = (nextPurpose: string) => {
    const template = nextPurpose === "change"
      ? settings.scheduleChangeTemplate
        ?? "Hi {{client}}, your session has moved to {{date}} at {{time}}. {{coach}}"
      : nextPurpose === "announcement"
        ? settings.classAnnouncementTemplate
          ?? "Hi {{client}}, an update for {{class}}. {{coach}}"
        : settings.bookingConfirmationTemplate
          ?? "Hi {{client}}, your session with {{coach}} is confirmed.";
    return templateMessage(template, {
      client: student.fields.name ?? "there",
      coach: coachName,
      date: "",
      time: "",
      class: "",
    });
  };

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const subject = purpose === "announcement" ? "Class update" : "Coaching session update";
      await sendCommunication(student, channel, subject, message);
      await recordCommunication(student, { subject, message, channel, purpose });
      setHistory(await list("communications").then(rows =>
        rows.filter(row => row.fields.studentId === student.id)
      ));
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Label>CLIENT COMMUNICATIONS</Label>
      <OptionPicker
        label="Message type"
        title="Choose message type"
        placeholder="Choose message type"
        value={purpose}
        options={[
          { label: "Session confirmation", value: "confirmation" },
          { label: "Schedule change", value: "change" },
          { label: "Class announcement", value: "announcement" },
        ]}
        onChange={value => {
          setPurpose(value);
          setMessage(templateFor(value));
        }}
      />
      <OptionPicker
        label="Channel"
        title="Choose communication channel"
        placeholder="Choose channel"
        value={channel}
        options={[
          { label: "Share sheet", value: "share" },
          { label: "WhatsApp", value: "whatsapp" },
          { label: "SMS", value: "sms" },
          { label: "Email", value: "email" },
        ]}
        onChange={value => setChannel(value as CommunicationChannel)}
      />
      <Field label="Message" multiline value={message} onChange={setMessage} />
      {!message && <Button title="Load template" secondary onPress={() => setMessage(templateFor(purpose))} />}
      <Button title="Open message" disabled={busy || !message.trim()} onPress={() => void send()} />
      {error ? <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{error}</Text> : null}
      {history.slice(0, 3).map(entry => (
        <Label key={entry.id}>
          {new Date(entry.fields.sentAt).toLocaleDateString()} · {entry.fields.channel} · {entry.fields.subject}
        </Label>
      ))}
    </View>
  );
}
