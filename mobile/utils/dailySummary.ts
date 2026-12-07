import { list, save } from "../repositories/records";
import { cancelBookingReminder, scheduleDailySummaries } from "./bookingReminders";
import { addDays, parseIds, summariseDay, toDateKey } from "./coaching";

const SETTINGS_ID = "timer-defaults";
const DAYS_AHEAD = 7;

// Rebuilds the next week of daily summary notifications from the current schedule.
export async function syncDailySummaries() {
  const settings = (await list("settings")).find((row) => row.id === SETTINGS_ID);
  const fields = { ...(settings?.fields ?? {}) };
  await Promise.all(
    parseIds(fields.dailyReminderIds).map((id) => cancelBookingReminder(id).catch(() => undefined))
  );
  delete fields.dailyReminderIds;

  if (fields.dailyReminder === "on") {
    const [classes, bookings] = await Promise.all([list("classes"), list("bookings")]);
    const today = toDateKey(new Date().getTime());
    const summaries = Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index))
      .map((date) => ({ date, body: summariseDay(date, classes, bookings) }))
      .filter((item): item is { date: string; body: string } => Boolean(item.body));
    try {
      const ids = await scheduleDailySummaries(fields.dailyReminderTime || "07:00", summaries);
      fields.dailyReminderIds = JSON.stringify(ids);
    } finally {
      await save("settings", fields, SETTINGS_ID);
    }
    return;
  }
  await save("settings", fields, SETTINGS_ID);
}
