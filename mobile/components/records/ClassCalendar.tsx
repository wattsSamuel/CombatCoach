import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "../../contexts/ThemeContext";
import { toDateKey } from "../../utils/dates";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ClassCalendar({
  month,
  days,
  classesPerDay,
  selectedDate,
  onMoveMonth,
  onChooseDate,
}: {
  month: Date;
  days: (Date | undefined)[];
  classesPerDay: Record<string, number>;
  selectedDate: string;
  onMoveMonth: (amount: number) => void;
  onChooseDate: (date: Date) => void;
}) {
  const { colors } = useAppTheme();

  return (
    <>
      <View style={styles.calendarHeader}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => onMoveMonth(-1)}
          style={[styles.monthButton, { backgroundColor: colors.secondaryButton }]}
        >
          <Text style={[styles.monthButtonText, { color: colors.text }]}>‹</Text>
        </TouchableOpacity>
        <Text style={[styles.monthTitle, { color: colors.text }]}>
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => onMoveMonth(1)}
          style={[styles.monthButton, { backgroundColor: colors.secondaryButton }]}
        >
          <Text style={[styles.monthButtonText, { color: colors.text }]}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go to today"
          onPress={() => onChooseDate(new Date())}
          style={styles.todayButton}
        >
          <Text style={[styles.todayButtonText, { color: colors.text }]}>Today</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.calendarRow}>
        {weekdays.map((day) => (
          <Text key={day} style={[styles.weekday, { color: colors.secondaryText }]}>
            {day}
          </Text>
        ))}
      </View>

      {Array.from({ length: 6 }, (_, week) => (
        <View key={week} style={styles.calendarRow}>
          {days.slice(week * 7, week * 7 + 7).map((date, dayIndex) => {
            if (!date) return <View key={dayIndex} style={styles.dayCell} />;

            const key = toDateKey(date);
            const isSelected = key === selectedDate;
            const count = classesPerDay[key] ?? 0;
            return (
              <TouchableOpacity
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`${key}${count ? `, ${count} ${count === 1 ? "class" : "classes"}` : ""}`}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onChooseDate(date)}
                style={[
                  styles.dayCell,
                  styles.dayButton,
                  { backgroundColor: colors.input },
                  isSelected && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    { color: isSelected ? "#FFFFFF" : colors.text },
                    isSelected && styles.selectedDayText,
                  ]}
                >
                  {date.getDate()}
                </Text>
                {count > 0 && (
                  <View
                    style={[
                      styles.classDot,
                      { backgroundColor: isSelected ? "#FFFFFF" : colors.primary },
                    ]}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  calendarHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthTitle: { flex: 1, fontSize: 18, fontWeight: "bold", textAlign: "center" },
  monthButton: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  monthButtonText: { fontSize: 28, lineHeight: 32 },
  todayButton: { height: 44, justifyContent: "center", paddingHorizontal: 4 },
  todayButtonText: { fontWeight: "bold" },
  calendarRow: { flexDirection: "row" },
  weekday: { flex: 1, paddingVertical: 8, textAlign: "center", fontWeight: "bold" },
  dayCell: { flex: 1, minHeight: 44, margin: 2, alignItems: "center", justifyContent: "center" },
  dayButton: { borderRadius: 8 },
  dayText: { fontSize: 15 },
  selectedDayText: { fontWeight: "bold" },
  classDot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
});
