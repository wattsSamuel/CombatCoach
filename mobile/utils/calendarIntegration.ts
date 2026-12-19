import { Platform } from "react-native";
import * as Calendar from "expo-calendar";

import { Entry } from "../repositories/records";
import { parseDateKey, isValidTime, toDateKey } from "./dates";
import { list } from "../repositories/records";

export type ScheduleEntryType = "PT" | "Class" | "Availability";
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

  if ((type === "Class" || type === "Availability") && fields.endTime && isValidTime(fields.endTime)) {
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
    title: type === "PT"
      ? `PT: ${fields.client ?? "Client"}`
      : type === "Availability"
        ? "PT availability"
        : fields.name ?? "Class",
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

  const permission = await Calendar.requestCalendarPermissions();
  if (permission.status !== "granted") {
    throw new Error("Calendar permission is required. Allow calendar access in your device settings and try again.");
  }

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const settingRows = await list("settings");
  const settings = (settingRows.find(row => row.id === "timer-defaults") ?? settingRows[0])?.fields ?? {};
  const preferred = calendars.find(calendar => calendar.id === settings.calendarId);
  const target = preferred ?? (Platform.OS === "android"
    ? calendars.find(calendar => calendar.isPrimary && calendar.allowsModifications)
      ?? calendars.find(calendar => calendar.allowsModifications)
    : calendars[0]);

  if (!target) {
    throw new Error("No writable device calendar was found.");
  }
  const details = calendarEventForEntry(entry, type, coachName);
  const overlap = await target.listEvents(
    new Date(new Date(details.startDate as Date).getTime() - 1),
    new Date(new Date(details.endDate as Date).getTime() + 1)
  );
  const start = new Date(details.startDate as Date).getTime();
  const end = new Date(details.endDate as Date).getTime();
  if (type !== "Availability" && overlap.some(event =>
    new Date(event.startDate).getTime() < end &&
    new Date(event.endDate).getTime() > start
  )) {
    throw new Error(`Your selected calendar already has an event during this session. Choose another time or calendar.`);
  }

  const event = await target.createEvent({
    ...details,
  });
  return { id: event.id, calendarId: target.id };
}

export async function syncScheduleCalendarEvent(
  entry: ScheduleCalendarEntry,
  type: ScheduleEntryType,
  coachName?: string
) {
  if (!entry.fields.calendarEventId) return undefined;
  const permission = await Calendar.getCalendarPermissions();
  if (permission.status !== "granted") {
    throw new Error("The linked calendar event could not be updated because calendar access is no longer allowed.");
  }
  const event = await Calendar.ExpoCalendarEvent.get(entry.fields.calendarEventId);
  await event.update(calendarEventForEntry(entry, type, coachName));
  return entry.fields.calendarEventId;
}

export async function removeScheduleCalendarEvent(entry: ScheduleCalendarEntry) {
  if (!entry.fields.calendarEventId) return;
  const permission = await Calendar.getCalendarPermissions();
  if (permission.status !== "granted") {
    throw new Error("The linked calendar event could not be removed because calendar access is no longer allowed.");
  }
  try {
    const event = await Calendar.ExpoCalendarEvent.get(entry.fields.calendarEventId);
    await event.delete();
  } catch (cause) {
    if (!String(cause).includes("not found")) throw cause;
  }
}

export async function readScheduleCalendarEvent(entry: ScheduleCalendarEntry) {
  if (!entry.fields.calendarEventId) return undefined;
  const permission = await Calendar.getCalendarPermissions();
  if (permission.status !== "granted") {
    throw new Error("Calendar access is needed to refresh linked sessions.");
  }
  const event = await Calendar.ExpoCalendarEvent.get(entry.fields.calendarEventId);
  const start = new Date(event.startDate);
  const end = new Date(event.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("A linked calendar event has an invalid start or end time.");
  }
  return { start, end };
}

export async function pullScheduleCalendarChanges(
  entry: ScheduleCalendarEntry,
  type: ScheduleEntryType
) {
  const eventDates = await readScheduleCalendarEvent(entry);
  if (!eventDates) return undefined;
  const { start, end } = eventDates;
  const fields = {
    ...entry.fields,
    date: toDateKey(start),
    [type === "PT" ? "time" : "startTime"]: `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`,
  };
  if (type === "PT") {
    fields.duration = String(Math.round((end.getTime() - start.getTime()) / 60_000));
  } else {
    fields.endTime = `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
  }
  return fields;
}
