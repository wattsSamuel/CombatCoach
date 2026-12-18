import { Text, View } from "react-native";

import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Label } from "../CoachUI";

export default function StudentProgress({
  studentId,
  studentName,
  records,
}: {
  studentId: string;
  studentName?: string;
  records: Entry[];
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

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Label>PROGRESS DASHBOARD</Label>
      {average !== undefined && <Label>Recent average: {average.toFixed(1)} / 5</Label>}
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
