import { getCombos } from '../repositories/comboRepository';
import { mergeBackupData } from '../repositories/backupRepository';
import { Kind, list } from '../repositories/records';
import {
  cancelBookingReminder,
  scheduleClassReminder,
  scheduleOneHourReminder,
} from './bookingReminders';
import { parseBackup } from './backup';

export type BackupRestorePreview = {
  comboCount: number;
  newCombos: number;
  updatedCombos: number;
  recordCount: number;
  records: Array<{ kind: Kind; newCount: number; updatedCount: number }>;
};

const recordKinds: Kind[] = [
  'students',
  'coaches',
  'classes',
  'class-templates',
  'journal',
  'history',
  'settings',
  'bookings',
  'timer-presets',
  'drills',
  'progress',
  'padwork',
];

export async function previewBackupRestore(
  contents: string
): Promise<BackupRestorePreview> {
  const backup = parseBackup(contents);
  const [currentCombos, ...currentByKind] = await Promise.all([
    getCombos(),
    ...recordKinds.map(kind => list(kind)),
  ]);
  const currentComboIds = new Set(currentCombos.map(combo => combo.id));
  const newCombos = backup.combos.filter(
    combo => !currentComboIds.has(combo.id)
  ).length;
  const currentRecordKinds = new Map<string, Kind>();
  currentByKind.forEach((records, index) => {
    for (const record of records) {
      currentRecordKinds.set(record.id, recordKinds[index]);
    }
  });
  for (const record of backup.records) {
    const currentKind = currentRecordKinds.get(record.entry.id);
    if (currentKind && currentKind !== record.kind) {
      throw new Error(
        `Backup record ID ${record.entry.id} is already used by a local ${currentKind} record.`
      );
    }
  }

  const records = recordKinds
    .map((kind, index) => {
      const currentIds = new Set(
        currentByKind[index].map(record => record.id)
      );
      const imported = backup.records.filter(record => record.kind === kind);
      const newCount = imported.filter(
        record => !currentIds.has(record.entry.id)
      ).length;
      return {
        kind,
        newCount,
        updatedCount: imported.length - newCount,
      };
    })
    .filter(record => record.newCount + record.updatedCount > 0);

  return {
    comboCount: backup.combos.length,
    newCombos,
    updatedCombos: backup.combos.length - newCombos,
    recordCount: backup.records.length,
    records,
  };
}

export async function restoreBackup(contents: string) {
  const backup = parseBackup(contents);
  const [currentBookings, currentClasses] = await Promise.all([
    list('bookings'),
    list('classes'),
  ]);
  const importedBookings = backup.records.filter(record => record.kind === 'bookings');
  const importedClasses = backup.records.filter(record => record.kind === 'classes');
  const oldReminderIds: string[] = [];
  const oldClassReminderIds: string[] = [];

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

  for (const record of importedClasses) {
    const existing = currentClasses.find(classEntry => classEntry.id === record.entry.id);
    if (record.entry.fields.status === 'Completed') {
      if (existing?.fields.classNotificationId) {
        oldClassReminderIds.push(existing.fields.classNotificationId);
      }
      delete record.entry.fields.classNotificationId;
      record.entry.fields.classReminderEnabled = 'false';
      continue;
    }
    if (!existing?.fields.classNotificationId) {
      delete record.entry.fields.classNotificationId;
      continue;
    }

    const sameReminder =
      existing.fields.classReminderEnabled === 'true' &&
      record.entry.fields.classReminderEnabled === 'true' &&
      existing.fields.name === record.entry.fields.name &&
      existing.fields.date === record.entry.fields.date &&
      (existing.fields.startTime ?? existing.fields.time) ===
        (record.entry.fields.startTime ?? record.entry.fields.time) &&
      (existing.fields.classReminderMinutes ?? '60') ===
        (record.entry.fields.classReminderMinutes ?? '60');

    if (sameReminder) {
      record.entry.fields.classNotificationId = existing.fields.classNotificationId;
    } else {
      oldClassReminderIds.push(existing.fields.classNotificationId);
      delete record.entry.fields.classNotificationId;
    }
  }

  const newReminderIds: string[] = [];
  const newReminderByRecord = new Map<string, string>();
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
          newReminderByRecord.set(record.entry.id, notificationId);
        }
      } catch (e) {
        warnings.push(`Imported bookings will not have reminders scheduled: ${String(e)}`);
        break;
      }
    }

    if (warnings.length === 0) {
      for (const record of importedClasses) {
        if (
          record.entry.fields.classReminderEnabled !== 'true' ||
          record.entry.fields.classNotificationId ||
          record.entry.fields.status === 'Completed'
        ) {
          continue;
        }
        try {
          const notificationId = await scheduleClassReminder({
            id: record.entry.id,
            name: record.entry.fields.name ?? 'Class',
            date: record.entry.fields.date ?? '',
            time: record.entry.fields.startTime ?? record.entry.fields.time ?? '',
            minutesBefore: Number(record.entry.fields.classReminderMinutes ?? '60'),
          });
          if (notificationId) {
            record.entry.fields.classNotificationId = notificationId;
            newReminderIds.push(notificationId);
            newReminderByRecord.set(record.entry.id, notificationId);
          }
        } catch (e) {
          warnings.push(`Imported classes will not have reminders scheduled: ${String(e)}`);
          break;
        }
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
        const notificationId = newReminderByRecord.get(record.entry.id);
        if (notificationId) delete record.entry.fields.notificationId;
      }
      for (const record of importedClasses) {
        const notificationId = newReminderByRecord.get(record.entry.id);
        if (notificationId) delete record.entry.fields.classNotificationId;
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
    for (const notificationId of oldClassReminderIds) {
      try {
        await cancelBookingReminder(notificationId);
      } catch (e) {
        warnings.push(`Could not cancel an old class reminder: ${String(e)}`);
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
