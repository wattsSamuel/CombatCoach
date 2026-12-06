import { useCallback, useMemo, useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Crypto from 'expo-crypto';

import { Button, Card, Field, Label, Page, Title, s } from '../components/CoachUI';
import { ClockTimePicker, OptionPicker } from '../components/TimePickers';
import { useAppTheme } from '../contexts/ThemeContext';
import { Entry, Fields, list, remove, save, saveMany } from '../repositories/records';
import { cancelBookingReminder, scheduleOneHourReminder } from '../utils/bookingReminders';
import { findBookingConflict, weeklyDates } from '../utils/bookingSchedule';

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

function startsWithinOneHour(booking: { date: string; time: string }) {
  const [year, month, day] = booking.date.split('-').map(Number);
  const [hour, minute] = booking.time.split(':').map(Number);
  const startsAt = new Date(year, month - 1, day, hour, minute).getTime();
  const reminderAt = startsAt - 60 * 60 * 1000;
  return startsAt > Date.now() && reminderAt <= Date.now();
}

function emptyFields(date: string): Fields {
  return { client: '', date, time: '09:00', duration: '60', notes: '' };
}

export default function Bookings() {
  const { colors } = useAppTheme();
  const today = dateKey(new Date());
  const [bookings, setBookings] = useState<Entry[]>([]);
  const [students, setStudents] = useState<Entry[]>([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [fields, setFields] = useState<Fields>(() => emptyFields(today));
  const [editing, setEditing] = useState<string>();
  const [repeatWeekly, setRepeatWeekly] = useState(false);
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

  const clients = useMemo(() => students
    .map(student => ({
      id: student.id,
      name: student.fields.name?.trim() ?? '',
    }))
    .filter(client => client.name !== ''),
  [students]);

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
    setRepeatWeekly(false);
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

    const occurrenceCount = editing ? 1 : repeatWeekly ? 4 : 1;
    let dates: string[];
    try {
      dates = weeklyDates(date, occurrenceCount);
    } catch (e) {
      setError(String(e));
      return;
    }

    const seriesId = occurrenceCount > 1 ? Crypto.randomUUID() : undefined;
    const proposed: { id: string; fields: Fields }[] = dates.map((occurrenceDate, index) => ({
      id: editing ?? Crypto.randomUUID(),
      fields: {
        client,
        date: occurrenceDate,
        time,
        duration: String(duration),
        notes: fields.notes?.trim() ?? '',
        ...(fields.clientId ? { clientId: fields.clientId } : {}),
        ...(seriesId
          ? {
              seriesId,
              seriesIndex: String(index + 1),
              seriesCount: String(occurrenceCount),
            }
          : editing && fields.seriesId
            ? {
                seriesId: fields.seriesId,
                seriesIndex: fields.seriesIndex ?? '1',
                seriesCount: fields.seriesCount ?? '1',
              }
            : {}),
      },
    }));

    const conflict = findBookingConflict(bookings, proposed, editing);
    if (conflict) {
      setError(
        `This booking overlaps ${conflict.conflict.fields.client ?? 'another client'} at ${conflict.conflict.fields.time ?? 'an unknown time'} on ${conflict.conflict.fields.date ?? 'the selected date'}.`
      );
      return;
    }

    setBusy(true);
    void (async () => {
      const newNotificationIds: string[] = [];
      let reminderWarning = '';
      try {
        for (const booking of proposed) {
          try {
            const notificationId = await scheduleOneHourReminder({
              id: booking.id,
              client: booking.fields.client,
              date: booking.fields.date,
              time: booking.fields.time,
            });
            if (notificationId) {
              booking.fields.notificationId = notificationId;
              newNotificationIds.push(notificationId);
            } else if (startsWithinOneHour({
              date: booking.fields.date,
              time: booking.fields.time,
            })) {
              reminderWarning = 'Booking saved, but it starts in less than one hour so no reminder was scheduled.';
            }
          } catch (e) {
            reminderWarning = `Booking saved without reminders: ${String(e)}`;
            for (const notificationId of newNotificationIds) {
              try {
                await cancelBookingReminder(notificationId);
              } catch (cancelError) {
                reminderWarning += ` Could not cancel a partially scheduled reminder: ${String(cancelError)}`;
              }
            }
            newNotificationIds.length = 0;
            for (const occurrence of proposed) {
              delete occurrence.fields.notificationId;
            }
            break;
          }
        }

        const oldReminderId = editing
          ? bookings.find(booking => booking.id === editing)?.fields.notificationId
          : undefined;
        if (editing) {
          await save('bookings', proposed[0].fields, editing);
        } else {
          await saveMany('bookings', proposed);
        }
        if (oldReminderId) {
          try {
            await cancelBookingReminder(oldReminderId);
          } catch (e) {
            reminderWarning = `${reminderWarning ? `${reminderWarning} ` : ''}Could not cancel the previous reminder: ${String(e)}`;
          }
        }
        setSelectedDate(date);
        setMonth(monthStart(new Date(
          Number(date.slice(0, 4)),
          Number(date.slice(5, 7)) - 1,
          Number(date.slice(8, 10))
        )));
        setEditing(undefined);
        setRepeatWeekly(false);
        setFields(emptyFields(date));
        await refresh();
        if (reminderWarning) {
          setError(current => current ? `${current} ${reminderWarning}` : reminderWarning);
        }
      } catch (e) {
        let failure = String(e);
        for (const notificationId of newNotificationIds) {
          try {
            await cancelBookingReminder(notificationId);
          } catch (cancelError) {
            failure += ` Could not cancel a new reminder: ${String(cancelError)}`;
          }
        }
        setError(failure);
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
              let reminderError = '';
              try {
                await cancelBookingReminder(booking.fields.notificationId);
              } catch (e) {
                reminderError = `Booking deleted, but its reminder could not be canceled: ${String(e)}`;
              }
              if (editing === booking.id) {
                setEditing(undefined);
                setFields(emptyFields(selectedDate));
              }
              await refresh();
              if (reminderError) {
                setError(current => current ? `${current} ${reminderError}` : reminderError);
              }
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
            onPress={() => moveMonth(1)}
            style={[styles.monthButton, { backgroundColor: colors.secondaryButton }]}
          >
            <Text style={[styles.monthButtonText, { color: colors.text }]}>›</Text>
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
                  {count > 0 && (
                    <View
                      style={[
                        styles.bookingDot,
                        { backgroundColor: isSelected ? '#FFFFFF' : colors.primary },
                      ]}
                    />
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
          {booking.fields.seriesId && (
            <Label>
              Weekly session {booking.fields.seriesIndex} of {booking.fields.seriesCount}
            </Label>
          )}
          {booking.fields.notes ? <Label>{booking.fields.notes}</Label> : null}
          <View style={s.row}>
            <Button title="Edit" secondary disabled={busy} onPress={() => editBooking(booking)} />
            <Button title="Delete" secondary disabled={busy} onPress={() => confirmDelete(booking)} />
          </View>
        </Card>
      ))}

      <Card>
        <Label>{editing ? 'Edit PT booking' : 'Book a PT session'}</Label>
        {clients.length > 0 && (
          <OptionPicker
            label="Choose a current student (optional)"
            title="Select a student"
            placeholder="Select a student"
            value={clients.some(client => client.id === fields.clientId)
              ? fields.clientId ?? ''
              : ''}
            options={[
              { label: 'Select a student', value: '' },
              ...clients.map(client => ({ label: client.name, value: client.id })),
            ]}
            onChange={value => {
              const client = clients.find(item => item.id === value);
              setFields(current => client
                ? { ...current, client: client.name, clientId: client.id }
                : { ...current, client: '', clientId: '' });
            }}
          />
        )}
        <Field
          label="Client name (or enter a new client)"
          value={fields.client ?? ''}
          onChange={value => {
            const client = clients.find(
              item => item.name.toLowerCase() === value.trim().toLowerCase()
            );
            setFields(current => ({
              ...current,
              client: value,
              clientId: client?.id ?? '',
            }));
          }}
        />
        <Label>Session date: {fields.date}</Label>
        <Label>Choose the date from the calendar above.</Label>
        <ClockTimePicker
          label="Start time"
          value={fields.time ?? '09:00'}
          onChange={time => setFields(current => ({ ...current, time }))}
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
        {!editing && (
          <>
            <Button
              title={`Repeat weekly: ${repeatWeekly ? 'On' : 'Off'}`}
              secondary={!repeatWeekly}
              onPress={() => setRepeatWeekly(value => !value)}
            />
            {repeatWeekly && <Label>Creates four weekly sessions, including this one.</Label>}
          </>
        )}
        {editing && fields.seriesId && (
          <Label>This updates only this occurrence in the weekly series.</Label>
        )}
        {error !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.primary }}>{error}</Text>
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
    fontSize: 18,
    fontWeight: 'bold' as const,
    textAlign: 'center' as const,
    flex: 1,
  },
  monthButton: {
    borderRadius: 8,
    width: 40,
    height: 40,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  monthButtonText: { fontSize: 28, lineHeight: 32 },
  todayButton: {
    paddingHorizontal: 10,
    height: 40,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  todayButtonText: { fontWeight: 'bold' as const },
  calendarRow: { flexDirection: 'row' as const },
  weekday: {
    flex: 1,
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
  dayButton: { borderRadius: 8 },
  dayText: { fontSize: 15 },
  selectedDayText: { fontWeight: 'bold' as const },
  bookingDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
};
