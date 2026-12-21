import { Text, View } from "react-native";
import { useState } from "react";

import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Button, Label } from "../CoachUI";
import { coachAssistant } from "../../services/coachAssistant";

export default function StudentProgress({
  studentId,
  studentName,
  records,
  goal,
}: {
  studentId: string;
  studentName?: string;
  records: Entry[];
  goal?: string;
}) {
  const { colors } = useAppTheme();
  const matching = records
    .filter(record =>
      record.fields.student === studentId ||
      (!record.fields.student && record.fields.studentName === studentName)
    )
    .sort((left, right) => (right.fields.date ?? "").localeCompare(left.fields.date ?? ""));
  const rated = matching
    .map(record => ({ rating: Number(record.fields.rating), skill: record.fields.skill ?? "General" }))
    .filter(item => Number.isFinite(item.rating) && item.rating >= 1 && item.rating <= 5);
  const latest = rated.slice(0, 6);
  const average = latest.length
    ? latest.reduce((sum, item) => sum + item.rating, 0) / latest.length
    : undefined;
  const trend = latest.length >= 2
    ? latest[0].rating - latest[latest.length - 1].rating
    : 0;
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Label>PROGRESS DASHBOARD</Label>
      {average !== undefined && <Label>Recent average: {average.toFixed(1)} / 5</Label>}
      {goal && <Label>Goal: {goal}</Label>}
      {latest.length >= 2 && (
        <Label>
          Trend: {trend > 0 ? "Improving" : trend < 0 ? "Needs attention" : "Steady"} ({trend > 0 ? "+" : ""}{trend.toFixed(0)})
        </Label>
      )}
      <Button
        title={busy ? "Drafting summary…" : "AI testing preview · Draft summary"}
        secondary
        disabled={busy || matching.length === 0}
        onPress={() => {
          setBusy(true);
          setError("");
          void coachAssistant({
            type: "progress-summary",
            studentName: studentName ?? "Student",
            goals: goal,
            ratings: matching.map(record => `${record.fields.skill || "General"}: ${record.fields.rating || "not rated"}`),
            notes: matching.map(record => record.fields.notes ?? "").filter(Boolean),
          }).then(result => setSummary(result.summary ?? ""))
            .catch(cause => setError(String(cause)))
            .finally(() => setBusy(false));
        }}
      />
      {error ? <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{error}</Text> : null}
      {summary ? <Text style={{ color: colors.text }}>{summary}</Text> : null}
      {latest.length > 0 && (
        <View style={{ gap: 8 }}>
          {latest.map((item, index) => (
            <View key={`${item.skill}-${index}`} style={{ gap: 4 }}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>{item.skill}</Text>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.input, overflow: "hidden" }}>
                <View style={{ width: `${item.rating * 20}%`, height: 10, backgroundColor: colors.primary }} />
              </View>
            </View>
          ))}
        </View>
      )}
      {matching.length === 0 ? (
        <Label>No progress reviews recorded yet.</Label>
      ) : (
        matching.slice(0, 3).map(record => (
          <View key={record.id}>
            <Label>{record.fields.date} · {record.fields.skill || "Progress"} · {record.fields.rating}/5</Label>
            {record.fields.notes ? <Text style={{ color: colors.secondaryText }}>{record.fields.notes}</Text> : null}
          </View>
        ))
      )}
    </View>
  );
}
