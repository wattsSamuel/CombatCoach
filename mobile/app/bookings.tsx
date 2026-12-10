import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import * as Crypto from 'expo-crypto';

import { Button, Card, Field, Label, Page, Title } from '../components/CoachUI';
import MonthCalendar, { monthStart } from '../components/bookings/MonthCalendar';
import { ClassScheduleCard, PtSessionCard } from '../components/bookings/ScheduleCards';
import { ClockTimePicker, DatePicker, OptionPicker } from '../components/TimePickers';
import { useAppTheme } from '../contexts/ThemeContext';
import { Entry, Fields, list, remove, save, saveMany, settings } from '../repositories/records';
import { cancelBookingReminder, scheduleOneHourReminder } from '../utils/bookingReminders';
import { refreshDailySummaries } from '../utils/dailySummary';
import {
  isValidDateKey as validDate,
  isValidTime,
  formatDate,
  parseDateKey,
  startTimestamp,
  toDateKey as dateKey,
} from '../utils/dates';
import { markPtAttendance, markPtPaid, undoPtCompletion } from '../utils/sessionActions';
import { parsePaymentAmount } from '../utils/currency';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { buildIcs, ptReminderMessage, scheduleEvents } from '../utils/ics';
import {
  findBookingClassConflict,
  findBookingConflict,
  weeklyDates,
} from '../utils/bookingSchedule';

function startsWithinOneHour(booking: { date: string; time: string }) {
  const startsAt = startTimestamp(booking.date, booking.time);
  if (startsAt === undefined) return false;
  const reminderAt = startsAt - 60 * 60 * 1000;
  return startsAt > Date.now() && reminderAt <= Date.now();
}

function emptyFields(date: string): Fields {
  return { client: '', date, time: '09:00', duration: '60', notes: '' };
}

export default function Bookings() {
  const { colors } = useAppTheme();
  const today = dateKey(new Date());
  const { id: recordIdParam } = useLocalSearchParams<{ id?: string }>();
  const recordId = typeof recordIdParam === 'string' ? recordIdParam : '';
  const [bookings, setBookings] = useState<Entry[]>([]);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [classes, setClasses] = useState<Entry[]>([]);
  const [students, setStudents] = useState<Entry[]>([]);
  const [coachName, setCoachName] = useState('');
  const [coachProfileLoaded, setCoachProfileLoaded] = useState(false);
  const [coachProfileError, setCoachProfileError] = useState('');
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [fields, setFields] = useState<Fields>(() => emptyFields(today));
  const [editing, setEditing] = useState<string>();
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [classError, setClassError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [recentlyDeleted, setRecentlyDeleted] = useState<Entry>();
  const [showCalendar, setShowCalendar] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const pageRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const formOffset = useRef(0);
  const hasUnsavedChanges = Boolean(editing) ||
    Boolean(fields.client?.trim() || fields.rate?.trim() || fields.notes?.trim()) ||
    repeatWeekly;
  usePreventRemove(hasUnsavedChanges, ({ repeat }) => {
    Alert.alert(
      'Discard booking changes?',
      'Your unsaved booking details will be lost.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: repeat },
      ]
    );
  });

  const refresh = useCallback(async () => {
    setBookingsLoaded(false);
    setClassesLoaded(false);
    try {
      const [savedBookings, savedStudents] = await Promise.all([
        list('bookings'),
        list('students'),
      ]);
      setBookings(savedBookings);
      setStudents(savedStudents);
      setError('');
      setBookingsLoaded(true);
    } catch (e) {
      setError(String(e));
    }
    setCoachProfileLoaded(false);
    try {
      const rows = await list('settings');
      const profile = rows.find(row => row.id === 'timer-defaults') ?? rows[0];
      setCoachName(profile?.fields.coachName?.trim() ?? '');
      setCoachProfileError('');
      setCoachProfileLoaded(true);
    } catch (e) {
      setCoachName('');
      setCoachProfileError(String(e));
    }
    try {
      setClasses(await list('classes'));
      setClassError('');
    } catch (e) {
      setClasses([]);
      setClassError(String(e));
    } finally {
      setClassesLoaded(true);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  useEffect(() => {
    if (bookingsLoaded) refreshDailySummaries();
  }, [bookingsLoaded, bookings, classes]);

  const bookingsPerDay = useMemo(() => bookings.reduce<Record<string, number>>((counts, booking) => {
    const date = booking.fields.date;
    if (date) counts[date] = (counts[date] ?? 0) + 1;
    return counts;
  }, {}), [bookings]);

  const classesPerDay = useMemo(() => classes.reduce<Record<string, number>>((counts, classEntry) => {
    const date = classEntry.fields.date;
    if (date) counts[date] = (counts[date] ?? 0) + 1;
    return counts;
  }, {}), [classes]);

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

  const selectedClasses = useMemo(() => classes
    .filter(classEntry => classEntry.fields.date === selectedDate)
    .sort((left, right) =>
      (left.fields.startTime ?? left.fields.time ?? '').localeCompare(
        right.fields.startTime ?? right.fields.time ?? ''
      )
    ),
  [classes, selectedDate]);

  const selectedSchedule = useMemo(() => [
    ...selectedBookings.map(booking => ({
      type: 'PT' as const,
      id: booking.id,
      time: booking.fields.time ?? '',
      booking,
    })),
    ...selectedClasses.map(classEntry => ({
      type: 'Class' as const,
      id: classEntry.id,
      time: classEntry.fields.startTime ?? classEntry.fields.time ?? '',
      classEntry,
    })),
  ].sort((left, right) => left.time.localeCompare(right.time)),
  [selectedBookings, selectedClasses]);

  const liveConflict = useMemo(() => {
    if (!fields.date || !fields.time || !fields.duration) return '';
    const duration = Number(fields.duration);
    if (!validDate(fields.date) || !isValidTime(fields.time) || !Number.isInteger(duration) || duration < 1) {
      return '';
    }
    const candidate = {
      id: editing ?? 'draft',
      fields: { ...fields, duration: String(duration) },
    };
    const bookingConflict = findBookingConflict(bookings, [candidate], editing);
    if (bookingConflict) {
      return `Conflicts with ${bookingConflict.conflict.fields.client ?? 'another PT session'} at ${bookingConflict.conflict.fields.time ?? 'this time'}.`;
    }
    const classConflict = findBookingClassConflict(classes, [candidate]);
    return classConflict
      ? `Conflicts with ${classConflict.conflict.fields.name ?? 'a class'} at ${classConflict.conflict.fields.startTime ?? classConflict.conflict.fields.time ?? 'this time'}.`
      : '';
  }, [bookings, classes, editing, fields]);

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

  const runSessionAction = (action: () => Promise<void>) => {
    setBusy(true);
    void action()
      .then(() => refresh())
      .catch(e => setError(String(e)))
      .finally(() => setBusy(false));
  };

  const resetForm = () => {
    setEditing(undefined);
    setRepeatWeekly(false);
    setFields(emptyFields(selectedDate));
    setError('');
    setStatusMessage('');
  };

  const submit = () => {
    setStatusMessage('');
    const client = fields.client?.trim() ?? '';
    const date = fields.date?.trim() ?? '';
    const time = fields.time?.trim() ?? '';
    const duration = Number(fields.duration);

    if (!client) {
      setError('Enter or select a client name.');
      return;
    }
    
    const clientExists = students.some(student => 
      student.fields.name?.trim().toLowerCase() === client.toLowerCase()
    );
    if (!clientExists) {
      setError('Client must be added to student records before booking a PT session. Add the student first, then book a PT session.');
      return;
    }
    
    if (!validDate(date)) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (!isValidTime(time)) {
      setError('Enter a valid time in 24-hour HH:MM format.');
      return;
    }
    if (!Number.isInteger(duration) || duration < 1) {
      setError('Session duration must be a positive number of minutes.');
      return;
    }
    if (fields.rate?.trim() && parsePaymentAmount(fields.rate) === undefined) {
      setError('Session rate must be a non-negative number.');
      return;
    }
    if (!bookingsLoaded) {
      setError('Loading PT bookings. Try booking again in a moment.');
      return;
    }
    if (!coachProfileLoaded && !coachProfileError) {
      setError('Loading your coach profile. Try booking again in a moment.');
      return;
    }
    if (coachProfileError) {
      setError(`Could not load your coach profile: ${coachProfileError}`);
      return;
    }
    if (!classesLoaded) {
      setError('Loading the class schedule. Try booking again in a moment.');
      return;
    }
    if (classError !== '') {
      setError(`Could not check class conflicts: ${classError}`);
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
        ...(editing ? fields : {}),
        client,
        date: occurrenceDate,
        time,
        duration: String(duration),
        notes: fields.notes?.trim() ?? '',
        ...(fields.rate?.trim() ? { rate: fields.rate.trim() } : {}),
        ...(fields.paymentStatus ? { paymentStatus: fields.paymentStatus } : {}),
        coach: coachName,
        ...(fields.clientId ? { clientId: fields.clientId } : {}),
        ...(editing && fields.status ? { status: fields.status } : {}),
        ...(editing && fields.attendance ? { attendance: fields.attendance } : {}),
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
    const classConflict = findBookingClassConflict(classes, proposed);
    if (classConflict) {
      const classTime = classConflict.conflict.fields.startTime
        ?? classConflict.conflict.fields.time
        ?? 'an unknown time';
      setError(
        `This booking overlaps class ${classConflict.conflict.fields.name ?? ''} at ${classTime} on ${classConflict.conflict.fields.date ?? 'the selected date'}.`
      );
      return;
    }

    setBusy(true);
    void (async () => {
      const newNotificationIds: string[] = [];
      let reminderWarning = '';
      try {
        for (const booking of proposed) {
          delete booking.fields.notificationId;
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
        if (editing) setStatusMessage('PT booking updated.');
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
    setAdvancedOpen(true);
    setFields({ ...booking.fields });
    setError('');
    setStatusMessage('');
    const date = booking.fields.date;
    if (date && validDate(date)) {
      setSelectedDate(date);
      setMonth(monthStart(new Date(
        Number(date.slice(0, 4)),
        Number(date.slice(5, 7)) - 1,
        Number(date.slice(8, 10))
      )));
    }
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const duplicateBooking = (booking: Entry) => {
    setEditing(undefined);
    setAdvancedOpen(true);
    setFields({ ...booking.fields, date: selectedDate });
    setRepeatWeekly(false);
    setStatusMessage('Booking copied. Choose a date and time, then save it.');
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const openedBookingId = useRef('');
  useEffect(() => {
    if (!recordId || !bookingsLoaded || openedBookingId.current === recordId) return;
    openedBookingId.current = recordId;
    const booking = bookings.find((entry) => entry.id === recordId);
    if (booking) setTimeout(() => editBooking(booking), 0);
  }, [recordId, bookingsLoaded, bookings]);

  const confirmDelete = (booking: Entry) => {
    Alert.alert('Delete booking?', 'You can undo this while the booking screen remains open.', [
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
              setRecentlyDeleted(booking);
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

  const messageClient = async (booking: Entry) => {
    try {
      const { coachName } = await settings();
      await Share.share({ message: ptReminderMessage(booking.fields, coachName) });
    } catch (e) {
      setError(String(e));
    }
  };

  const undoDelete = async () => {
    if (!recentlyDeleted) return;
    setBusy(true);
    try {
      const restored = { ...recentlyDeleted.fields };
      delete restored.notificationId;
      await save('bookings', restored, recentlyDeleted.id);
      setRecentlyDeleted(undefined);
      setStatusMessage('Booking restored.');
      await refresh();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const exportCalendar = async () => {
    setBusy(true);
    try {
      const events = scheduleEvents(bookings, classes, today);
      if (events.length === 0) {
        setError('There are no upcoming sessions to export.');
        return;
      }
      if (!(await Sharing.isAvailableAsync())) {
        setError('Sharing is not available on this device.');
        return;
      }
      const uri = `${FileSystem.cacheDirectory}combat-coach-schedule.ics`;
      await FileSystem.writeAsStringAsync(uri, buildIcs(events));
      await Sharing.shareAsync(uri, { mimeType: 'text/calendar', UTI: 'public.calendar-event' });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      scrollRef={pageRef}
      footer={<Button title={editing ? 'Update booking' : 'Book session'} disabled={busy} onPress={submit} />}
    >
      <Title>PT session bookings</Title>

      <Button
        title={showCalendar ? 'Switch to agenda view' : 'Switch to calendar view'}
        secondary
        onPress={() => setShowCalendar(current => !current)}
      />
      {showCalendar && (
        <MonthCalendar
          month={month}
          selectedDate={selectedDate}
          bookingsPerDay={bookingsPerDay}
          classesPerDay={classesPerDay}
          onMoveMonth={moveMonth}
          onToday={() => {
            const date = new Date();
            setMonth(monthStart(date));
            chooseDate(date);
          }}
          onChooseDate={chooseDate}
        />
      )}
      {!showCalendar && (
        <DatePicker
          label="Agenda date"
          value={selectedDate}
          onChange={date => {
            const parsed = parseDateKey(date);
            if (parsed) chooseDate(parsed);
          }}
        />
      )}

      <Title>{formatDate(selectedDate, today)} schedule</Title>
      {recentlyDeleted && (
        <Card>
          <Label>Deleted {recentlyDeleted.fields.client ?? 'booking'}.</Label>
          <Button title="Undo delete" secondary disabled={busy} onPress={() => void undoDelete()} />
        </Card>
      )}
      <Button title="Export calendar (.ics)" secondary disabled={busy} onPress={() => void exportCalendar()} />
      {classError !== '' && (
        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
          Could not load classes: {classError}
        </Text>
      )}
      {selectedSchedule.length === 0 ? (
        <Label>No PT sessions or classes for this day.</Label>
      ) : selectedSchedule.map(item => item.type === 'PT' ? (
        <PtSessionCard
          key={item.id}
          booking={item.booking}
          today={today}
          busy={busy}
          onEdit={() => editBooking(item.booking)}
          onDuplicate={() => duplicateBooking(item.booking)}
          onDelete={() => confirmDelete(item.booking)}
          onAttendance={attendance => runSessionAction(() => markPtAttendance(item.booking, attendance))}
          onUndo={() => runSessionAction(() => undoPtCompletion(item.booking))}
          onMarkPaid={() => runSessionAction(async () => {
            const updated = await markPtPaid(item.booking.id);
            if (editing === updated.id) {
              setFields(previous => ({ ...previous, paymentStatus: 'Paid' }));
            }
          })}
          onMessage={() => void messageClient(item.booking)}
        />
      ) : (
        <ClassScheduleCard key={item.id} classEntry={item.classEntry} />
      ))}

      <View onLayout={event => { formOffset.current = event.nativeEvent.layout.y; }}>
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
        {coachProfileError !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
            Could not load your coach profile: {coachProfileError}
          </Text>
        )}
        <DatePicker
          label="Session date"
          value={fields.date ?? ''}
          onChange={date => {
            const parsed = parseDateKey(date);
            if (parsed) {
              setMonth(monthStart(parsed));
              chooseDate(parsed);
            }
          }}
        />
        <ClockTimePicker
          label="Start time"
          value={fields.time ?? '09:00'}
          onChange={time => setFields(current => ({ ...current, time }))}
        />
        {liveConflict !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
            {liveConflict}
          </Text>
        )}
        <Field
          label="Duration (minutes)"
          numeric
          value={fields.duration ?? ''}
          onChange={value => setFields(current => ({ ...current, duration: value }))}
        />
        <Button
          title={advancedOpen ? 'Hide payment, notes and repeat' : 'Show payment, notes and repeat'}
          secondary
          onPress={() => setAdvancedOpen(current => !current)}
        />
        {advancedOpen && (
          <>
            <Field
              label="Session rate (£)"
              decimal
              value={fields.rate ?? ''}
              onChange={value => setFields(current => ({ ...current, rate: value }))}
            />
            <OptionPicker
              label="Payment status"
              title="Mark payment status"
              placeholder="Select status"
              value={fields.paymentStatus ?? 'Unpaid'}
              options={[
                { label: 'Unpaid', value: 'Unpaid' },
                { label: 'Paid', value: 'Paid' },
              ]}
              onChange={value => setFields(current => ({ ...current, paymentStatus: value }))}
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
          </>
        )}
        {error !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{error}</Text>
        )}
        {statusMessage !== '' && (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.success }}>{statusMessage}</Text>
        )}
        {editing && (
          <Button title="Cancel" secondary disabled={busy} onPress={resetForm} />
        )}
      </Card>
      </View>
    </Page>
  );
}
