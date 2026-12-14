import { restoreScheduleEntry, undoClassCompletion } from '../../utils/sessionActions';
import { save } from '../../repositories/records';
import { scheduleClassReminder, scheduleOneHourReminder } from '../../utils/bookingReminders';

jest.mock('../../repositories/records', () => ({
  save: jest.fn().mockResolvedValue(undefined),
  saveMany: jest.fn(),
  list: jest.fn(),
  remove: jest.fn(),
}));
jest.mock('../../utils/bookingReminders', () => ({
  cancelBookingReminder: jest.fn(),
  scheduleOneHourReminder: jest.fn(),
  scheduleClassReminder: jest.fn(),
}));

const mockSave = jest.mocked(save);
const mockBookingReminder = jest.mocked(scheduleOneHourReminder);
const mockClassReminder = jest.mocked(scheduleClassReminder);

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
