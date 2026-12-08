import { useCallback, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";

import { useAppTheme } from "../contexts/ThemeContext";
import { useCoachView } from "../contexts/CoachViewContext";
import { Entry, list } from "../repositories/records";
import {
  addDays,
  attendanceRatePerWeek,
  classAttendanceTotals,
  coachAttention,
  monthlyIncome,
  ptAttendanceCounts,
  sessionsPerWeek,
  toDateKey,
  topAttendees,
  weeklySummaryText,
} from "../utils/coaching";

type Data = {
  classes: Entry[];
  bookings: Entry[];
  students: Entry[];
  purchases: Entry[];
  gradings: Entry[];
};

function daysAgo(today: string, days: number) {
  return addDays(today, -days);
}

export default function AnalyticsScreen() {
  const { colors } = useAppTheme();
  const { coachViewMode } = useCoachView();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([list("classes"), list("bookings"), list("students"), list("packages"), list("gradings")])
        .then(([classes, bookings, students, purchases, gradings]) => {
          if (active) {
            setData({ classes, bookings, students, purchases, gradings });
            setError("");
          }
        })
        .catch((cause) => active && setError(String(cause)));
      return () => {
        active = false;
      };
    }, [])
  );

  if (error) {
    return <Text style={[styles.message, { color: colors.accentText }]}>{error}</Text>;
  }
  if (!data) {
    return <Text style={[styles.message, { color: colors.secondaryText }]}>Loading analytics…</Text>;
  }

  const today = toDateKey(new Date().getTime());
  const monthStart = daysAgo(today, 29);
  const inMonth = (date?: string) => Boolean(date) && date! >= monthStart && date! <= today;

  const completedClasses = data.classes.filter(
    (row) => row.fields.status === "Completed" && inMonth(row.fields.date)
  );
  const completedPt = data.bookings.filter(
    (row) => row.fields.status === "Completed" && inMonth(row.fields.date)
  );
  const attendanceRate = classAttendanceTotals(completedClasses).rate;
  const ptAttendance = ptAttendanceCounts(completedPt);
  const activeStudents = data.students.filter((row) => row.fields.status !== "Inactive").length;

  const weekCounts = sessionsPerWeek([...completedClasses, ...completedPt], today, 4);
  const weeks = weekCounts.map((count, index) => {
    const weeksBack = weekCounts.length - 1 - index;
    return { label: weeksBack === 0 ? "This wk" : `${weeksBack}w ago`, count };
  });
  const maxWeek = Math.max(1, ...weeks.map((week) => week.count));

  const topStudents = topAttendees(completedClasses, 3).map(({ id, count }) => ({
    name: data.students.find((student) => student.id === id)?.fields.name ?? "Unknown student",
    count,
  }));

  const stats: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }[] = [
    { icon: "checkmark-done-outline", value: String(completedClasses.length + completedPt.length), label: "Sessions completed (30 days)" },
    { icon: "people-outline", value: String(completedClasses.length), label: "Group classes" },
    { icon: "person-outline", value: String(completedPt.length), label: "PT sessions" },
    { icon: "pulse-outline", value: attendanceRate === undefined ? "–" : `${attendanceRate}%`, label: "Class attendance rate" },
    { icon: "close-circle-outline", value: String(ptAttendance.noShow), label: "PT no-shows" },
    { icon: "ribbon-outline", value: String(activeStudents), label: "Active students" },
  ];

  const card = { backgroundColor: colors.card, borderColor: colors.border };
  const studentRefs = data.students.map((student) => ({
    id: student.id,
    name: student.fields.name,
    inactive: student.fields.status === "Inactive",
  }));
  const followUps = coachAttention(data.classes, data.bookings, data.students, today, {
    purchases: data.purchases,
    gradings: coachViewMode ? data.gradings : [],
  });
  const income = monthlyIncome(data.purchases, today, 6);
  const maxIncome = Math.max(1, ...income.map((month) => month.total));
  const rateWeeks = attendanceRatePerWeek(data.classes, today, 4);
  const weeklyText = weeklySummaryText(data.classes, data.bookings, studentRefs, today);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View>
        <Text style={[styles.eyebrow, { color: colors.accentText }]}>LAST 30 DAYS</Text>
        <Text style={[styles.title, { color: colors.text }]}>Coaching analytics</Text>
      </View>

      <View style={styles.grid}>
        {stats.map((stat) => (
          <View key={stat.label} accessible accessibilityLabel={`${stat.label}: ${stat.value}`} style={[styles.stat, card]}>
            <Ionicons name={stat.icon} size={20} color={colors.accentText} />
            <Text style={[styles.value, { color: colors.text }]}>{stat.value}</Text>
            <Text style={[styles.label, { color: colors.secondaryText }]}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.panel, card]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Sessions per week</Text>
        <View style={styles.bars}>
          {weeks.map((week) => (
            <View key={week.label} style={styles.barColumn}>
              <Text style={[styles.label, { color: colors.text }]}>{week.count}</Text>
              <View style={styles.barTrack}>
                <View
                  style={{
                    height: `${(week.count / maxWeek) * 100}%`,
                    backgroundColor: colors.primary,
                    borderRadius: 4,
                    minHeight: week.count ? 4 : 0,
                  }}
                />
              </View>
              <Text style={[styles.label, { color: colors.secondaryText }]}>{week.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.panel, card]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Class attendance rate</Text>
        <View style={styles.bars}>
          {rateWeeks.map((rate, index) => {
            const weeksBack = rateWeeks.length - 1 - index;
            const label = weeksBack === 0 ? "This wk" : `${weeksBack}w ago`;
            return (
              <View
                key={label}
                accessible
                accessibilityLabel={`${label}: ${rate === undefined ? "no data" : `${rate} percent`}`}
                style={styles.barColumn}
              >
                <Text style={[styles.label, { color: colors.text }]}>{rate === undefined ? "–" : `${rate}%`}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={{
                      height: `${rate ?? 0}%`,
                      backgroundColor: colors.primary,
                      borderRadius: 4,
                      minHeight: rate ? 4 : 0,
                    }}
                  />
                </View>
                <Text style={[styles.label, { color: colors.secondaryText }]}>{label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.panel, card]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Income (paid PT packages)</Text>
        <View style={styles.bars}>
          {income.map((month) => (
            <View
              key={month.month}
              accessible
              accessibilityLabel={`${month.month}: ${month.total}`}
              style={styles.barColumn}
            >
              <Text style={[styles.label, { color: colors.text }]}>{month.total}</Text>
              <View style={styles.barTrack}>
                <View
                  style={{
                    height: `${(month.total / maxIncome) * 100}%`,
                    backgroundColor: colors.primary,
                    borderRadius: 4,
                    minHeight: month.total ? 4 : 0,
                  }}
                />
              </View>
              <Text style={[styles.label, { color: colors.secondaryText }]}>{month.month.slice(5)}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.panel, card]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Most consistent students</Text>
        {topStudents.length === 0 ? (
          <Text style={[styles.label, { color: colors.secondaryText }]}>
            Mark attendance on completed classes to see this.
          </Text>
        ) : (
          topStudents.map((student, index) => (
            <Text key={student.name + index} style={[styles.row, { color: colors.text }]}>
              {index + 1}. {student.name} · {student.count} {student.count === 1 ? "class" : "classes"}
            </Text>
          ))
        )}
      </View>

      {followUps.length > 0 && (
        <View style={[styles.panel, card]}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Follow up</Text>
          {followUps.map((item) => (
            <Text key={item.key} style={[styles.row, { color: colors.text }]}>
              {item.name} · {item.text}
            </Text>
          ))}
        </View>
      )}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Share weekly summary"
        activeOpacity={0.8}
        onPress={() => void Share.share({ message: weeklyText }).catch(() => undefined)}
        style={[styles.shareButton, { backgroundColor: colors.primary }]}
      >
        <Ionicons name="share-outline" size={20} color="#FFFFFF" />
        <Text style={styles.shareText}>Share weekly summary</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 14,
  },
  shareText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  content: { padding: 20, gap: 16 },
  message: { padding: 20 },
  eyebrow: { fontSize: 11, fontWeight: "bold", letterSpacing: 1.4 },
  title: { fontSize: 24, fontWeight: "900", marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { flexGrow: 1, flexBasis: "45%", borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  value: { fontSize: 28, fontWeight: "900" },
  label: { fontSize: 12, lineHeight: 16 },
  panel: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  panelTitle: { fontSize: 16, fontWeight: "800" },
  bars: { flexDirection: "row", gap: 12 },
  barColumn: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: { width: "100%", height: 80, justifyContent: "flex-end" },
  row: { fontSize: 15 },
});
