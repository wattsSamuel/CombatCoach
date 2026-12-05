import { useCallback, useMemo, useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Button, Card, Field, Label, Page, Title, s } from '../components/CoachUI';
import { Entry, Fields, list, remove, save } from '../repositories/records';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function validDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return dateKey(date) === value;
}

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function emptyFields(date: string): Fields {
  return { client: '', date, time: '09:00', duration: '60', notes: '' };
}

export default function Bookings() {
  const today = dateKey(new Date());
  const [bookings, setBookings] = useState<Entry[]>([]);
  const [students, setStudents] = useState<Entry[]>([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [fields, setFields] = useState<Fields>(() => emptyFields(today));
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [savedBookings, savedStudents] = await Promise.all([
        list('bookings'),
        list('students'),
      ]);
      setBookings(savedBookings);
      setStudents(savedStudents);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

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

  const bookingsPerDay = useMemo(() => bookings.reduce<Record<string, number>>((counts, booking) => {
    const date = booking.fields.date;
    if (date) counts[date] = (counts[date] ?? 0) + 1;
    return counts;
  }, {}), [bookings]);

  const clientNames = useMemo(() => Array.from(new Set(
    students
      .map(student => student.fields.name?.trim())
      .filter((name): name is string => Boolean(name))
  )), [students]);

  const selectedBookings = useMemo(() => bookings
    .filter(booking => booking.fields.date === selectedDate)
    .sort((left, right) => (left.fields.time ?? '').localeCompare(right.fields.time ?? '')),
  [bookings, selectedDate]);

  const chooseDate = (date: Date) => {
    const key = dateKey(date);
    setSelectedDate(key);
    setFields(current => ({ ...current, date: key }));
  };

  const moveMonth = (amount: number) => {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + amount, 1);
    setMonth(nextMonth);
    chooseDate(nextMonth);
  };

  const resetForm = () => {
    setEditing(undefined);
    setFields(emptyFields(selectedDate));
  };

  const submit = () => {
    const client = fields.client?.trim() ?? '';
    const date = fields.date?.trim() ?? '';
    const time = fields.time?.trim() ?? '';
    const duration = Number(fields.duration);

    if (!client) {
      setError('Enter or select a client name.');
      return;
    }
    if (!validDate(date)) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      setError('Enter a valid time in 24-hour HH:MM format.');
      return;
    }
    if (!Number.isInteger(duration) || duration < 1) {
      setError('Session duration must be a positive number of minutes.');
      return;
    }

    setBusy(true);
    void (async () => {
      try {
        await save('bookings', {
          client,
          date,
          time,
          duration: String(duration),
          notes: fields.notes?.trim() ?? '',
        }, editing);
        setSelectedDate(date);
        setMonth(monthStart(new Date(
          Number(date.slice(0, 4)),
          Number(date.slice(5, 7)) - 1,
          Number(date.slice(8, 10))
        )));
        setEditing(undefined);
        setFields(emptyFields(date));
        await refresh();
      } catch (e) {
        setError(String(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  const editBooking = (booking: Entry) => {
    setEditing(booking.id);
    setFields({ ...booking.fields });
    const date = booking.fields.date;
    if (date && validDate(date)) {
      setSelectedDate(date);
      setMonth(monthStart(new Date(
        Number(date.slice(0, 4)),
        Number(date.slice(5, 7)) - 1,
        Number(date.slice(8, 10))
      )));
    }
  };

  const confirmDelete = (booking: Entry) => {
    Alert.alert('Delete booking?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          void remove('bookings', booking.id)
            .then(async () => {
              if (editing === booking.id) {
                setEditing(undefined);
                setFields(emptyFields(selectedDate));
              }
              await refresh();
            })
            .catch(e => setError(String(e)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  };

  return (
    <Page>
      <Title>PT session bookings</Title>

      <Card>
        <View style={s.row}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => moveMonth(-1)}
            style={styles.monthButton}
          >
            <Text style={styles.monthButtonText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => moveMonth(1)}
            style={styles.monthButton}
          >
            <Text style={styles.monthButtonText}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              const date = new Date();
              setMonth(monthStart(date));
              chooseDate(date);
            }}
            style={styles.todayButton}
          >
            <Text style={styles.todayButtonText}>Today</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.calendarRow}>
          {weekdays.map(day => (
            <Text key={day} style={styles.weekday}>{day}</Text>
          ))}
        </View>
        {Array.from({ length: 6 }, (_, week) => (
          <View key={week} style={styles.calendarRow}>
            {calendarDays.slice(week * 7, week * 7 + 7).map((date, dayIndex) => {
              if (!date) return <View key={dayIndex} style={styles.dayCell} />;

              const key = dateKey(date);
              const isSelected = key === selectedDate;
              const count = bookingsPerDay[key] ?? 0;
              return (
                <TouchableOpacity
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`${key}${count ? `, ${count} bookings` : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => chooseDate(date)}
                  style={[styles.dayCell, styles.dayButton, isSelected && styles.selectedDay]}
                >
                  <Text style={[styles.dayText, isSelected && styles.selectedDayText]}>
                    {date.getDate()}
                  </Text>
                  {count > 0 && (
                    <View style={[styles.bookingDot, isSelected && styles.selectedBookingDot]} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </Card>

      <Title>{selectedDate} bookings</Title>
      {selectedBookings.length === 0 ? (
        <Label>No bookings for this day.</Label>
      ) : selectedBookings.map(booking => (
        <Card key={booking.id}>
          <Label>{booking.fields.time} · {booking.fields.client}</Label>
          <Label>{booking.fields.duration} minutes</Label>
          {booking.fields.notes ? <Label>{booking.fields.notes}</Label> : null}
          <View style={s.row}>
            <Button title="Edit" secondary disabled={busy} onPress={() => editBooking(booking)} />
            <Button title="Delete" secondary disabled={busy} onPress={() => confirmDelete(booking)} />
          </View>
        </Card>
      ))}

      <Card>
        <Label>{editing ? 'Edit PT booking' : 'Book a PT session'}</Label>
        <Field
          label="Client name"
          value={fields.client ?? ''}
          onChange={value => setFields(current => ({ ...current, client: value }))}
        />
        {clientNames.length > 0 && (
          <View style={styles.clients}>
            {clientNames.map(name => (
              <TouchableOpacity
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected: fields.client === name }}
                onPress={() => setFields(current => ({ ...current, client: name }))}
                style={[styles.clientChip, fields.client === name && styles.selectedClientChip]}
              >
                <Text style={styles.clientText}>{name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <Field
          label="Date (YYYY-MM-DD)"
          value={fields.date ?? ''}
          onChange={value => setFields(current => ({ ...current, date: value }))}
        />
        <Field
          label="Start time (24-hour HH:MM)"
          value={fields.time ?? ''}
          onChange={value => setFields(current => ({ ...current, time: value }))}
        />
        <Field
          label="Duration (minutes)"
          numeric
          value={fields.duration ?? ''}
          onChange={value => setFields(current => ({ ...current, duration: value }))}
        />
        <Field
          label="Notes (optional)"
          multiline
          value={fields.notes ?? ''}
          onChange={value => setFields(current => ({ ...current, notes: value }))}
        />
        {error !== '' && (
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        )}
        <Button
          title={editing ? 'Update booking' : 'Book session'}
          disabled={busy}
          onPress={submit}
        />
        {editing && (
          <Button title="Cancel" secondary disabled={busy} onPress={resetForm} />
        )}
      </Card>
    </Page>
  );
}

const styles = {
  monthTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold' as const,
    textAlign: 'center' as const,
    flex: 1,
  },
  monthButton: {
    backgroundColor: '#303030',
    borderRadius: 8,
    width: 40,
    height: 40,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  monthButtonText: { color: '#FFFFFF', fontSize: 28, lineHeight: 32 },
  todayButton: {
    paddingHorizontal: 10,
    height: 40,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  todayButtonText: { color: '#FFFFFF', fontWeight: 'bold' as const },
  calendarRow: { flexDirection: 'row' as const },
  weekday: {
    flex: 1,
    color: '#A1A1AA',
    textAlign: 'center' as const,
    fontWeight: 'bold' as const,
    paddingVertical: 8,
  },
  dayCell: {
    flex: 1,
    minHeight: 40,
    margin: 2,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  dayButton: { backgroundColor: '#262626', borderRadius: 8 },
  selectedDay: { backgroundColor: '#DC2626' },
  dayText: { color: '#FFFFFF', fontSize: 15 },
  selectedDayText: { fontWeight: 'bold' as const },
  bookingDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#DC2626',
    marginTop: 2,
  },
  selectedBookingDot: { backgroundColor: '#FFFFFF' },
  clients: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  clientChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#303030',
  },
  selectedClientChip: { backgroundColor: '#991B1B' },
  clientText: { color: '#FFFFFF' },
  error: { color: '#FCA5A5' },
};
