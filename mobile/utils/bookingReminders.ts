import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export type BookingReminder = {
  id: string;
  client: string;
  date: string;
  time: string;
};

const channelId = 'pt-bookings';

export async function scheduleOneHourReminder(booking: BookingReminder) {
  if (Platform.OS === 'web') {
    throw new Error('Booking reminders are available in the Android and iOS app.');
  }

  const [year, month, day] = booking.date.split('-').map(Number);
  const [hour, minute] = booking.time.split(':').map(Number);
  const startsAt = new Date(year, month - 1, day, hour, minute);
  if (Number.isNaN(startsAt.getTime())) {
    throw new Error('Cannot schedule a reminder for an invalid booking date or time.');
  }
  const reminderAt = new Date(startsAt.getTime() - 60 * 60 * 1000);
  if (reminderAt.getTime() <= Date.now()) {
    return undefined;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'PT booking reminders',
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

  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'PT session in one hour',
      body: `${booking.client} · ${booking.time}`,
      data: { bookingId: booking.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderAt,
      channelId: Platform.OS === 'android' ? channelId : undefined,
    },
  });
}

export async function cancelBookingReminder(notificationId?: string) {
  if (!notificationId || Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}
