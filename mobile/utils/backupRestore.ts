import { mergeBackupData } from '../repositories/backupRepository';
import { list } from '../repositories/records';
import { cancelBookingReminder, scheduleOneHourReminder } from './bookingReminders';
import { parseBackup } from './backup';

export async function restoreBackup(contents: string) {
  const backup = parseBackup(contents);
  const currentBookings = await list('bookings');
  const importedBookings = backup.records.filter(record => record.kind === 'bookings');
  const oldReminderIds: string[] = [];

  for (const record of importedBookings) {
    const existing = currentBookings.find(booking => booking.id === record.entry.id);
    if (!existing?.fields.notificationId) continue;

    const sameReminder =
      existing.fields.client === record.entry.fields.client &&
      existing.fields.date === record.entry.fields.date &&
      existing.fields.time === record.entry.fields.time;

    if (sameReminder) {
      record.entry.fields.notificationId = existing.fields.notificationId;
    } else {
      oldReminderIds.push(existing.fields.notificationId);
    }
  }

  const newReminderIds: string[] = [];
  const newReminderByBooking = new Map<string, string>();
  const warnings: string[] = [];
  try {
    for (const record of importedBookings) {
      if (record.entry.fields.notificationId) continue;
      try {
        const notificationId = await scheduleOneHourReminder({
          id: record.entry.id,
          client: record.entry.fields.client ?? '',
          date: record.entry.fields.date ?? '',
          time: record.entry.fields.time ?? '',
        });
        if (notificationId) {
          record.entry.fields.notificationId = notificationId;
          newReminderIds.push(notificationId);
          newReminderByBooking.set(record.entry.id, notificationId);
        }
      } catch (e) {
        warnings.push(`Imported bookings will not have reminders scheduled: ${String(e)}`);
        break;
      }
    }

    if (warnings.length > 0) {
      for (const notificationId of newReminderIds) {
        try {
          await cancelBookingReminder(notificationId);
        } catch (e) {
          warnings.push(`Could not cancel a partially scheduled reminder: ${String(e)}`);
        }
      }
      for (const record of importedBookings) {
        const notificationId = newReminderByBooking.get(record.entry.id);
        if (notificationId) delete record.entry.fields.notificationId;
      }
      newReminderIds.length = 0;
    }

    const result = await mergeBackupData(backup.combos, backup.records);
    for (const notificationId of oldReminderIds) {
      try {
        await cancelBookingReminder(notificationId);
      } catch (e) {
        warnings.push(`Could not cancel an old booking reminder: ${String(e)}`);
      }
    }

    return { ...result, warnings };
  } catch (e) {
    let message = String(e);
    for (const notificationId of newReminderIds) {
      try {
        await cancelBookingReminder(notificationId);
      } catch (cancelError) {
        message += ` Could not cancel a new reminder: ${String(cancelError)}`;
      }
    }
    throw new Error(message);
  }
}
