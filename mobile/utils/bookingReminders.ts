import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export type BookingReminder = {
  id: string;
  client: string;
  date: string;
  time: string;
};

export type ClassReminder = {
  id: string;
  name: string;
  date: string;
  time: string;
  minutesBefore?: number;
};

const bookingContent = {
  channelId: 'pt-bookings',
  channelName: 'PT booking reminders',
  title: 'PT session in one hour',
  dataKey: 'bookingId',
};

// iOS keeps only the 64 soonest pending local notifications, so leave headroom.
const IOS_PENDING_LIMIT = 64;
const SUMMARY_RESERVE = 12;

async function pendingSlots() {
  if (Platform.OS !== 'ios') return Number.POSITIVE_INFINITY;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  return IOS_PENDING_LIMIT - pending.length;
}

async function scheduleReminder(
  booking: { id: string; date: string; time: string; minutesBefore: number },
  content: {
    channelId: string;
    channelName: string;
    title: string;
    body: string;
    dataKey: string;
  }
) {
  if (Platform.OS === 'web') {
    throw new Error('Schedule reminders are available in the Android and iOS app.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(booking.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(booking.time)) {
    throw new Error('Cannot schedule a reminder for an invalid date or time.');
  }
  if (!Number.isInteger(booking.minutesBefore) || booking.minutesBefore < 1 || booking.minutesBefore > 1440) {
    throw new Error('Reminder timing must be between 1 minute and 1 day.');
  }
  const [year, month, day] = booking.date.split('-').map(Number);
  const [hour, minute] = booking.time.split(':').map(Number);
  const startsAt = new Date(year, month - 1, day, hour, minute);
  if (
    Number.isNaN(startsAt.getTime()) ||
    startsAt.getFullYear() !== year ||
    startsAt.getMonth() !== month - 1 ||
    startsAt.getDate() !== day
  ) {
    throw new Error('Cannot schedule a reminder for an invalid date or time.');
  }
  const reminderAt = new Date(startsAt.getTime() - booking.minutesBefore * 60 * 1000);
  if (reminderAt.getTime() <= Date.now()) {
    return undefined;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(content.channelId, {
      name: content.channelName,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) {
    throw new Error('Notification permission was not granted.');
  }

  if ((await pendingSlots()) < 1) {
    throw new Error('Too many reminders are already scheduled on this device (iOS limit is 64).');
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: content.title,
      body: content.body,
      data: { [content.dataKey]: booking.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderAt,
      channelId: Platform.OS === 'android' ? content.channelId : undefined,
    },
  });
}

export function scheduleOneHourReminder(booking: BookingReminder) {
  return scheduleReminder({ ...booking, minutesBefore: 60 }, {
    ...bookingContent,
    body: `${booking.client} · ${booking.time}`,
  });
}

export function scheduleClassReminder(classReminder: ClassReminder) {
  const minutesBefore = classReminder.minutesBefore ?? 60;
  const timingLabel =
    minutesBefore === 1440
      ? 'one day'
      : minutesBefore === 60
        ? 'one hour'
        : `${minutesBefore} minutes`;
  return scheduleReminder({ ...classReminder, minutesBefore }, {
    channelId: 'class-reminders',
    channelName: 'Class reminders',
    title: `Class in ${timingLabel}`,
    body: `${classReminder.name} · ${classReminder.time}`,
    dataKey: 'classId',
  });
}

export async function cancelBookingReminder(notificationId?: string) {
  if (!notificationId || Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

export async function scheduleDailySummaries(
  time: string,
  summaries: { date: string; body: string }[]
) {
  if (Platform.OS === 'web') {
    throw new Error('Daily reminders are available in the Android and iOS app.');
  }
  const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!parts) throw new Error('Choose a valid reminder time.');

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('daily-summary', {
      name: 'Daily schedule summary',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) {
    throw new Error('Notification permission was not granted.');
  }

  const ids: string[] = [];
  let slots = (await pendingSlots()) - SUMMARY_RESERVE;
  for (const { date, body } of summaries) {
    if (slots <= 0) break;
    slots -= 1;
    const [year, month, day] = date.split('-').map(Number);
    const at = new Date(year, month - 1, day, Number(parts[1]), Number(parts[2]));
    if (at.getTime() <= new Date().getTime()) continue;
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Your coaching day', body, data: { route: '/' } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: Platform.OS === 'android' ? 'daily-summary' : undefined,
        },
      })
    );
  }
  return ids;
}
