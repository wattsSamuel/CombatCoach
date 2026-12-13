export type BookingFields = {
  date: string;
  time: string;
  duration: string;
  client: string;
  status: string;
};

export type BookingRecord = {
  id: string;
  fields: Partial<BookingFields>;
};

export type ClassScheduleRecord = {
  id: string;
  fields: Partial<{
    date: string;
    name: string;
    startTime: string;
    endTime: string;
    time: string;
    status: string;
  }>;
};

type TimeRange = { start: number; end: number };

export function nextUpcomingBooking(
  bookings: BookingRecord[],
  now: number = Date.now()
) {
  let next: { booking: BookingRecord; start: number } | undefined;

  for (const booking of bookings) {
    if (booking.fields.status === 'Completed' || booking.fields.status === 'Cancelled') continue;
    const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(booking.fields.date ?? '');
    const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(booking.fields.time ?? '');
    if (!date || !time) continue;

    const year = Number(date[1]);
    const month = Number(date[2]) - 1;
    const day = Number(date[3]);
    const hour = Number(time[1]);
    const minute = Number(time[2]);
    const start = new Date(year, month, day, hour, minute);
    if (
      start.getFullYear() !== year ||
      start.getMonth() !== month ||
      start.getDate() !== day ||
      start.getHours() !== hour ||
      start.getMinutes() !== minute
    ) {
      continue;
    }

    const timestamp = start.getTime();
    if (timestamp > now && (!next || timestamp < next.start)) {
      next = { booking, start: timestamp };
    }
  }

  return next?.booking;
}

function timeRange(booking: Partial<BookingFields>): TimeRange | undefined {
  if ((booking as { status?: string }).status === 'Completed' ||
      (booking as { status?: string }).status === 'Cancelled') return undefined;
  if (
    typeof booking.date !== 'string' ||
    typeof booking.time !== 'string' ||
    typeof booking.duration !== 'string'
  ) {
    return undefined;
  }

  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(booking.date);
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(booking.time);
  const duration = Number(booking.duration);

  if (!date || !time || !Number.isInteger(duration) || duration < 1) {
    return undefined;
  }

  const year = Number(date[1]);
  const month = Number(date[2]);
  const day = Number(date[3]);
  const normalizedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 100 ||
    normalizedDate.getUTCFullYear() !== year ||
    normalizedDate.getUTCMonth() !== month - 1 ||
    normalizedDate.getUTCDate() !== day
  ) {
    return undefined;
  }

  const start = Date.UTC(
    year,
    month - 1,
    day,
    Number(time[1]),
    Number(time[2])
  ) / 60_000;

  return { start, end: start + duration };
}

function classTimeRange(classFields: ClassScheduleRecord['fields']): TimeRange | undefined {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(classFields.date ?? '');
  const startTime = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(classFields.startTime ?? classFields.time ?? '');
  const endTime = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(classFields.endTime ?? '');
  if (!date || !startTime || !endTime || classFields.status === 'Completed' || classFields.status === 'Cancelled') {
    return undefined;
  }

  const year = Number(date[1]);
  const month = Number(date[2]);
  const day = Number(date[3]);
  const normalizedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 100 ||
    normalizedDate.getUTCFullYear() !== year ||
    normalizedDate.getUTCMonth() !== month - 1 ||
    normalizedDate.getUTCDate() !== day
  ) {
    return undefined;
  }

  const startMinute = Number(startTime[1]) * 60 + Number(startTime[2]);
  const endMinute = Number(endTime[1]) * 60 + Number(endTime[2]);
  if (endMinute <= startMinute) return undefined;

  const start = Date.UTC(year, month - 1, day) / 60_000 + startMinute;
  return { start, end: start + endMinute - startMinute };
}

function rangesOverlap(left: TimeRange, right: TimeRange) {
  return left.start < right.end && right.start < left.end;
}

export function findClassConflict(
  existing: ClassScheduleRecord[],
  candidate: ClassScheduleRecord,
  ignoredId?: string
) {
  const candidateRange = classTimeRange(candidate.fields);
  if (!candidateRange && !['Completed', 'Cancelled'].includes(candidate.fields.status ?? '')) {
    throw new Error('A class has an invalid date, start time or end time.');
  }
  if (!candidateRange) return undefined;

  for (const classEntry of existing) {
    if (classEntry.id === ignoredId) continue;
    const existingRange = classTimeRange(classEntry.fields);
    if (existingRange && rangesOverlap(candidateRange, existingRange)) {
      return { candidate, conflict: classEntry };
    }
  }

  return undefined;
}

export function findClassBookingConflict(
  bookings: BookingRecord[],
  candidate: ClassScheduleRecord
) {
  const candidateRange = classTimeRange(candidate.fields);
  if (!candidateRange && !['Completed', 'Cancelled'].includes(candidate.fields.status ?? '')) {
    throw new Error('A class has an invalid date, start time or end time.');
  }
  if (!candidateRange) return undefined;

  for (const booking of bookings) {
    const bookingRange = timeRange(booking.fields);
    if (bookingRange && rangesOverlap(candidateRange, bookingRange)) {
      return { candidate, conflict: booking };
    }
  }

  return undefined;
}

export function findBookingClassConflict(
  classes: ClassScheduleRecord[],
  proposed: BookingRecord[]
) {
  for (const candidate of proposed) {
    const candidateRange = timeRange(candidate.fields);
    if (!candidateRange) {
      if (['Completed', 'Cancelled'].includes(candidate.fields.status ?? '')) continue;
      throw new Error('A booking has an invalid date, time or duration.');
    }

    for (const classEntry of classes) {
      const classRange = classTimeRange(classEntry.fields);
      if (classRange && rangesOverlap(candidateRange, classRange)) {
        return { candidate, conflict: classEntry };
      }
    }
  }

  return undefined;
}

export function weeklyDates(startDate: string, count: number): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 52) {
    throw new Error('Weekly booking count must be between 1 and 52.');
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!match) {
    throw new Error('Enter a valid start date in YYYY-MM-DD format.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const first = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 100 ||
    first.getUTCFullYear() !== year ||
    first.getUTCMonth() !== month - 1 ||
    first.getUTCDate() !== day
  ) {
    throw new Error('Enter a valid start date in YYYY-MM-DD format.');
  }

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, day + index * 7));
    return [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, '0'),
      String(date.getUTCDate()).padStart(2, '0'),
    ].join('-');
  });
}

export function findBookingConflict(
  existing: BookingRecord[],
  proposed: BookingRecord[],
  ignoredId?: string
) {
  const checked = existing.filter(booking => booking.id !== ignoredId);

  for (const candidate of proposed) {
    const candidateRange = timeRange(candidate.fields);
    if (!candidateRange) {
      throw new Error('A booking has an invalid date, time or duration.');
    }

    for (const booking of checked) {
      const existingRange = timeRange(booking.fields);
      if (
        existingRange &&
        candidateRange.start < existingRange.end &&
        existingRange.start < candidateRange.end
      ) {
        return { candidate, conflict: booking };
      }
    }

    checked.push(candidate);
  }

  return undefined;
}
