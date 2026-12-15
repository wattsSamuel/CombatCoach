import { getDatabase } from "../database/database";
import {
  cancelBookingReminder,
  scheduleClassReminder,
  scheduleOneHourReminder,
} from "./bookingReminders";
import { markRecordsChanged } from "./recordRevision";
import type { Fields } from "../repositories/records";

type PendingReminder = { record_id: string; old_notification_id: string | null };
type RecordRow = { kind: string; payload: string };

export async function rebuildCloudReminders() {
  const db = await getDatabase();
  const pending = await db.getAllAsync<PendingReminder>(
    "SELECT record_id, old_notification_id FROM cloud_sync_reminders"
  );
  for (const item of pending) {
    if (item.old_notification_id) await cancelBookingReminder(item.old_notification_id);
    const row = await db.getFirstAsync<RecordRow>(
      "SELECT kind, payload FROM coach_records WHERE id = ?", [item.record_id]
    );
    if (!row || (row.kind !== "classes" && row.kind !== "bookings")) {
      await db.runAsync("DELETE FROM cloud_sync_reminders WHERE record_id = ?", [item.record_id]);
      continue;
    }

    const fields: Fields = JSON.parse(row.payload);
    const field = row.kind === "classes" ? "classNotificationId" : "notificationId";
    let notificationId: string | undefined;
    if (!fields[field] && !["Completed", "Cancelled"].includes(fields.status ?? "")) {
      if (row.kind === "bookings") {
        notificationId = await scheduleOneHourReminder({
          id: item.record_id, client: fields.client ?? "", date: fields.date ?? "", time: fields.time ?? "",
        });
      } else if (fields.classReminderEnabled === "true") {
        notificationId = await scheduleClassReminder({
          id: item.record_id,
          name: fields.name ?? "Class",
          date: fields.date ?? "",
          time: fields.startTime ?? fields.time ?? "",
          minutesBefore: Number(fields.classReminderMinutes ?? "60"),
        });
      }
    }
    let committed = false;
    await db.withExclusiveTransactionAsync(async txn => {
      const current = await txn.getFirstAsync<RecordRow>(
        "SELECT kind, payload FROM coach_records WHERE id = ?", [item.record_id]
      );
      if (!current || current.kind !== row.kind || current.payload !== row.payload) return;
      if (notificationId) {
        await txn.runAsync("UPDATE coach_records SET payload = ? WHERE id = ?",
          [JSON.stringify({ ...fields, [field]: notificationId }), item.record_id]);
      }
      await txn.runAsync("DELETE FROM cloud_sync_reminders WHERE record_id = ?", [item.record_id]);
      committed = true;
    });
    if (!committed && notificationId) await cancelBookingReminder(notificationId);
    if (committed && notificationId) markRecordsChanged();
  }
}
