import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import * as Crypto from 'expo-crypto';

import { Button, Card, FormSection, Field, Label, Page, s } from '../components/CoachUI';
import MonthCalendar, { monthStart } from '../components/bookings/MonthCalendar';
import { ClassScheduleCard, PtSessionCard } from '../components/bookings/ScheduleCards';
import { ClockTimePicker, DatePicker, OptionPicker } from '../components/TimePickers';
import ClassPayFields from '../components/records/ClassPayFields';
import { PaymentMethodPicker } from '../components/PaymentMethodPicker';
import { useAppTheme } from '../contexts/ThemeContext';
import { completeClass, Entry, Fields, list, remove, save, saveMany } from '../repositories/records';
import { cancelBookingReminder, scheduleClassReminder, scheduleOneHourReminder } from '../utils/bookingReminders';
import { refreshDailySummaries } from '../utils/dailySummary';
import {
  isValidDateKey as validDate,
  isValidTime,
  formatDate,
  parseDateKey,
  startTimestamp,
  toDateKey as dateKey,
} from '../utils/dates';
import { cancelScheduleEntry, markPtAttendance, markPtPaid, restoreScheduleEntry, undoClassCompletion, undoPtCompletion } from '../utils/sessionActions';
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from '../utils/currency';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Linking from 'expo-linking';
import { buildIcs, scheduleEvents } from '../utils/ics';
import {
  findBookingClassConflict,
  findBookingConflict,
  findClassBookingConflict,
  findClassConflict,
  weeklyDates,
} from '../utils/bookingSchedule';
import { classPay } from '../utils/classPay';
import { addDays, packageStudent, ptPackageStatus } from '../utils/coaching';
import { hapticError, hapticSuccess } from '../utils/haptics';
import { useFeedback } from '../contexts/FeedbackContext';
import {
  applyTemplate,
  deleteTemplate,
  getTemplates,
  ReusableTemplate,
  saveTemplate,
} from '../repositories/templateRepository';
import { getCombos } from '../repositories/comboRepository';
import { addScheduleEntryToCalendar, ScheduleEntryType, syncScheduleCalendarEvent, removeScheduleCalendarEvent, pullScheduleCalendarChanges } from '../utils/calendarIntegration';
import { validateAvailability } from '../utils/schedulingPolicies';
import { coachAssistant } from '../services/coachAssistant';
import { buildPublicSlots, publishPublicSlots, publicBookingRequests, reviewPublicBookingRequest, rotatePublicBookingLink } from '../services/publicBooking';

function startsWithinOneHour(booking: { date: string; time: string }) {
  const startsAt = startTimestamp(booking.date, booking.time);
  if (startsAt === undefined) return false;
  const reminderAt = startsAt - 60 * 60 * 1000;
  return startsAt > Date.now() && reminderAt <= Date.now();
}

function minutesDifference(start: string, end: string) {
  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return toMinutes(end) - toMinutes(start);
}

function emptyFields(date: string): Fields {
  return { client: '', date, time: '09:00', duration: '60', notes: '' };
}

function emptyClassFields(date: string): Fields {
  return {
    name: '',
    date,
    startTime: '09:00',
    endTime: '10:00',
    classReminderEnabled: 'false',
    classReminderMinutes: '60',
    rosterStudentIds: '[]',
    notes: '',
  };
}

export default function Bookings() {
  const { colors } = useAppTheme();
  const showFeedback = useFeedback();
  const today = dateKey(new Date());
  const { id: recordIdParam, create: createParam } = useLocalSearchParams<{
    id?: string;
    create?: string;
  }>();
  const recordId = typeof recordIdParam === 'string' ? recordIdParam : '';
  const openCreateForm = createParam === 'true';
  const [bookings, setBookings] = useState<Entry[]>([]);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [classes, setClasses] = useState<Entry[]>([]);
  const [students, setStudents] = useState<Entry[]>([]);
  const [packages, setPackages] = useState<Entry[]>([]);
  const [coachName, setCoachName] = useState('');
  const [coachProfileLoaded, setCoachProfileLoaded] = useState(false);
  const [coachProfileError, setCoachProfileError] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [coachSettings, setCoachSettings] = useState<Fields>({});
  const [bookingRequests, setBookingRequests] = useState<Entry[]>([]);
  const [ptAvailability, setPtAvailability] = useState<Entry[]>([]);
  const [availabilityStart, setAvailabilityStart] = useState('09:00');
  const [availabilityEnd, setAvailabilityEnd] = useState('17:00');
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [fields, setFields] = useState<Fields>(() => emptyFields(today));
  const [baselineFields, setBaselineFields] = useState<Fields>({ ...emptyFields(today) });
  const [bookingType, setBookingType] = useState<'PT' | 'Class'>('PT');
  const [editing, setEditing] = useState<string>();
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [classError, setClassError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [recentlyDeleted, setRecentlyDeleted] = useState<Entry>();
  const [recentlyDeletedKind, setRecentlyDeletedKind] = useState<'bookings' | 'classes'>('bookings');
  const [showCalendar, setShowCalendar] = useState(true);
  const [agendaSpan, setAgendaSpan] = useState<'day' | 'week'>('day');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [applyCostToSeries, setApplyCostToSeries] = useState(false);
  const [bookingTemplates, setBookingTemplates] = useState<ReusableTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [clientColourFilter, setClientColourFilter] = useState('all');
  const [planLibrary, setPlanLibrary] = useState<
    { value: string; label: string; line: string }[]
  >([]);
  const [planLibraryError, setPlanLibraryError] = useState('');
  const pageRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const formOffset = useRef(0);
  const hasUnsavedChanges =
    JSON.stringify(fields) !== JSON.stringify(baselineFields) ||
    repeatWeekly ||
    applyCostToSeries;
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
    setError('');
    try {
      const [savedBookings, savedStudents, savedPackages] = await Promise.all([
        list('bookings'),
        list('students'),
        list('packages'),
      ]);
      const calendarUpdatedBookings = await Promise.all(savedBookings.map(async booking => {
        if (!booking.fields.calendarEventId || ['Completed', 'Cancelled'].includes(booking.fields.status ?? '')) return booking;
        try {
          const fields = await pullScheduleCalendarChanges(booking, 'PT');
          if (!fields || JSON.stringify(fields) === JSON.stringify(booking.fields)) return booking;
          await save('bookings', fields, booking.id);
          return { ...booking, fields };
        } catch (cause) {
          setError(current => current || `Could not refresh a linked calendar event: ${String(cause)}`);
          return booking;
        }
      }));
      setBookings(calendarUpdatedBookings);
      setStudents(savedStudents);
      setPackages(savedPackages);
      setBookingsLoaded(true);
    } catch (e) {
      setError(String(e));
      setBookingsLoaded(true);
    }
    setCoachProfileLoaded(false);
    try {
      const rows = await list('settings');
      const profile = rows.find(row => row.id === 'timer-defaults') ?? rows[0];
      setCoachName(profile?.fields.coachName?.trim() ?? '');
      setCurrency(profile?.fields.currency ?? 'GBP');
      setCoachSettings(profile?.fields ?? {});
      setCoachProfileError('');
      setCoachProfileLoaded(true);
    } catch (e) {
      setCoachName('');
      setCoachProfileError(String(e));
    }
    try {
      setClassError('');
      const savedClasses = await list('classes');
      setClasses(await Promise.all(savedClasses.map(async classEntry => {
        if (!classEntry.fields.calendarEventId || ['Completed', 'Cancelled'].includes(classEntry.fields.status ?? '')) return classEntry;
        try {
          const fields = await pullScheduleCalendarChanges(classEntry, 'Class');
          if (!fields || JSON.stringify(fields) === JSON.stringify(classEntry.fields)) return classEntry;
          await save('classes', fields, classEntry.id);
          return { ...classEntry, fields };
        } catch (cause) {
          setClassError(`Could not refresh a linked calendar event: ${String(cause)}`);
          return classEntry;
        }
      })));
    } catch (e) {
      setClasses([]);
      setClassError(String(e));
    } finally {
      setClassesLoaded(true);
    }
    try {
      setBookingTemplates(await getTemplates('bookings'));
    } catch (e) {
      setError(String(e));
    }
    try {
      const [savedDrills, savedCombos] = await Promise.all([
        list('drills'),
        getCombos(),
      ]);
      setPlanLibrary([
        ...savedDrills.flatMap(drill => drill.fields.name
          ? [{
              value: `drill:${drill.id}`,
              label: `Drill: ${drill.fields.name}`,
              line: `${drill.fields.name}${drill.fields.duration ? ` (${drill.fields.duration} min)` : ''}`,
            }]
          : []),
        ...savedCombos.map(combo => ({
          value: `combo:${combo.id}`,
          label: `Combo: ${combo.name}`,
          line: `${combo.name}: ${combo.techniques.join(' - ')}`,
        })),
      ]);
      setPlanLibraryError('');
    } catch (cause) {
      setPlanLibrary([]);
      setPlanLibraryError(String(cause));
    }
    try {
      const localRequests = await list('booking-requests');
      const remote = await publicBookingRequests().catch(() => []);
      setBookingRequests([
        ...localRequests,
        ...remote.map(request => {
          const start = new Date((request.slot as { starts_at: string }).starts_at);
          const end = new Date((request.slot as { ends_at: string }).ends_at);
          return {
            id: String(request.id),
            createdAt: String(request.created_at),
            fields: {
              client: String(request.client_name),
              contact: String(request.contact),
              notes: String(request.notes ?? ''),
              date: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`,
              time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
              duration: String(Math.round((end.getTime() - start.getTime()) / 60_000)),
              status: 'Pending',
              publicRequest: 'true',
            },
          } satisfies Entry;
        }),
      ]);
    } catch (cause) {
      setError(String(cause));
    }
    try {
      const savedAvailability = await list('pt-availability');
      setPtAvailability(await Promise.all(savedAvailability.map(async window => {
        if (!window.fields.calendarEventId || window.fields.status === 'Cancelled') return window;
        try {
          const fields = await pullScheduleCalendarChanges(window, 'Availability');
          if (!fields || JSON.stringify(fields) === JSON.stringify(window.fields)) return window;
          await save('pt-availability', fields, window.id);
          return { ...window, fields };
        } catch {
          return window;
        }
      })));
    } catch (cause) {
      setError(String(cause));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  const pullToRefresh = () => {
    setRefreshing(true);
    void refresh().finally(() => setRefreshing(false));
  };

  useEffect(() => {
    if (bookingsLoaded) refreshDailySummaries();
  }, [bookingsLoaded, bookings, classes]);
  const openedCreateForm = useRef(false);
  useEffect(() => {
    if (!openCreateForm || !bookingsLoaded || openedCreateForm.current) return;
    openedCreateForm.current = true;
    requestAnimationFrame(() => {
      pageRef.current?.scrollTo({ y: formOffset.current, animated: false });
    });
  }, [bookingsLoaded, openCreateForm]);

  const bookingsPerDay = useMemo(() => bookings.filter(booking => booking.fields.status !== 'Cancelled').reduce<Record<string, number>>((counts, booking) => {
    const date = booking.fields.date;
    if (date) counts[date] = (counts[date] ?? 0) + 1;
    return counts;
  }, {}), [bookings]);

  const classesPerDay = useMemo(() => classes.filter(entry => entry.fields.status !== 'Cancelled').reduce<Record<string, number>>((counts, classEntry) => {
    const date = classEntry.fields.date;
    if (date) counts[date] = (counts[date] ?? 0) + 1;
    return counts;
  }, {}), [classes]);
  const availabilityPerDay = useMemo(() => ptAvailability
    .filter(entry => entry.fields.status !== 'Cancelled')
    .reduce<Record<string, number>>((counts, entry) => {
      const date = entry.fields.date;
      if (date) counts[date] = (counts[date] ?? 0) + 1;
      return counts;
    }, {}), [ptAvailability]);
  const bookingColorsPerDay = useMemo(() => {
    const result: Record<string, string[]> = {};
    bookings.filter(booking => booking.fields.status !== 'Cancelled').forEach(booking => {
      const date = booking.fields.date;
      if (!date) return;
      const student = students.find(row =>
        row.id === booking.fields.clientId ||
        row.fields.name?.trim().toLowerCase() === booking.fields.client?.trim().toLowerCase()
      );
      const color = booking.fields.calendarColor || student?.fields.calendarColor || '#3B82F6';
      result[date] = [...(result[date] ?? []), color];
    });
    return result;
  }, [bookings, students]);

  const clients = useMemo(() => students
    .map(student => ({
      id: student.id,
      name: student.fields.name?.trim() ?? '',
      color: student.fields.calendarColor || '#3B82F6',
    }))
    .filter(client => client.name !== ''),
  [students]);

  const selectedStudent = students.find(student =>
    student.id === fields.clientId ||
    student.fields.name?.trim().toLowerCase() === fields.client?.trim().toLowerCase()
  );
  const selectedPackage = selectedStudent
    ? ptPackageStatus(bookings, packageStudent(selectedStudent, packages))
    : undefined;
  const selectedPackageStudent = selectedStudent
    ? packageStudent(selectedStudent, packages)
    : undefined;

  const agendaEnd = addDays(selectedDate, agendaSpan === 'week' ? 6 : 0);
  const selectedBookings = useMemo(() => bookings
    .filter(booking =>
      Boolean(booking.fields.date && booking.fields.date >= selectedDate && booking.fields.date <= agendaEnd)
    )
    .filter(booking => clientColourFilter === 'all' ||
      (booking.fields.calendarColor || students.find(student =>
        student.id === booking.fields.clientId ||
        student.fields.name?.trim().toLowerCase() === booking.fields.client?.trim().toLowerCase()
      )?.fields.calendarColor || '#3B82F6') === clientColourFilter)
    .sort((left, right) => (left.fields.time ?? '').localeCompare(right.fields.time ?? '')),
  [bookings, clientColourFilter, selectedDate, agendaEnd, students]);

  const selectedClasses = useMemo(() => classes
    .filter(classEntry =>
      Boolean(classEntry.fields.date && classEntry.fields.date >= selectedDate && classEntry.fields.date <= agendaEnd)
    )
    .sort((left, right) =>
      (left.fields.startTime ?? left.fields.time ?? '').localeCompare(
        right.fields.startTime ?? right.fields.time ?? ''
      )
    ),
  [classes, selectedDate, agendaEnd]);
  const selectedAvailability = useMemo(() => ptAvailability
    .filter(entry => entry.fields.date === selectedDate && entry.fields.status !== 'Cancelled')
    .sort((left, right) => (left.fields.startTime ?? '').localeCompare(right.fields.startTime ?? '')),
  [ptAvailability, selectedDate]);

  const selectedSchedule = useMemo(() => [
    ...selectedBookings.map(booking => ({
      type: 'PT' as const,
      id: booking.id,
      date: booking.fields.date ?? '',
      time: booking.fields.time ?? '',
      booking,
    })),
    ...selectedClasses.map(classEntry => ({
      type: 'Class' as const,
      id: classEntry.id,
      date: classEntry.fields.date ?? '',
      time: classEntry.fields.startTime ?? classEntry.fields.time ?? '',
      classEntry,
    })),
  ].sort((left, right) =>
    left.date.localeCompare(right.date) || left.time.localeCompare(right.time)
  ),
  [selectedBookings, selectedClasses]);

  const daySchedule = selectedSchedule.filter(item => item.date === selectedDate);
  const timelineEvents = useMemo(() => daySchedule.flatMap(item => {
    const startText = item.time;
    const validStart = /^\d{2}:\d{2}$/.test(startText);
    if (!validStart) return [];
    const start = Number(startText.slice(0, 2)) * 60 + Number(startText.slice(3));
    const end = item.type === 'Class'
      ? (() => {
          const endText = item.classEntry.fields.endTime ?? '';
          return /^\d{2}:\d{2}$/.test(endText)
            ? Number(endText.slice(0, 2)) * 60 + Number(endText.slice(3))
            : start + 60;
        })()
      : start + Math.max(1, Number(item.booking.fields.duration) || 60);
    return [{
      id: item.id,
      type: item.type,
      title: item.type === 'Class'
        ? item.classEntry.fields.name ?? 'Class'
        : item.booking.fields.client ?? 'PT session',
      start,
      end,
      color: item.type === 'Class'
        ? '#EAB308'
        : item.booking.fields.calendarColor || '#3B82F6',
    }];
  }).map((event, index, all) => ({
    ...event,
    conflict: all.some((other, otherIndex) =>
      otherIndex !== index && event.start < other.end && other.start < event.end
    ),
  })), [daySchedule]);

  const liveConflict = useMemo(() => {
    if (bookingType === 'Class') {
      if (!fields.date || !fields.startTime || !fields.endTime) return '';
      const candidate = { id: editing ?? 'draft', fields };
      try {
        const classConflict = findClassConflict(classes, candidate, editing);
        if (classConflict) {
          return `Conflicts with ${classConflict.conflict.fields.name ?? 'another class'} at ${classConflict.conflict.fields.startTime ?? 'this time'}.`;
        }
        const bookingConflict = findClassBookingConflict(bookings, candidate);
        return bookingConflict
          ? `Conflicts with ${bookingConflict.conflict.fields.client ?? 'a PT session'} at ${bookingConflict.conflict.fields.time ?? 'this time'}.`
          : '';
      } catch {
        return '';
      }
    }
    if (!fields.date || !fields.time || !fields.duration) return '';
    const duration = Number(fields.duration);
    if (!validDate(fields.date) || !isValidTime(fields.time) || !Number.isInteger(duration) || duration < 1) {
      return '';
    }
    const candidate = {
      id: editing ?? 'draft',
      fields: { ...fields, duration: String(duration) },
    };
    try {
      const bookingConflict = findBookingConflict(bookings, [candidate], editing);
      if (bookingConflict) {
        return `Conflicts with ${bookingConflict.conflict.fields.client ?? 'another PT session'} at ${bookingConflict.conflict.fields.time ?? 'this time'}.`;
      }
    } catch {
      return '';
    }
    const classConflict = findBookingClassConflict(classes, [candidate]);
    return classConflict
      ? `Conflicts with ${classConflict.conflict.fields.name ?? 'a class'} at ${classConflict.conflict.fields.startTime ?? classConflict.conflict.fields.time ?? 'this time'}.`
      : '';
  }, [bookingType, bookings, classes, editing, fields]);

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
      .then(() => {
        hapticSuccess();
        return refresh();
      })
      .catch(e => {
        hapticError();
        setError(String(e));
      })
      .finally(() => setBusy(false));
  };

  const resetForm = () => {
    const nextFields = bookingType === 'Class'
      ? emptyClassFields(selectedDate)
      : emptyFields(selectedDate);
    setEditing(undefined);
    setRepeatWeekly(false);
    setApplyCostToSeries(false);
    setFields(nextFields);
    setBaselineFields(nextFields);
    setError('');
    setStatusMessage('');
  };

  const submit = () => {
    if (bookingType === 'Class') {
      submitClass();
      return;
    }
    setStatusMessage('');
    if (editing) {
      const changedKeys = Array.from(new Set([
        ...Object.keys(baselineFields),
        ...Object.keys(fields),
      ])).filter(key => fields[key] !== baselineFields[key]);
      if (
        changedKeys.length > 0 &&
        changedKeys.every(key => key === 'paymentMethod')
      ) {
        setBusy(true);
        void save('bookings', { ...baselineFields, paymentMethod: fields.paymentMethod }, editing)
          .then(async () => {
            await refresh();
            resetForm();
            setStatusMessage('Payment method updated.');
          })
          .catch(cause => {
            hapticError();
            setError(String(cause));
          })
          .finally(() => setBusy(false));
        return;
      }
    }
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
    if (
      !editing &&
      selectedPackage &&
      selectedPackage.remaining <= 0 &&
      fields.paymentSource === 'package'
    ) {
      setError('This student has no PT package credits remaining. Add a package purchase or book as an individual session.');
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
        sessionGoal: fields.sessionGoal?.trim() ?? '',
        warmup: fields.warmup?.trim() ?? '',
        drills: fields.drills?.trim() ?? '',
        sparring: fields.sparring?.trim() ?? '',
        ...(fields.rate?.trim() ? { rate: fields.rate.trim() } : {}),
        ...(fields.paymentStatus ? { paymentStatus: fields.paymentStatus } : {}),
        ...(fields.paymentMethod ? { paymentMethod: fields.paymentMethod } : {}),
        ...(fields.paymentStatus === 'Paid' || fields.paymentStatus === 'Partial'
          ? { paidAt: fields.paidAt || new Date().toISOString() }
          : {}),
        ...(fields.amountPaid ? { amountPaid: fields.amountPaid } : {}),
        ...(fields.paymentSource ? { paymentSource: fields.paymentSource } : {}),
        coach: coachName,
        ...(fields.clientId ? { clientId: fields.clientId } : {}),
        ...(fields.calendarColor ? { calendarColor: fields.calendarColor } : {}),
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
    for (const occurrence of proposed) {
      const availabilityError = validateAvailability(
        occurrence.fields.date,
        occurrence.fields.time,
        new Date((startTimestamp(occurrence.fields.date, occurrence.fields.time) ?? 0) + duration * 60_000)
          .toTimeString().slice(0, 5),
        coachSettings,
        Date.now(),
        ptAvailability
      );
      if (availabilityError) {
        setError(availabilityError);
        return;
      }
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
              if (applyCostToSeries && fields.seriesId && fields.rate?.trim()) {
                const seriesEntries = bookings
                  .filter(booking => booking.fields.seriesId === fields.seriesId)
                  .map(booking => ({
                    id: booking.id,
                    fields: booking.id === editing
                      ? proposed[0].fields
                      : { ...booking.fields, rate: fields.rate!.trim() },
                  }));
                await saveMany('bookings', seriesEntries);
              } else {
                await save('bookings', proposed[0].fields, editing);
              }
        } else {
          await saveMany('bookings', proposed);
        }
        for (const entry of proposed) {
          await syncScheduleCalendarEvent(entry, 'PT', coachName);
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
        setApplyCostToSeries(false);
        const nextFields = emptyFields(date);
        setFields(nextFields);
        setBaselineFields(nextFields);
        hapticSuccess();
        showFeedback({ message: editing ? 'PT booking updated.' : 'PT booking saved.', tone: 'success' });
        await refresh();
        if (editing) setStatusMessage('PT booking updated.');
        if (reminderWarning) {
          setError(current => current ? `${current} ${reminderWarning}` : reminderWarning);
        }
      } catch (e) {
        hapticError();
        showFeedback({ message: String(e), tone: 'error' });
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

  const submitClass = () => {
    const name = fields.name?.trim() ?? '';
    const date = fields.date?.trim() ?? '';
    const startTime = fields.startTime?.trim() ?? '';
    const endTime = fields.endTime?.trim() ?? '';
    if (!name) {
      setError('Enter a class name.');
      return;
    }
    if (!validDate(date) || !isValidTime(startTime) || !isValidTime(endTime) || startTime >= endTime) {
      setError('Enter a valid date and an end time later than the start time.');
      return;
    }
    const pay = classPay(fields);
    if (pay.kind === 'invalid') {
      setError(pay.error);
      return;
    }
    if (!classesLoaded || !bookingsLoaded) {
      setError('Loading schedules. Try saving this class again in a moment.');
      return;
    }
    let dates: string[];
    try {
      dates = weeklyDates(date, repeatWeekly ? 4 : 1);
    } catch (cause) {
      setError(String(cause));
      return;
    }
    const seriesId = dates.length > 1 ? Crypto.randomUUID() : undefined;
    const entries: { id: string; fields: Fields }[] = dates.map((occurrenceDate, index) => ({
      id: Crypto.randomUUID(),
      fields: {
        ...fields,
        name,
        date: occurrenceDate,
        coach: coachName,
        startTime,
        endTime,
        status: 'Planned',
        ...(seriesId ? {
          seriesId,
          seriesIndex: String(index + 1),
          seriesCount: String(dates.length),
        } : {}),
      },
    }));
    entries.forEach(entry => {
      delete entry.fields.calendarEventId;
      delete entry.fields.calendarId;
    });
    try {
      for (const entry of entries) {
        const classConflict = findClassConflict(classes, entry);
        if (classConflict) {
          setError(`This class overlaps ${classConflict.conflict.fields.name ?? 'another class'} on ${entry.fields.date}.`);
          return;
        }
        const availabilityError = validateAvailability(date, startTime, endTime, coachSettings);
        if (availabilityError) {
          setError(availabilityError);
          return;
        }
        const bookingConflict = findClassBookingConflict(bookings, entry);
        if (bookingConflict) {
          setError(`This class overlaps ${bookingConflict.conflict.fields.client ?? 'a PT session'} on ${entry.fields.date}.`);
          return;
        }
      }
    } catch (cause) {
      setError(String(cause));
      return;
    }
    setBusy(true);
    void (async () => {
      try {
        if (fields.classReminderEnabled === 'true') {
          for (const entry of entries) {
            const notificationId = await scheduleClassReminder({
              id: entry.id,
              name,
              date: entry.fields.date,
              time: startTime,
              minutesBefore: Number(fields.classReminderMinutes ?? '60'),
            });
            if (notificationId) entry.fields.classNotificationId = notificationId;
          }
        }
        await saveMany('classes', entries);
        for (const entry of entries) await syncScheduleCalendarEvent(entry, 'Class', coachName);
        const nextFields = emptyClassFields(date);
        setFields(nextFields);
        setBaselineFields(nextFields);
        setRepeatWeekly(false);
        setStatusMessage(entries.length > 1 ? `Created ${entries.length} weekly classes.` : 'Class booked.');
        setError('');
        hapticSuccess();
        showFeedback({
          message: entries.length > 1 ? `${entries.length} weekly classes saved.` : 'Class booked.',
          tone: 'success',
        });
        await refresh();
      } catch (cause) {
        hapticError();
        showFeedback({ message: String(cause), tone: 'error' });
        setError(String(cause));
      } finally {
        setBusy(false);
      }
    })();
  };

  const editBooking = (booking: Entry) => {
    const nextFields = { ...booking.fields };
    setApplyCostToSeries(false);
    setEditing(booking.id);
    setAdvancedOpen(true);
    setFields(nextFields);
    setBaselineFields(nextFields);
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

  const cancelPtSeries = () => {
    if (!fields.seriesId) return;
    const series = bookings.filter(booking => booking.fields.seriesId === fields.seriesId);
    if (series.length === 0) return;
    Alert.alert(
      'Cancel weekly block?',
      `Cancel all ${series.length} sessions in this block? Existing costs and attendance will be retained.`,
      [
        { text: 'Keep block', style: 'cancel' },
        {
          text: 'Cancel block',
          style: 'destructive',
          onPress: () => runSessionAction(async () => {
            const snapshots = series.map(entry => entry.fields);
            await Promise.all(series.map(entry =>
              cancelBookingReminder(entry.fields.notificationId).catch(() => undefined)
            ));
            for (const entry of series) await removeScheduleCalendarEvent(entry);
            await saveMany('bookings', series.map(entry => {
              const next: Fields = { ...entry.fields, status: 'Cancelled' };
              delete next.notificationId;
              delete next.calendarEventId;
              delete next.calendarId;
              return { id: entry.id, fields: next };
            }));
            showFeedback({
              message: `${series.length} PT sessions cancelled.`,
              actionLabel: 'Undo',
              onAction: async () => {
                await saveMany('bookings', series.map((entry, index) => ({
                  id: entry.id,
                  fields: snapshots[index],
                })));
                await refresh();
              },
            });
          }),
        },
      ]
    );
  };

  const duplicateBooking = (booking: Entry) => {
    setEditing(undefined);
    setAdvancedOpen(true);
    const copied: Fields = { ...booking.fields, date: selectedDate };
    delete copied.calendarEventId;
    delete copied.calendarId;
    setFields(copied);
    setRepeatWeekly(false);
    setStatusMessage('Booking copied. Choose a date and time, then save it.');
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const addToPtPlan = (value: string) => {
    const item = planLibrary.find(entry => entry.value === value);
    if (!item) return;
    setFields(current => ({
      ...current,
      drills: `${current.drills ? `${current.drills}\n` : ''}- ${value.startsWith('combo:') ? 'Combo: ' : ''}${item.line}`,
    }));
  };

  const openedBookingId = useRef('');
  useEffect(() => {
    if (!recordId || !bookingsLoaded || openedBookingId.current === recordId) return;
    openedBookingId.current = recordId;
    const booking = bookings.find((entry) => entry.id === recordId);
    if (booking) setTimeout(() => editBooking(booking), 0);
    else setTimeout(() => setError('The selected booking could not be found.'), 0);
  }, [recordId, bookingsLoaded, bookings]);

  const confirmDelete = (booking: Entry) => {
    Alert.alert('Delete booking?', 'You can undo this while the booking screen remains open.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          void removeScheduleCalendarEvent(booking)
            .then(() => remove('bookings', booking.id))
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
              setRecentlyDeletedKind('bookings');
              showFeedback({
                message: 'PT booking deleted.',
                actionLabel: 'Undo',
                onAction: async () => {
                  await save(recentlyDeletedKind, booking.fields, booking.id);
                  await refresh();
                },
              });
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

  const duplicateClass = (classEntry: Entry) => {
    setBookingType('Class');
    setEditing(undefined);
    setAdvancedOpen(true);
    const copied: Fields = { ...classEntry.fields, date: selectedDate, status: 'Planned' };
    delete copied.classNotificationId;
    delete copied.calendarEventId;
    delete copied.calendarId;
    setFields(copied);
    setStatusMessage('Class copied. Choose a date and time, then book it.');
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const confirmDeleteClass = (classEntry: Entry) => {
    Alert.alert('Delete class?', 'The class will be removed from the schedule.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => runSessionAction(async () => {
          await removeScheduleCalendarEvent(classEntry);
          await remove('classes', classEntry.id);
          await cancelBookingReminder(classEntry.fields.classNotificationId);
          setRecentlyDeleted(classEntry);
          setRecentlyDeletedKind('classes');
        }),
      },
    ]);
  };

  const completeScheduledClass = (classEntry: Entry) => {
    runSessionAction(async () => {
      const historyFields: Fields = {
        ...classEntry.fields,
        date: new Date().toISOString(),
        source: 'Class',
      };
      const completedFields: Fields = {
        ...classEntry.fields,
        status: 'Completed',
        classReminderEnabled: 'false',
      };
      delete historyFields.classNotificationId;
      delete completedFields.classNotificationId;
      await completeClass(
        classEntry.id,
        completedFields,
        `class-${classEntry.id}`,
        historyFields
      );
      await cancelBookingReminder(classEntry.fields.classNotificationId).catch(() => undefined);
    });
  };

  const undoDelete = async () => {
    if (!recentlyDeleted) return;
    setBusy(true);
    try {
      const restored: Fields = { ...recentlyDeleted.fields };
      delete restored.notificationId;
      delete restored.classNotificationId;
      delete restored.calendarEventId;
      delete restored.calendarId;
      if (
        recentlyDeletedKind === 'bookings' &&
        restored.client &&
        restored.date &&
        restored.time &&
        !['Completed', 'Cancelled'].includes(restored.status ?? '')
      ) {
        const notificationId = await scheduleOneHourReminder({
          id: recentlyDeleted.id,
          client: restored.client,
          date: restored.date,
          time: restored.time,
        });
        if (notificationId) restored.notificationId = notificationId;
      } else if (
        recentlyDeletedKind === 'classes' &&
        restored.classReminderEnabled === 'true' &&
        restored.date &&
        (restored.startTime || restored.time) &&
        restored.status !== 'Completed'
      ) {
        const notificationId = await scheduleClassReminder({
          id: recentlyDeleted.id,
          name: restored.name || 'Class',
          date: restored.date,
          time: (restored.startTime || restored.time) as string,
          minutesBefore: Number(restored.classReminderMinutes || '60'),
        });
        if (notificationId) restored.classNotificationId = notificationId;
      }
      await save(recentlyDeletedKind, restored, recentlyDeleted.id);
      setRecentlyDeleted(undefined);
      setStatusMessage('Booking restored.');
      await refresh();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const shareReceipt = async (booking: Entry) => {
    const amount = parsePaymentAmount(booking.fields.rate);
    if (amount === undefined) throw new Error('Add a valid rate before sharing a receipt.');
    await Share.share({
      title: 'PT session receipt',
      message: [
        'CombatCoach PT receipt',
        `Client: ${booking.fields.client ?? 'PT client'}`,
        `Date: ${booking.fields.date ?? 'Not set'}`,
        `Time: ${booking.fields.time ?? 'Not set'}`,
        `Amount: ${formatCurrency(amount, getCurrencyCode(currency))}`,
        'Status: Paid',
        coachName ? `Coach: ${coachName}` : undefined,
      ].filter(Boolean).join('\n'),
    });
  };

  const moveBookingNextDay = (booking: Entry) => runSessionAction(async () => {
    // Reuse the normal conflict checks before changing dates or rescheduling notifications.
    const nextDate = addDays(booking.fields.date ?? today, 1);
    const candidate: { id: string; fields: Fields } = {
      id: booking.id,
      fields: { ...booking.fields, date: nextDate },
    };
    const bookingConflict = findBookingConflict(bookings, [candidate], booking.id);
    if (bookingConflict) {
      throw new Error(`Cannot move: overlaps ${bookingConflict.conflict.fields.client ?? 'another PT session'}.`);
    }
    const classConflict = findBookingClassConflict(classes, [candidate]);
    if (classConflict) {
      throw new Error(`Cannot move: overlaps ${classConflict.conflict.fields.name ?? 'a class'}.`);
    }
    await cancelBookingReminder(booking.fields.notificationId).catch(() => undefined);
    const notificationId = await scheduleOneHourReminder({
      id: booking.id,
      client: candidate.fields.client ?? '',
      date: nextDate,
      time: candidate.fields.time ?? '',
    });
    const nextFields: Fields = { ...candidate.fields };
    delete nextFields.notificationId;
    if (notificationId) nextFields.notificationId = notificationId;
    await save('bookings', nextFields, booking.id);
    await syncScheduleCalendarEvent({ id: booking.id, fields: nextFields }, 'PT', coachName);
  });

  const moveClassNextDay = (classEntry: Entry) => runSessionAction(async () => {
    // Move classes as a single action and rebuild the reminder with the same lead time.
    const nextDate = addDays(classEntry.fields.date ?? today, 1);
    const candidate: { id: string; fields: Fields } = {
      id: classEntry.id,
      fields: { ...classEntry.fields, date: nextDate },
    };
    const classConflict = findClassConflict(classes, candidate, classEntry.id);
    if (classConflict) {
      throw new Error(`Cannot move: overlaps ${classConflict.conflict.fields.name ?? 'another class'}.`);
    }
    const bookingConflict = findClassBookingConflict(bookings, candidate);
    if (bookingConflict) {
      throw new Error(`Cannot move: overlaps ${bookingConflict.conflict.fields.client ?? 'a PT session'}.`);
    }
    await cancelBookingReminder(classEntry.fields.classNotificationId).catch(() => undefined);
    const nextFields: Fields = { ...candidate.fields };
    delete nextFields.classNotificationId;
    if (classEntry.fields.classReminderEnabled === 'true') {
      const notificationId = await scheduleClassReminder({
        id: classEntry.id,
        name: nextFields.name ?? 'Class',
        date: nextDate,
        time: nextFields.startTime ?? nextFields.time ?? '',
        minutesBefore: Number(nextFields.classReminderMinutes ?? '60'),
      });
      if (notificationId) nextFields.classNotificationId = notificationId;
    }
    await save('classes', nextFields, classEntry.id);
    await syncScheduleCalendarEvent({ id: classEntry.id, fields: nextFields }, 'Class', coachName);
  });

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

  const addToCalendar = async (entry: Entry, type: ScheduleEntryType) => {
    setBusy(true);
    setError('');
    try {
      const result = await addScheduleEntryToCalendar(entry, type, coachName);
      await save(type === 'PT' ? 'bookings' : 'classes', {
        ...entry.fields,
        calendarEventId: result.id,
        calendarId: result.calendarId,
      }, entry.id);
      setStatusMessage('Session linked to your device calendar.');
      hapticSuccess();
      await refresh();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const savePtAvailability = async () => {
    if (!validDate(selectedDate) || !isValidTime(availabilityStart) || !isValidTime(availabilityEnd) || availabilityEnd <= availabilityStart) {
      setError('Choose a valid date and an end time later than the start time.');
      return;
    }
    const overlapsAvailability = ptAvailability.some(window =>
      window.fields.date === selectedDate &&
      window.fields.status !== 'Cancelled' &&
      (window.fields.startTime ?? '23:59') < availabilityEnd &&
      (window.fields.endTime ?? '00:00') > availabilityStart
    );
    if (overlapsAvailability) {
      setError('This overlaps another PT availability block on the selected date.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const id = Crypto.randomUUID();
      const entry: Entry = {
        id,
        createdAt: new Date().toISOString(),
        fields: {
          date: selectedDate,
          startTime: availabilityStart,
          endTime: availabilityEnd,
          duration: String(minutesDifference(availabilityStart, availabilityEnd)),
          status: 'Available',
          coach: coachName,
        },
      };
      await save('pt-availability', entry.fields, id);
      try {
        const calendar = await addScheduleEntryToCalendar(entry, 'Availability', coachName);
        await save('pt-availability', {
          ...entry.fields,
          calendarEventId: calendar.id,
          calendarId: calendar.calendarId,
        }, id);
      } catch (calendarError) {
        setError(`Availability saved, but it was not linked to your device calendar: ${String(calendarError)}`);
      }
      setStatusMessage('PT availability added.');
      await refresh();
      hapticSuccess();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const publishSelfBooking = async () => {
    setBusy(true);
    try {
      const token = await rotatePublicBookingLink(coachName || 'Coach');
      const slotCount = await publishPublicSlots(
        buildPublicSlots(coachSettings, bookings, classes, new Date(), ptAvailability)
      );
      const base = process.env.EXPO_PUBLIC_BOOKING_URL || Linking.createURL('/booking-request');
      const separator = base.includes('?') ? '&' : '?';
      const link = `${base}${separator}token=${encodeURIComponent(token)}`;
      await Share.share({ title: 'Book a session', message: `${slotCount} times available: ${link}` });
      setStatusMessage(`Published ${slotCount} self-booking times.`);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      scrollRef={pageRef}
      refreshing={refreshing}
      onRefresh={pullToRefresh}
      footer={
        <Button
          title={busy
            ? 'Saving on this device…'
            : bookingType === 'Class' ? 'Book class' : editing ? 'Update booking' : 'Book session'}
          disabled={busy}
          accessibilityState={{ busy }}
          onPress={submit}
        />
      }
    >
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['PT', 'Class'] as const).map(type => (
          <Button
            key={type}
            title={type === 'PT' ? 'Book PT session' : 'Book class'}
            secondary={bookingType !== type}
            accessibilityState={{ selected: bookingType === type }}
            onPress={() => {
              setBookingType(type);
              setEditing(undefined);
              setRepeatWeekly(false);
              setFields(type === 'Class' ? emptyClassFields(selectedDate) : emptyFields(selectedDate));
              setError('');
              setStatusMessage('');
            }}
          />
        ))}
      </View>

      <Button
        title={showCalendar ? 'Switch to agenda view' : 'Switch to calendar view'}
        secondary
        onPress={() => setShowCalendar(current => !current)}
      />
      <View style={s.row}>
        <Button
          title="Day agenda"
          secondary={agendaSpan !== 'day'}
          accessibilityState={{ selected: agendaSpan === 'day' }}
          onPress={() => setAgendaSpan('day')}
        />
        <Button
          title="Next 7 days"
          secondary={agendaSpan !== 'week'}
          accessibilityState={{ selected: agendaSpan === 'week' }}
          onPress={() => setAgendaSpan('week')}
        />
      </View>
      {showCalendar && (
        <MonthCalendar
          month={month}
          selectedDate={selectedDate}
          bookingsPerDay={bookingsPerDay}
          bookingColorsPerDay={bookingColorsPerDay}
          classesPerDay={classesPerDay}
          availabilityPerDay={availabilityPerDay}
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

      <Label>
        {agendaSpan === 'day'
          ? `${formatDate(selectedDate, today)} schedule`
          : `${formatDate(selectedDate, today)} to ${formatDate(agendaEnd, today)}`}
      </Label>
      <Card flat>
        <FormSection
          title="Set PT availability"
          description="Explicit blocks override weekly public-booking hours for this date."
          collapsedSummary={selectedAvailability.length > 0 ? `${selectedAvailability.length} block${selectedAvailability.length === 1 ? '' : 's'}` : "None"}
          defaultOpen={selectedAvailability.length === 0}
        >
          <ClockTimePicker
            label="PT available from"
            value={availabilityStart}
            onChange={setAvailabilityStart}
          />
          <ClockTimePicker
            label="PT available until"
            value={availabilityEnd}
            onChange={setAvailabilityEnd}
          />
          <Button
            title={`Add PT availability for ${formatDate(selectedDate, today)}`}
            disabled={busy}
            onPress={() => void savePtAvailability()}
          />
          {selectedAvailability.map(window => (
            <Card key={window.id}>
              <Label>PT AVAILABLE · {window.fields.startTime}–{window.fields.endTime}</Label>
              <Label>{window.fields.calendarEventId ? 'Linked to device calendar' : 'In-app availability only'}</Label>
              <Button
                title="Remove availability"
                secondary
                disabled={busy}
                onPress={() => {
                  setBusy(true);
                  void removeScheduleCalendarEvent(window)
                    .then(() => remove('pt-availability', window.id))
                    .then(() => refresh())
                    .catch(cause => setError(String(cause)))
                    .finally(() => setBusy(false));
                }}
              />
            </Card>
          ))}
        </FormSection>
      </Card>
      {timelineEvents.length > 0 && (
        <Card>
          <Label>Day availability</Label>
          <View style={{ gap: 10 }}>
            {timelineEvents.map(event => {
              const dayStart = 6 * 60;
              const dayMinutes = 16 * 60;
              const left = Math.max(0, ((event.start - dayStart) / dayMinutes) * 100);
              const right = Math.min(100, ((event.end - dayStart) / dayMinutes) * 100);
              return (
                <View key={event.id} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {event.title}
                    </Text>
                    <Text style={{ color: event.conflict ? colors.accentText : colors.secondaryText }}>
                      {event.conflict ? 'Overlap' : 'Available'}
                    </Text>
                  </View>
                  <View style={{ height: 18, borderRadius: 9, backgroundColor: colors.input, overflow: 'hidden' }}>
                    <View
                      style={{
                        position: 'absolute',
                        left: `${left}%`,
                        width: `${Math.max(3, right - left)}%`,
                        top: 0,
                        bottom: 0,
                        backgroundColor: event.conflict ? colors.accentText : event.color,
                      }}
                    />
                  </View>
                </View>
              );
            })}
            <Text style={{ color: colors.secondaryText, fontSize: 12 }}>
              Timeline covers 06:00–22:00. Existing overlaps are highlighted before editing.
            </Text>
          </View>
        </Card>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[
          { label: 'All clients', value: 'all' },
          ...Array.from(new Set(students.map(student => student.fields.calendarColor).filter(Boolean)))
            .map(color => ({ label: 'Client colour', value: color as string })),
        ].map(option => (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: clientColourFilter === option.value }}
            onPress={() => setClientColourFilter(option.value)}
            style={{
              minHeight: 44,
              minWidth: 44,
              paddingHorizontal: 12,
              borderRadius: 22,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: clientColourFilter === option.value ? colors.primary : colors.secondaryButton,
              flexDirection: 'row',
              gap: 6,
            }}
          >
            {option.value !== 'all' && (
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: option.value }} />
            )}
            <Text style={{ color: clientColourFilter === option.value ? '#FFFFFF' : colors.text }}>
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {recentlyDeleted && (
        <Card>
          <Label>Deleted {recentlyDeleted.fields.client ?? 'booking'}.</Label>
          <Button title="Undo delete" secondary disabled={busy} onPress={() => void undoDelete()} />
        </Card>
      )}
      <Button title="Export calendar (.ics)" secondary disabled={busy} onPress={() => void exportCalendar()} />
      <Button title="Open self-booking preview" secondary onPress={() => router.push('./booking-request')} />
      <Button title="Publish secure online booking times" secondary disabled={busy} onPress={() => void publishSelfBooking()} />
      {bookingRequests.filter(request => request.fields.status === 'Pending').map(request => (
        <Card key={request.id}>
          <Label>BOOKING REQUEST · {request.fields.client}</Label>
          <Label>{request.fields.date} · {request.fields.time} · {request.fields.duration} minutes</Label>
          {request.fields.notes ? <Label>{request.fields.notes}</Label> : null}
          <View style={s.row}>
            <Button title="Accept" disabled={busy} onPress={() => runSessionAction(async () => {
              const end = new Date((startTimestamp(request.fields.date ?? '', request.fields.time ?? '') ?? 0) + Number(request.fields.duration || 60) * 60_000)
                .toTimeString().slice(0, 5);
              const availabilityError = validateAvailability(
                request.fields.date ?? '',
                request.fields.time ?? '',
                end,
                coachSettings,
                Date.now(),
                ptAvailability
              );
              if (availabilityError) throw new Error(availabilityError);
              const candidate = { id: `request-${request.id}`, fields: request.fields };
              if (findBookingConflict(bookings, [candidate])) throw new Error('That request now conflicts with another PT session.');
              if (findBookingClassConflict(classes, [candidate])) throw new Error('That request now conflicts with a class.');
              const id = Crypto.randomUUID();
              await save('bookings', { ...request.fields, status: 'Planned' }, id);
              if (request.fields.publicRequest === 'true') {
                await reviewPublicBookingRequest(request.id, 'accepted');
              } else {
                await save('booking-requests', { ...request.fields, status: 'Accepted', bookingId: id }, request.id);
              }
              const template = coachSettings.bookingConfirmationTemplate
                ?? 'Hi {{client}}, your session with {{coach}} is confirmed for {{date}} at {{time}}.';
              const message = template
                .replaceAll('{{client}}', request.fields.client ?? 'there')
                .replaceAll('{{coach}}', coachName)
                .replaceAll('{{date}}', request.fields.date ?? '')
                .replaceAll('{{time}}', request.fields.time ?? '');
              await Share.share({ title: 'Session confirmed', message });
              await save('communications', {
                studentName: request.fields.client ?? '',
                subject: 'Session confirmed',
                message,
                channel: 'share',
                purpose: 'confirmation',
                sentAt: new Date().toISOString(),
                status: 'Opened',
              });
            })} />
            <Button title="Decline" secondary disabled={busy} onPress={() => runSessionAction(async () => {
              if (request.fields.publicRequest === 'true') {
                await reviewPublicBookingRequest(request.id, 'declined');
              } else {
                await save('booking-requests', { ...request.fields, status: 'Declined' }, request.id);
              }
            })} />
          </View>
        </Card>
      ))}
      {classError !== '' && (
        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
          Could not load classes: {classError}
        </Text>
      )}
      {selectedSchedule.length === 0 && selectedAvailability.length === 0 ? (
        <Label>No PT sessions, classes or PT availability in this view.</Label>
      ) : selectedSchedule.map(item => item.type === 'PT' ? (
        <View key={item.id} style={{ gap: 6 }}>
          {agendaSpan === 'week' && <Label>{formatDate(item.date, today)}</Label>}
          <PtSessionCard
          booking={item.booking}
          coachName={coachName}
          today={today}
          busy={busy}
          onEdit={() => editBooking(item.booking)}
          onDuplicate={() => duplicateBooking(item.booking)}
          onDelete={() => confirmDelete(item.booking)}
          onAttendance={attendance => runSessionAction(() => markPtAttendance(item.booking, attendance))}
          onUndo={() => runSessionAction(() => undoPtCompletion(item.booking))}
          onCancel={() => runSessionAction(async () => {
            await cancelScheduleEntry('bookings', item.booking);
          })}
          onRestore={() => runSessionAction(async () => {
            await restoreScheduleEntry('bookings', item.booking);
          })}
          onShareReceipt={() => void shareReceipt(item.booking).catch(cause => {
            showFeedback({ message: `Could not share receipt: ${String(cause)}`, tone: 'error' });
          })}
          onMoveNextDay={() => moveBookingNextDay(item.booking)}
          onAddToCalendar={() => void addToCalendar(item.booking, 'PT')}
          onMarkPaid={() => runSessionAction(async () => {
            const updated = await markPtPaid(item.booking.id);
            if (editing === updated.id) {
              setFields(previous => ({ ...previous, paymentStatus: 'Paid' }));
            }
          })}
          />
        </View>
      ) : (
        <View key={item.id} style={{ gap: 6 }}>
          {agendaSpan === 'week' && <Label>{formatDate(item.date, today)}</Label>}
          <ClassScheduleCard
          classEntry={item.classEntry}
          coachName={coachName}
          today={today}
          busy={busy}
          onEdit={() => router.push({ pathname: '/classes', params: { id: item.classEntry.id } })}
          onDuplicate={() => duplicateClass(item.classEntry)}
          onDelete={() => confirmDeleteClass(item.classEntry)}
          onComplete={() => completeScheduledClass(item.classEntry)}
          onUndo={() => runSessionAction(() => undoClassCompletion(item.classEntry))}
          onCancel={() => runSessionAction(async () => {
            await cancelScheduleEntry('classes', item.classEntry);
          })}
          onRestore={() => runSessionAction(async () => {
            await restoreScheduleEntry('classes', item.classEntry);
          })}
          onMoveNextDay={() => moveClassNextDay(item.classEntry)}
          onAddToCalendar={() => void addToCalendar(item.classEntry, 'Class')}
          />
        </View>
      ))}

      <View onLayout={event => { formOffset.current = event.nativeEvent.layout.y; }}>
      <Card flat>
        <FormSection
          title="Booking templates"
          collapsedSummary={`${bookingTemplates.length} saved`}
          defaultOpen={false}
        >
          <OptionPicker
            label="Load a booking template"
            title="Select a booking template"
            placeholder="Choose a saved template"
            value={selectedTemplate}
            options={[
              { label: "Choose a saved template", value: "" },
              ...bookingTemplates.map(template => ({
                label: template.fields.templateName,
                value: template.id,
              })),
            ]}
            onChange={templateId => {
              setSelectedTemplate(templateId);
              const template = bookingTemplates.find(item => item.id === templateId);
              if (!template) return;
              const next = applyTemplate(template);
              setBookingType(next.templateBookingType === 'Class' ? 'Class' : 'PT');
              delete next.templateBookingType;
              setFields(current => ({ ...current, ...next }));
              setEditing(undefined);
              setStatusMessage(`Loaded "${template.fields.templateName}" template.`);
            }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button
              title="Save current as template"
              secondary
              compact
              onPress={() => {
                const templateName =
                  (bookingType === 'Class' ? fields.name : fields.client)?.trim() ||
                  `${bookingType} booking`;
                void (async () => {
                  try {
                    const existing = bookingTemplates.find(
                      template => template.fields.templateName.toLowerCase() === templateName.toLowerCase()
                    );
                    const id = await saveTemplate(
                      'bookings',
                      templateName,
                      { ...fields, templateBookingType: bookingType },
                      existing?.id
                    );
                    setSelectedTemplate(id);
                    setBookingTemplates(await getTemplates('bookings'));
                    setStatusMessage(`${existing ? 'Updated' : 'Saved'} "${templateName}" template.`);
                  } catch (cause) {
                    setError(String(cause));
                  }
                })();
              }}
            />
            <Button
              title="Delete selected"
              secondary
              compact
              disabled={!selectedTemplate}
              onPress={() => {
                void deleteTemplate(selectedTemplate)
                  .then(async () => {
                    setSelectedTemplate('');
                    setBookingTemplates(await getTemplates('bookings'));
                    setStatusMessage('Template deleted.');
                  })
                  .catch(cause => setError(String(cause)));
              }}
            />
          </View>
        </FormSection>
        {bookingType === 'Class' ? (
          <>
            <FormSection title={editing ? 'Edit class' : 'Class details'}>
            <Field
              label="Class name"
              value={fields.name ?? ''}
              onChange={name => setFields(current => ({ ...current, name }))}
            />
            <DatePicker
              label="Class date"
              value={fields.date ?? selectedDate}
              onChange={date => {
                const parsed = parseDateKey(date);
                if (parsed) {
                  setMonth(monthStart(parsed));
                  chooseDate(parsed);
                }
              }}
            />
            <ClockTimePicker
              label="Class start time"
              value={fields.startTime ?? '09:00'}
              onChange={startTime => setFields(current => ({ ...current, startTime }))}
            />
            <ClockTimePicker
              label="Class end time"
              value={fields.endTime ?? '10:00'}
              onChange={endTime => setFields(current => ({ ...current, endTime }))}
            />
            {liveConflict !== '' && (
              <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{liveConflict}</Text>
            )}
            <Field
              label="Class plan / notes"
              multiline
              value={fields.notes ?? ''}
              onChange={notes => setFields(current => ({ ...current, notes }))}
            />
            <Button
              title={busy ? 'Drafting plan…' : 'AI testing preview · Draft class'}
              secondary
              disabled={busy || !fields.name?.trim()}
              onPress={() => {
                setBusy(true);
                setError('');
                const start = Number(fields.startTime?.slice(0, 2) || 9) * 60 + Number(fields.startTime?.slice(3, 5) || 0);
                const end = Number(fields.endTime?.slice(0, 2) || 10) * 60 + Number(fields.endTime?.slice(3, 5) || 0);
                void coachAssistant({
                  type: 'class-plan',
                  className: fields.name ?? 'Class',
                  durationMinutes: Math.max(15, end - start),
                  goals: fields.notes,
                }).then(result => {
                  setFields(current => ({
                    ...current,
                    warmup: result.warmup ?? current.warmup,
                    drills: result.drills ?? current.drills,
                    sparring: result.sparring ?? current.sparring,
                    notes: result.notes ?? current.notes,
                  }));
                  setStatusMessage('AI draft added. Review and edit it before saving.');
                }).catch(cause => setError(String(cause))).finally(() => setBusy(false));
              }}
            />
            <Label>Testing preview. Enable AI testing access in Settings. Suggestions require coach review and are not safety or medical guidance.</Label>
            </FormSection>
            <FormSection key={`class-advanced-${editing ?? 'new'}`} title="Pay, repeat & reminders" collapsedSummary="Optional" defaultOpen={advancedOpen}>
                <ClassPayFields
                  fields={fields}
                  currency={currency}
                  setField={(key, value) => setFields(current => ({ ...current, [key]: value }))}
                />
                <Button
                  title={`Repeat weekly: ${repeatWeekly ? 'On' : 'Off'}`}
                  secondary={!repeatWeekly}
                  onPress={() => setRepeatWeekly(value => !value)}
                />
                {repeatWeekly && <Label>Creates four weekly classes, including this one.</Label>}
                <Button
                  title={fields.classReminderEnabled === 'true' ? 'Class reminder: On' : 'Class reminder: Off'}
                  secondary={fields.classReminderEnabled !== 'true'}
                  onPress={() => setFields(current => ({
                    ...current,
                    classReminderEnabled: current.classReminderEnabled === 'true' ? 'false' : 'true',
                  }))}
                />
            </FormSection>
          </>
        ) : (
          <>
        <FormSection title={editing ? 'Edit booking' : 'Session details'}>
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
                ? { ...current, client: client.name, clientId: client.id, calendarColor: client.color }
                : { ...current, client: '', clientId: '', calendarColor: '' });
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
              calendarColor: client?.color ?? '',
            }));
          }}
        />
        {selectedPackage && selectedPackageStudent && (
          <>
            <Label>
              PT package: {selectedPackage.remaining} of {selectedPackage.credits} sessions remaining
              {selectedPackageStudent.unpaid ? ' · Package unpaid' : ' · Package paid'}
            </Label>
            {selectedPackage.remaining <= 0 && (
              <Text accessibilityRole="alert" style={{ color: colors.warning }}>
                No package credits remain. Add a package purchase before covering this booking with credits.
              </Text>
            )}
            <Button
              title={fields.paymentSource === 'package' ? 'Using package credit' : 'Use package credit'}
              secondary={fields.paymentSource !== 'package'}
              disabled={selectedPackage.remaining <= 0 && fields.paymentSource !== 'package'}
              onPress={() => setFields(current => ({
                ...current,
                paymentSource: current.paymentSource === 'package' ? '' : 'package',
                paymentStatus: 'Paid',
              }))}
            />
          </>
        )}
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
        </FormSection>
        <FormSection title="PT session plan" collapsedSummary="Warm-up, drills & cool-down" defaultOpen={false}>
          <Field
            label="Session goal"
            multiline
            value={fields.sessionGoal ?? ''}
            onChange={sessionGoal => setFields(current => ({ ...current, sessionGoal }))}
          />
          <Field
            label="Warm-up"
            multiline
            value={fields.warmup ?? ''}
            onChange={warmup => setFields(current => ({ ...current, warmup }))}
          />
          <Field
            label="Drills and combinations"
            multiline
            value={fields.drills ?? ''}
            onChange={drills => setFields(current => ({ ...current, drills }))}
          />
          <OptionPicker
            label="Add a saved drill or combination"
            title="Add to PT session plan"
            placeholder={planLibrary.length > 0 ? 'Choose from your library' : 'No saved drills or combos yet'}
            value=""
            options={planLibrary.map(({ value, label }) => ({
              label,
              value,
              ...(value.startsWith('combo:') ? { badge: 'COMBO' } : {}),
            }))}
            onChange={addToPtPlan}
          />
          {planLibraryError !== '' && (
            <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
              Drill library could not load: {planLibraryError}
            </Text>
          )}
          <Field
            label="Conditioning, sparring and cool-down"
            multiline
            value={fields.sparring ?? ''}
            onChange={sparring => setFields(current => ({ ...current, sparring }))}
          />
        </FormSection>
        <FormSection key={`booking-advanced-${editing ?? 'new'}`} title="Payment, notes & repeat" collapsedSummary="Optional" defaultOpen={advancedOpen}>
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
                { label: 'Unpaid', value: 'Unpaid', tone: 'danger' },
                { label: 'Paid', value: 'Paid', tone: 'success' },
              ]}
              onChange={value => setFields(current => ({ ...current, paymentStatus: value }))}
            />
            {fields.paymentStatus === 'Paid' && (
              <PaymentMethodPicker
                value={fields.paymentMethod ?? 'Not recorded'}
                onChange={paymentMethod => setFields(current => ({
                  ...current,
                  paymentMethod,
                }))}
              />
            )}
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
              <>
                <Button
                  title={`Apply this cost to all ${fields.seriesCount ?? ''} sessions in the block: ${applyCostToSeries ? 'On' : 'Off'}`}
                  secondary={!applyCostToSeries}
                  disabled={!fields.rate?.trim()}
                  onPress={() => setApplyCostToSeries(current => !current)}
                />
                <Label>
                  {applyCostToSeries
                    ? 'The rate will be assigned to every occurrence in this weekly block.'
                    : 'This update otherwise affects only this occurrence.'}
                </Label>
                <Button title="Move this session by one week" secondary onPress={() => {
                  const nextDate = weeklyDates(fields.date ?? selectedDate, 2)[1];
                  setFields(current => ({ ...current, date: nextDate }));
                  setSelectedDate(nextDate);
                  setError('');
                }} />
                <Button title={`Cancel all ${fields.seriesCount ?? 'weekly'} sessions in this block`} secondary onPress={cancelPtSeries} />
              </>
            )}
        </FormSection>
        {error !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{error}</Text>
        )}
        {statusMessage !== '' && (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.success }}>{statusMessage}</Text>
        )}
          </>
        )}
        {bookingType === 'Class' && error !== '' && (
          <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{error}</Text>
        )}
        {bookingType === 'Class' && statusMessage !== '' && (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.success }}>{statusMessage}</Text>
        )}
        {hasUnsavedChanges && (
          <Button
            title="Cancel"
            secondary
            compact
            disabled={busy}
            onPress={() => {
              Alert.alert(
                'Discard booking changes?',
                'Your unsaved booking details will be lost.',
                [
                  { text: 'Keep editing', style: 'cancel' },
                  { text: 'Discard', style: 'destructive', onPress: resetForm },
                ]
              );
            }}
          />
        )}
      </Card>
      </View>
    </Page>
  );
}
