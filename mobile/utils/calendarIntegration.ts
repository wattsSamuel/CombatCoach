import { Platform } from "react-native";
import * as Calendar from "expo-calendar";

import { Entry } from "../repositories/records";
import { parseDateKey, isValidTime } from "./dates";

export type ScheduleEntryType = "PT" | "Class";
type ScheduleCalendarEntry = Pick<Entry, "id" | "fields">;

function eventDates(entry: ScheduleCalendarEntry, type: ScheduleEntryType) {
  const { fields } = entry;
  const date = fields.date ?? "";
  const time = type === "PT" ? fields.time ?? "" : fields.startTime ?? fields.time ?? "";
  const day = parseDateKey(date);
  if (!day || !isValidTime(time)) {
    throw new Error("This session needs a valid date and start time before it can be added to a calendar.");
  }

  const [hour, minute] = time.split(":").map(Number);
  const startDate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
  let endDate: Date;

  if (type === "Class" && fields.endTime && isValidTime(fields.endTime)) {
    const [endHour, endMinute] = fields.endTime.split(":").map(Number);
    endDate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), endHour, endMinute);
  } else {
    const duration = Number(fields.duration);
    endDate = new Date(startDate.getTime() + (Number.isFinite(duration) && duration > 0 ? duration : 60) * 60_000);
  }

  if (endDate <= startDate) {
    throw new Error("The calendar end time must be after the start time.");
  }
  return { startDate, endDate };
}

export function calendarEventForEntry(
  entry: ScheduleCalendarEntry,
  type: ScheduleEntryType,
  coachName?: string
): Calendar.AddEventWithFormOptions {
  const { fields } = entry;
  const notes = [
    coachName ? `Coach: ${coachName}` : fields.coach ? `Coach: ${fields.coach}` : "",
    fields.sessionGoal ? `Focus: ${fields.sessionGoal}` : "",
    fields.warmup ? `Warm-up: ${fields.warmup}` : "",
    fields.drills ? `Plan: ${fields.drills}` : "",
    fields.sparring ? `Finish: ${fields.sparring}` : "",
    fields.notes ? fields.notes : "",
  ].filter(Boolean).join("\n");

  return {
    title: type === "PT" ? `PT: ${fields.client ?? "Client"}` : fields.name ?? "Class",
    ...eventDates(entry, type),
    notes: notes || undefined,
  };
}

export async function addScheduleEntryToCalendar(
  entry: ScheduleCalendarEntry,
  type: ScheduleEntryType,
  coachName?: string
) {
  if (!(await Calendar.isAvailableAsync())) {
    throw new Error("Device calendar integration is not available on this platform.");
  }

  const permission = await Calendar.requestCalendarPermissions(true);
  if (permission.status !== "granted") {
    throw new Error("Calendar permission is required. Allow calendar access in your device settings and try again.");
  }

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const target = Platform.OS === "android"
    ? calendars.find(calendar => calendar.isPrimary && calendar.allowsModifications)
      ?? calendars.find(calendar => calendar.allowsModifications)
    : calendars[0];

  if (!target) {
    throw new Error("No writable device calendar was found.");
  }

  return target.addEventWithForm(calendarEventForEntry(entry, type, coachName));
}
