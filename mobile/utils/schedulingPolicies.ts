import { Entry, Fields, list } from "../repositories/records";
import { isValidTime, parseDateKey, startTimestamp } from "./dates";

export type CoachSettings = Fields;
export type AvailabilityDay = { enabled: boolean; start: string; end: string };

export const weekDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function availabilityForDay(settings: Fields, day: number): AvailabilityDay {
  const index = Math.max(0, Math.min(6, day));
  return {
    enabled: settings[`availability${index}Enabled`] !== "false",
    start: settings[`availability${index}Start`] ?? "09:00",
    end: settings[`availability${index}End`] ?? "17:00",
  };
}

function minutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export async function loadCoachSettings() {
  const rows = await list("settings");
  return (rows.find(row => row.id === "timer-defaults") ?? rows[0])?.fields ?? {};
}

export function validateAvailability(
  date: string,
  startTime: string,
  endTime: string,
  settings: Fields,
  now = Date.now(),
  explicitAvailability: Pick<Entry, "fields">[] = []
) {
  const day = parseDateKey(date);
  if (!day || !isValidTime(startTime) || !isValidTime(endTime)) {
    return "Enter a valid date and time.";
  }
  const start = startTimestamp(date, startTime);
  if (start === undefined) return "Enter a valid start time.";

  const minimumNotice = Math.max(0, Number(settings.minimumBookingNoticeHours) || 0);
  if (minimumNotice > 0 && start - now < minimumNotice * 3_600_000) {
    return `Bookings need at least ${minimumNotice} hours notice.`;
  }

  if (settings.coachAvailabilityEnabled !== "true") return "";
  const explicitWindows = explicitAvailability
    .filter(window =>
      window.fields.date === date &&
      window.fields.status !== "Cancelled"
    )
    .map(window => ({
      start: window.fields.startTime ?? "",
      end: window.fields.endTime ?? "",
    }))
    .filter(window =>
      isValidTime(window.start) &&
      isValidTime(window.end) &&
      window.start < window.end
    );
  if (explicitWindows.length > 0) {
    const fits = explicitWindows.some(window =>
      minutes(startTime) >= minutes(window.start) &&
      minutes(endTime) <= minutes(window.end)
    );
    return fits
      ? ""
      : `The session must fit within PT availability for ${date} (${explicitWindows.map(window => `${window.start}–${window.end}`).join(", ")}).`;
  }
  const availability = availabilityForDay(settings, day.getDay());
  if (!availability.enabled) return `You are not available on ${weekDays[day.getDay()]}.`;
  if (!isValidTime(availability.start) || !isValidTime(availability.end) || availability.start >= availability.end) {
    return "Coach availability times are invalid. Update them in Settings.";
  }
  if (minutes(startTime) < minutes(availability.start) || minutes(endTime) > minutes(availability.end)) {
    return `The session must fit within ${availability.start}–${availability.end} on ${weekDays[day.getDay()]}.`;
  }
  return "";
}

export function cancellationPolicy(fields: Fields, settings: Fields, now = Date.now()) {
  const start = startTimestamp(fields.date ?? "", fields.time ?? fields.startTime ?? "");
  const noticeHours = Math.max(0, Number(settings.cancellationNoticeHours) || 0);
  const late = start !== undefined && start - now < noticeHours * 3_600_000;
  const fee = late ? Math.max(0, Number(settings.lateCancellationFee) || 0) : 0;
  return {
    late,
    fee,
    restoreCredit: settings.restoreCreditOnTimeCancellation === "true" && !late,
  };
}

export function applyCancellationPolicy(entry: Pick<Entry, "fields">, settings: Fields, now = Date.now()) {
  const policy = cancellationPolicy(entry.fields, settings, now);
  return {
    cancellationIsLate: policy.late ? "true" : "false",
    cancellationFee: policy.fee > 0 ? String(policy.fee) : "",
    packageCreditRestored: policy.restoreCredit ? "true" : "false",
    cancelledAt: new Date(now).toISOString(),
  };
}
