import { Entry, Fields, list, remove, save, saveMany } from "../repositories/records";
import {
  cancelBookingReminder,
  scheduleClassReminder,
  scheduleOneHourReminder,
} from "./bookingReminders";
import { parsePaymentAmount } from "./currency";
import { removeScheduleCalendarEvent, syncScheduleCalendarEvent } from "./calendarIntegration";
import { applyCancellationPolicy, loadCoachSettings } from "./schedulingPolicies";

type Session = Pick<Entry, "id" | "fields">;
export type PtAttendance = "Attended" | "No-show";
export type ScheduleStatus = "Planned" | "Completed" | "Cancelled";

export async function cancelScheduleEntry(kind: "bookings" | "classes", entry: Session) {
  // Cancellation retains financial and attendance data so the record remains visible for reporting.
  const policy = kind === "bookings"
    ? applyCancellationPolicy(entry, await loadCoachSettings())
    : {};
  const fields: Fields = { ...entry.fields, ...policy, status: "Cancelled" };
  if (kind === "bookings") await cancelBookingReminder(entry.fields.notificationId).catch(() => undefined);
  else await cancelBookingReminder(entry.fields.classNotificationId).catch(() => undefined);
  delete fields.notificationId;
  delete fields.classNotificationId;
  await removeScheduleCalendarEvent(entry);
  delete fields.calendarEventId;
  delete fields.calendarId;
  await save(kind, fields, entry.id);
  return { ...entry, fields };
}

export async function restoreScheduleEntry(kind: "bookings" | "classes", entry: Session) {
  const fields: Fields = { ...entry.fields, status: "Planned" };
  delete fields.notificationId;
  delete fields.classNotificationId;
  if (kind === "bookings" && entry.fields.client && entry.fields.date && entry.fields.time) {
    const notificationId = await scheduleOneHourReminder({
      id: entry.id,
      client: entry.fields.client,
      date: entry.fields.date,
      time: entry.fields.time,
    });
    if (notificationId) fields.notificationId = notificationId;
  } else if (
    kind === "classes" &&
    entry.fields.classReminderEnabled === "true" &&
    entry.fields.date &&
    (entry.fields.startTime || entry.fields.time)
  ) {
    const notificationId = await scheduleClassReminder({
      id: entry.id,
      name: entry.fields.name || "Class",
      date: entry.fields.date,
      time: (entry.fields.startTime || entry.fields.time) as string,
      minutesBefore: Number(entry.fields.classReminderMinutes || "60"),
    });
    if (notificationId) fields.classNotificationId = notificationId;
  }
  await save(kind, fields, entry.id);
  if (fields.calendarEventId) {
    const eventId = await syncScheduleCalendarEvent(
      { id: entry.id, fields },
      kind === "bookings" ? "PT" : "Class"
    );
    if (eventId) fields.calendarEventId = eventId;
  }
  return { ...entry, fields };
}

async function updatePtPayment(id: string, changes: Fields): Promise<Entry> {
  const booking = (await list("bookings")).find((entry) => entry.id === id);
  if (!booking) throw new Error("The PT booking could not be found.");
  const updated = { ...booking, fields: { ...booking.fields, ...changes } };
  await save("bookings", updated.fields, id);
  return updated;
}

export function markPtPaid(id: string, paymentMethod = "Not recorded", amountPaid?: number) {
  return updatePtPaymentForAmount(id, paymentMethod, amountPaid);
}

async function updatePtPaymentForAmount(
  id: string,
  paymentMethod: string,
  amountPaid?: number
) {
  const booking = (await list("bookings")).find((entry) => entry.id === id);
  if (!booking) throw new Error("The PT booking could not be found.");
  const rate = parsePaymentAmount(booking.fields.rate);
  if (rate === undefined) throw new Error("Add a valid session rate before recording payment.");
  const previousPaid = Number(booking.fields.amountPaid) || 0;
  const nextPaid = amountPaid === undefined
    ? rate
    : Math.min(rate, previousPaid + amountPaid);
  if (!Number.isFinite(nextPaid) || nextPaid <= previousPaid) {
    throw new Error("Enter a payment amount greater than zero.");
  }
  return updatePtPayment(id, {
    paymentStatus: nextPaid >= rate ? "Paid" : "Partial",
    amountPaid: nextPaid.toFixed(2),
    paymentMethod,
    paidAt: new Date().toISOString(),
  });
}

export function setPtRate(id: string, rate: string) {
  if (parsePaymentAmount(rate) === undefined) throw new Error("Enter a non-negative session rate.");
  return updatePtPayment(id, { rate: rate.trim() });
}

export async function setMissingPtRates(ids: string[], rate: string) {
  // Re-read records and update only sessions still missing a valid rate before the batch write.
  if (parsePaymentAmount(rate) === undefined) {
    throw new Error("Enter a non-negative session rate.");
  }
  const uniqueIds = new Set(ids);
  if (uniqueIds.size === 0) return [];
  const bookings = (await list("bookings")).filter(
    (booking) =>
      uniqueIds.has(booking.id) &&
      parsePaymentAmount(booking.fields.rate) === undefined
  );
  if (bookings.length !== uniqueIds.size) {
    throw new Error("One or more uncosted PT bookings are no longer available.");
  }
  const updated = bookings.map((booking) => ({
    ...booking,
    fields: { ...booking.fields, rate: rate.trim() },
  }));
  await saveMany(
    "bookings",
    updated.map(({ id, fields }) => ({ id, fields }))
  );
  return updated;
}

export async function markPtAttendance(entry: Session, attendance: PtAttendance) {
  // Completing a booking consumes a package credit and records the attendance outcome.
  const fields: Fields = { ...entry.fields, status: "Completed", attendance };
  await cancelBookingReminder(entry.fields.notificationId).catch(() => undefined);
  delete fields.notificationId;
  await save("bookings", fields, entry.id);
  await syncScheduleCalendarEvent({ id: entry.id, fields }, "PT");
  if (attendance === "Attended") {
    await save(
      "history",
      {
        ...fields,
        name: entry.fields.client || "PT session",
        date: entry.fields.date || new Date().toISOString(),
        source: "PT",
        bookingId: entry.id,
      },
      `pt-${entry.id}`
    );
  }
}

export async function undoPtCompletion(entry: Session) {
  const fields: Fields = { ...entry.fields };
  delete fields.status;
  delete fields.attendance;
  const { client, date, time } = entry.fields;
  if (client && date && time) {
    // Restores the reminder when the session has not started yet; failures are non-fatal.
    const id = await scheduleOneHourReminder({ id: entry.id, client, date, time }).catch(
      () => undefined
    );
    if (id) fields.notificationId = id;
  }
  await save("bookings", fields, entry.id);
  await syncScheduleCalendarEvent({ id: entry.id, fields }, "PT");
  await remove("history", `pt-${entry.id}`);
}

export async function undoClassCompletion(entry: Session) {
  const fields: Fields = { ...entry.fields };
  delete fields.status;
  delete fields.classNotificationId;
  if (
    fields.classReminderEnabled === "true" &&
    fields.date &&
    (fields.startTime || fields.time)
  ) {
    const notificationId = await scheduleClassReminder({
      id: entry.id,
      name: fields.name || "Class",
      date: fields.date,
      time: (fields.startTime || fields.time) as string,
      minutesBefore: Number(fields.classReminderMinutes || "60"),
    });
    if (notificationId) fields.classNotificationId = notificationId;
  }
  await remove("history", `class-${entry.id}`);
  await save("classes", fields, entry.id);
  await syncScheduleCalendarEvent({ id: entry.id, fields }, "Class");
}
