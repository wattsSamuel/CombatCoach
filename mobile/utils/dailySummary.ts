import { list, save } from "../repositories/records";
import { cancelBookingReminder, scheduleDailySummaries } from "./bookingReminders";
import { addDays, parseIds, summariseDay, toDateKey } from "./coaching";

const SETTINGS_ID = "timer-defaults";
const DAYS_AHEAD = 7;

async function rebuild() {
  const settings = (await list("settings")).find((row) => row.id === SETTINGS_ID);
  const fields = { ...(settings?.fields ?? {}) };
  const oldIds = parseIds(fields.dailyReminderIds);
  if (fields.dailyReminder !== "on" && oldIds.length === 0) return;

  if (fields.dailyReminder !== "on") {
    await Promise.all(oldIds.map(id => cancelBookingReminder(id).catch(() => undefined)));
    delete fields.dailyReminderIds;
    await save("settings", fields, SETTINGS_ID);
    lastSummarySignature = "";
    return;
  }

  const [classes, bookings] = await Promise.all([list("classes"), list("bookings")]);
  const today = toDateKey(new Date().getTime());
  const summaries = Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index))
    .map((date) => ({ date, body: summariseDay(date, classes, bookings) }))
    .filter((item): item is { date: string; body: string } => Boolean(item.body));
  const signature = JSON.stringify({
    date: today,
    time: fields.dailyReminderTime || "07:00",
    summaries,
  });
  if (signature === lastSummarySignature && oldIds.length > 0) return;

  await Promise.all(oldIds.map(id => cancelBookingReminder(id).catch(() => undefined)));
  delete fields.dailyReminderIds;
  try {
    const ids = await scheduleDailySummaries(fields.dailyReminderTime || "07:00", summaries);
    fields.dailyReminderIds = JSON.stringify(ids);
    lastSummarySignature = signature;
  } finally {
    await save("settings", fields, SETTINGS_ID);
  }
}

let queue: Promise<unknown> = Promise.resolve();
let lastSummarySignature = "";

// Rebuilds the next week of daily summary notifications; calls run one at a time.
export function syncDailySummaries() {
  const run = queue.then(rebuild, rebuild);
  queue = run.catch(() => undefined);
  return run;
}

// Fire-and-forget variant for use after schedule changes.
export function refreshDailySummaries() {
  void syncDailySummaries().catch(() => undefined);
}
