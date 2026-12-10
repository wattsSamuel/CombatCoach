import { Entry, Fields, list, remove, save } from "../repositories/records";
import { cancelBookingReminder, scheduleOneHourReminder } from "./bookingReminders";

type Session = Pick<Entry, "id" | "fields">;
export type PtAttendance = "Attended" | "No-show";

export async function markPtPaid(id: string): Promise<Entry> {
  const booking = (await list("bookings")).find((entry) => entry.id === id);
  if (!booking) throw new Error("The PT booking could not be found.");
  if (booking.fields.paymentStatus === "Paid") return booking;
  const updated = { ...booking, fields: { ...booking.fields, paymentStatus: "Paid" } };
  await save("bookings", updated.fields, id);
  return updated;
}

export async function markPtAttendance(entry: Session, attendance: PtAttendance) {
  const fields: Fields = { ...entry.fields, status: "Completed", attendance };
  await cancelBookingReminder(entry.fields.notificationId).catch(() => undefined);
  delete fields.notificationId;
  await save("bookings", fields, entry.id);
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
}

export async function undoClassCompletion(entry: Session) {
  const fields: Fields = { ...entry.fields };
  delete fields.status;
  await remove("history", `class-${entry.id}`);
  await save("classes", fields, entry.id);
}
