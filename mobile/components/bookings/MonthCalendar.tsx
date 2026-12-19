import { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useAppTheme } from '../../contexts/ThemeContext';
import { toDateKey } from '../../utils/coaching';
import { Card, s } from '../CoachUI';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

type Props = {
  month: Date;
  selectedDate: string;
  bookingsPerDay: Record<string, number>;
  bookingColorsPerDay?: Record<string, string[]>;
  classesPerDay: Record<string, number>;
  availabilityPerDay?: Record<string, number>;
  onMoveMonth: (amount: number) => void;
  onToday: () => void;
  onChooseDate: (date: Date) => void;
};

export default function MonthCalendar({
  month,
  selectedDate,
  bookingsPerDay,
  bookingColorsPerDay = {},
  classesPerDay,
  availabilityPerDay = {},
  onMoveMonth,
  onToday,
  onChooseDate,
}: Props) {
  const { colors } = useAppTheme();

  const calendarDays = useMemo(() => {
    const first = monthStart(month);
    const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - first.getDay() + 1;
      return day > 0 && day <= dayCount
        ? new Date(month.getFullYear(), month.getMonth(), day)
        : undefined;
    });
  }, [month]);

  return (
    <Card>
      <View style={s.row}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => onMoveMonth(-1)}
          style={[styles.monthButton, { backgroundColor: colors.secondaryButton }]}
        >
          <Text style={[styles.monthButtonText, { color: colors.text }]}>‹</Text>
        </TouchableOpacity>
        <Text style={[styles.monthTitle, { color: colors.text }]}>
          {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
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
          onPress={onToday}
          style={styles.todayButton}
        >
          <Text style={[styles.todayButtonText, { color: colors.text }]}>Today</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.calendarRow}>
        {weekdays.map(day => (
          <Text key={day} style={[styles.weekday, { color: colors.secondaryText }]}>{day}</Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, week) => (
        <View key={week} style={styles.calendarRow}>
          {calendarDays.slice(week * 7, week * 7 + 7).map((date, dayIndex) => {
            if (!date) return <View key={dayIndex} style={styles.dayCell} />;

            const key = toDateKey(date.getTime());
            const isSelected = key === selectedDate;
            const count = bookingsPerDay[key] ?? 0;
            const classCount = classesPerDay[key] ?? 0;
            const availabilityCount = availabilityPerDay[key] ?? 0;
            const configuredBookingColors = bookingColorsPerDay[key] ?? [];
            const bookingColors = Array.from(
              { length: count },
              (_, index) => configuredBookingColors[index] ?? colors.primary
            );
            return (
              <TouchableOpacity
                key={key}
                accessibilityRole="button"
                accessibilityLabel={[
                  key,
                  count ? `${count} PT ${count === 1 ? 'session' : 'sessions'}` : '',
                  classCount ? `${classCount} ${classCount === 1 ? 'class' : 'classes'}` : '',
                  availabilityCount ? `${availabilityCount} PT availability ${availabilityCount === 1 ? 'block' : 'blocks'}` : '',
                ].filter(Boolean).join(', ')}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onChooseDate(date)}
                style={[
                  styles.dayCell,
                  styles.dayButton,
                  { backgroundColor: colors.input },
                  isSelected && { backgroundColor: colors.primary },
                ]}
              >
                <Text style={[
                  styles.dayText,
                  { color: isSelected ? '#FFFFFF' : colors.text },
                  isSelected && styles.selectedDayText,
                ]}>
                  {date.getDate()}
                </Text>
                {(count > 0 || classCount > 0 || availabilityCount > 0) && (
                  <View style={styles.bookingMarkers}>
                    {bookingColors.map((color, index) => (
                      <View
                        key={`${color}-${index}`}
                        testID={`pt-booking-dot-${key}-${index}`}
                        style={[
                          styles.bookingDot,
                          {
                            backgroundColor: color,
                            borderWidth: isSelected ? 1 : 0,
                            borderColor: '#FFFFFF',
                          },
                        ]}
                      />
                    ))}
                    {classCount > 0 && (
                      <View style={[styles.bookingDot, { backgroundColor: colors.gold }]} />
                    )}
                    {availabilityCount > 0 && (
                      <View
                        testID={`pt-availability-dot-${key}`}
                        style={[styles.bookingDot, { backgroundColor: colors.success }]}
                      />
                    )}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
      <View style={styles.calendarLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
          <Text style={{ color: colors.secondaryText }}>PT · client colours</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.gold }]} />
          <Text style={{ color: colors.secondaryText }}>Classes</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
          <Text style={{ color: colors.secondaryText }}>PT availability</Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  monthTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', flex: 1 },
  monthButton: {
    borderRadius: 8,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthButtonText: { fontSize: 28, lineHeight: 32 },
  todayButton: {
    paddingHorizontal: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayButtonText: { fontWeight: 'bold' },
  calendarRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontWeight: 'bold', paddingVertical: 8 },
  dayCell: {
    flex: 1,
    minHeight: 44,
    margin: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayButton: { borderRadius: 8 },
  dayText: { fontSize: 15 },
  selectedDayText: { fontWeight: 'bold' },
  bookingMarkers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 2,
    maxWidth: 36,
    marginTop: 2,
  },
  calendarLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  bookingDot: { width: 5, height: 5, borderRadius: 3 },
});
