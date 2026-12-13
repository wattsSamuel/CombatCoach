const assert = require('node:assert/strict');
const {
  findBookingClassConflict,
  findBookingConflict,
  findClassBookingConflict,
  findClassConflict,
  nextUpcomingBooking,
  weeklyDates,
} = require('../.test-build/bookingSchedule.js');

const existing = [{
  id: 'existing',
  fields: { date: '2026-12-07', time: '10:00', duration: '60', client: 'A' },
}];

const overlaps = {
  id: 'new',
  fields: { date: '2026-12-07', time: '10:30', duration: '30', client: 'B' },
};
assert.equal(findBookingConflict(existing, [overlaps]).conflict.id, 'existing');

const adjacent = {
  id: 'adjacent',
  fields: { date: '2026-12-07', time: '11:00', duration: '30', client: 'C' },
};
assert.equal(findBookingConflict(existing, [adjacent]), undefined);
assert.equal(
  findBookingConflict(existing, [{ ...overlaps, id: 'existing' }], 'existing'),
  undefined
);

const classSchedule = [{
  id: 'class',
  fields: {
    date: '2026-12-07',
    startTime: '11:00',
    endTime: '12:00',
  },
}];
const overlappingBooking = {
  id: 'class-overlap',
  fields: { date: '2026-12-07', time: '11:30', duration: '30', client: 'D' },
};
const classAdjacentBooking = {
  id: 'class-adjacent',
  fields: { date: '2026-12-07', time: '12:00', duration: '30', client: 'E' },
};
const overlappingClass = {
  id: 'new-class',
  fields: {
    date: '2026-12-07',
    startTime: '10:30',
    endTime: '11:30',
  },
};
assert.equal(
  findClassConflict(classSchedule, overlappingClass).conflict.id,
  'class'
);
assert.equal(
  findClassConflict(classSchedule, { ...overlappingClass, id: 'class' }, 'class'),
  undefined
);
assert.equal(
  findClassConflict(classSchedule, {
    id: 'adjacent-class',
    fields: {
      date: '2026-12-07',
      startTime: '12:00',
      endTime: '12:30',
    },
  }),
  undefined
);
assert.equal(
  findClassBookingConflict(existing, overlappingClass).conflict.id,
  'existing'
);
assert.equal(
  findBookingClassConflict(classSchedule, [classAdjacentBooking]),
  undefined
);
assert.equal(
  findBookingClassConflict(classSchedule, [overlappingBooking]).conflict.id,
  'class'
);
assert.equal(
  findClassConflict(
    [{ id: 'completed', fields: { ...classSchedule[0].fields, status: 'Completed' } }],
    overlappingClass
  ),
  undefined
);

assert.deepEqual(weeklyDates('2026-12-07', 4), [
  '2026-12-07',
  '2026-12-14',
  '2026-12-21',
  '2026-12-28',
]);
assert.throws(() => weeklyDates('2026-02-30', 4));
assert.throws(() => weeklyDates('2026-12-07', 53));

const cancelled = {
  id: 'cancelled',
  fields: { date: '2026-12-07', time: '09:00', duration: '60', client: 'Alex', status: 'Cancelled' },
};
assert.equal(
  findBookingConflict(
    [cancelled],
    [{ id: 'new', fields: { date: '2026-12-07', time: '09:30', duration: '60', client: 'Sam' } }]
  ),
  undefined
);

const now = new Date(2026, 11, 5, 12, 30).getTime();
const nextSession = nextUpcomingBooking([
  { id: 'past', fields: { date: '2026-12-05', time: '12:00' } },
  { id: 'tomorrow', fields: { date: '2026-12-06', time: '09:00' } },
  { id: 'later-today', fields: { date: '2026-12-05', time: '13:00' } },
], now);
assert.equal(nextSession.id, 'later-today');
assert.equal(
  nextUpcomingBooking([{ id: 'past', fields: { date: '2026-12-05', time: '12:00' } }], now),
  undefined
);

console.log('Booking schedule tests passed');
