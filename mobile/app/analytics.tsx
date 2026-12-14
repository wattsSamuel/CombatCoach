import { useCallback, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";

import { useAppTheme } from "../contexts/ThemeContext";
import { Entry, list } from "../repositories/records";
import {
  addDays,
  coachAttention,
  monthlyPtIncome,
  ptFinancialSummary,
  ptAttendanceCounts,
  studentRevenue,
  sessionsPerWeek,
  toDateKey,
  weeklySummaryText,
} from "../utils/coaching";

type Data = {
  bookings: Entry[];
  students: Entry[];
  purchases: Entry[];
};

function daysAgo(today: string, days: number) {
  return addDays(today, -days);
}

export default function AnalyticsScreen() {
  const { colors } = useAppTheme();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([list("bookings"), list("students"), list("packages")])
        .then(([bookings, students, purchases]) => {
          if (active) {
            setData({ bookings, students, purchases });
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

  const completedPt = data.bookings.filter(
    (row) => row.fields.status === "Completed" && inMonth(row.fields.date)
  );
  const ptAttendance = ptAttendanceCounts(completedPt);
  const activeStudents = data.students.filter((row) => row.fields.status !== "Inactive").length;

  const weekCounts = sessionsPerWeek(completedPt, today, 4);
  const weeks = weekCounts.map((count, index) => {
    const weeksBack = weekCounts.length - 1 - index;
    return { label: weeksBack === 0 ? "This wk" : `${weeksBack}w ago`, count };
  });
  const maxWeek = Math.max(1, ...weeks.map((week) => week.count));

  const stats: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }[] = [
    { icon: "checkmark-done-outline", value: String(completedPt.length), label: "PT sessions completed (30 days)" },
    { icon: "person-outline", value: String(ptAttendance.attended), label: "PT attended" },
    { icon: "close-circle-outline", value: String(ptAttendance.noShow), label: "PT no-shows" },
    { icon: "ribbon-outline", value: String(activeStudents), label: "Active students" },
  ];

  const card = { backgroundColor: colors.card, borderColor: colors.border };
  const studentRefs = data.students.map((student) => ({
    id: student.id,
    name: student.fields.name,
    inactive: student.fields.status === "Inactive",
  }));
  const followUps = coachAttention([], data.bookings, data.students, today, {
    purchases: data.purchases,
  });
  const income = monthlyPtIncome(
    data.purchases,
    data.bookings,
    data.students,
    today,
    6
  );
  const maxIncome = Math.max(1, ...income.map((month) => month.total));
  const financials = ptFinancialSummary(
    data.purchases,
    data.bookings,
    data.students,
    today
  );
  const revenueByStudent = studentRevenue(
    data.purchases,
    data.bookings,
    data.students
  );
  const weeklyText = weeklySummaryText([], data.bookings, studentRefs, today, false);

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
        <Text style={[styles.panelTitle, { color: colors.text }]}>PT sessions per week</Text>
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
        <Text style={[styles.panelTitle, { color: colors.text }]}>PT income this month</Text>
        <View style={styles.financeGrid}>
          <View style={[styles.financeCard, { backgroundColor: colors.input }]}>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Paid</Text>
            <Text style={[styles.financeValue, { color: colors.success }]}>{financials.paid}</Text>
          </View>
          <View style={[styles.financeCard, { backgroundColor: colors.input }]}>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Outstanding</Text>
            <Text style={[styles.financeValue, { color: colors.warning }]}>{financials.outstanding}</Text>
          </View>
          <View style={[styles.financeCard, { backgroundColor: colors.input }]}>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Projected</Text>
            <Text style={[styles.financeValue, { color: colors.accentText }]}>{financials.projected}</Text>
          </View>
        </View>
      </View>

      <View style={[styles.panel, card]}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Income (paid PT)</Text>
        <Text style={[styles.panelNote, { color: colors.secondaryText }]}>
          Includes paid sessions, package purchases, and legacy student payments.
        </Text>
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

      {revenueByStudent.length > 0 && (
        <View style={[styles.panel, card]}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Revenue by student</Text>
          {revenueByStudent.slice(0, 8).map(student => (
            <View key={student.id} style={[styles.revenueRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.row, { color: colors.text, flex: 1 }]}>{student.name}</Text>
              <Text style={{ color: colors.success, fontWeight: "900" }}>{student.total}</Text>
            </View>
          ))}
        </View>
      )}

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
  panelNote: { fontSize: 12, lineHeight: 17 },
  financeGrid: { flexDirection: "row", gap: 8 },
  financeCard: { flex: 1, borderRadius: 10, padding: 10, gap: 4 },
  financeValue: { fontSize: 20, fontWeight: "900" },
  revenueRow: {
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bars: { flexDirection: "row", gap: 12 },
  barColumn: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: { width: "100%", height: 80, justifyContent: "flex-end" },
  row: { fontSize: 15 },
});
