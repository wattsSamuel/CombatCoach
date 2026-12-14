import {
  markPtAttendance,
  restoreScheduleEntry,
  undoClassCompletion,
  undoPtCompletion,
} from '../../utils/sessionActions';
import { remove, save } from '../../repositories/records';
import { scheduleClassReminder, scheduleOneHourReminder } from '../../utils/bookingReminders';

jest.mock('../../repositories/records', () => ({
  save: jest.fn().mockResolvedValue(undefined),
  saveMany: jest.fn(),
  list: jest.fn(),
  remove: jest.fn(),
}));
jest.mock('../../utils/bookingReminders', () => ({
  cancelBookingReminder: jest.fn().mockResolvedValue(undefined),
  scheduleOneHourReminder: jest.fn(),
  scheduleClassReminder: jest.fn(),
}));

const mockSave = jest.mocked(save);
const mockBookingReminder = jest.mocked(scheduleOneHourReminder);
const mockClassReminder = jest.mocked(scheduleClassReminder);
const mockRemove = jest.mocked(remove);

beforeEach(() => {
  jest.clearAllMocks();
  mockBookingReminder.mockResolvedValue('booking-reminder');
  mockClassReminder.mockResolvedValue('class-reminder');
});

it('recreates a booking reminder when restoring a cancelled session', async () => {
  await restoreScheduleEntry('bookings', {
    id: 'booking-1',
    fields: {
      client: 'Alex',
      date: '2099-01-01',
      time: '10:00',
      status: 'Cancelled',
      notificationId: 'stale-id',
    },
  });

  expect(mockSave).toHaveBeenCalledWith(
    'bookings',
    expect.objectContaining({
      status: 'Planned',
      notificationId: 'booking-reminder',
    }),
    'booking-1'
  );
});

it('recreates a class reminder when undoing completion', async () => {
  await undoClassCompletion({
    id: 'class-1',
    fields: {
      name: 'Boxing',
      date: '2099-01-01',
      startTime: '10:00',
      status: 'Completed',
      classReminderEnabled: 'true',
      classReminderMinutes: '60',
      classNotificationId: 'stale-id',
    },
  });

  expect(mockSave).toHaveBeenCalledWith(
    'classes',
    expect.objectContaining({
      classNotificationId: 'class-reminder',
    }),
    'class-1'
  );
});

it('adds attended PT sessions to history and removes the entry on undo', async () => {
  const entry = {
    id: 'booking-1',
    fields: {
      client: 'Alex',
      date: '2026-12-14',
      time: '10:00',
      duration: '60',
      paymentStatus: 'Unpaid',
    },
  };

  await markPtAttendance(entry, 'Attended');

  expect(mockSave).toHaveBeenCalledWith(
    'history',
    expect.objectContaining({
      name: 'Alex',
      source: 'PT',
      bookingId: 'booking-1',
      attendance: 'Attended',
    }),
    'pt-booking-1'
  );

  await undoPtCompletion(entry);
  expect(mockRemove).toHaveBeenCalledWith('history', 'pt-booking-1');
});
