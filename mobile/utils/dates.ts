export function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Returns undefined unless the value is a real calendar date in YYYY-MM-DD form.
export function parseDateKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    year < 100 ||
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  return date;
}

export const isValidDateKey = (value: string) => parseDateKey(value) !== undefined;

export function compareUpcomingDate(
  leftDate: string | undefined,
  leftTime: string | undefined,
  rightDate: string | undefined,
  rightTime: string | undefined,
  today = toDateKey(new Date()),
  currentTime = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`
) {
  const leftValid = Boolean(leftDate && isValidDateKey(leftDate));
  const rightValid = Boolean(rightDate && isValidDateKey(rightDate));
  if (!leftValid || !rightValid) return Number(!leftValid) - Number(!rightValid);

  const leftKey = `${leftDate}${leftTime ? `T${leftTime}` : ""}`;
  const rightKey = `${rightDate}${rightTime ? `T${rightTime}` : ""}`;
  const leftUpcoming = leftDate !== today || !leftTime || leftTime >= currentTime
    ? leftDate! >= today
    : false;
  const rightUpcoming = rightDate !== today || !rightTime || rightTime >= currentTime
    ? rightDate! >= today
    : false;

  if (leftUpcoming !== rightUpcoming) return leftUpcoming ? -1 : 1;
  return leftUpcoming
    ? leftKey.localeCompare(rightKey)
    : rightKey.localeCompare(leftKey);
}

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Friendly display form such as "Mon 3 Mar"; "Today"/"Tomorrow" relative to `today`. Invalid input is returned as is.
export function formatDate(value: string, today?: string) {
  const date = parseDateKey(value);
  if (!date) return value;
  if (today && value === today) return "Today";
  const base = today ? parseDateKey(today) : undefined;
  if (base && Math.round((date.getTime() - base.getTime()) / 86400000) === 1) return "Tomorrow";
  return `${dayNames[date.getDay()]} ${date.getDate()} ${monthNames[date.getMonth()]}`;
}

export const isValidTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// Local start timestamp for a date key and HH:MM time, or undefined when either is invalid.
export function startTimestamp(date: string, time: string) {
  const day = parseDateKey(date);
  if (!day || !isValidTime(time)) return undefined;
  const [hour, minute] = time.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime();
}

// True when no backup has been made, or the last one is at least `days` days old.
export function backupIsDue(lastBackupAt: string | undefined, now: number, days = 7) {
  const last = lastBackupAt ? new Date(lastBackupAt).getTime() : NaN;
  return Number.isNaN(last) || now - last >= days * 86400000;
}

// Accepts a date key or an ISO timestamp and returns the local date key.
export function normaliseDateKey(value: string | undefined) {
  if (!value) return undefined;
  if (!value.includes("T")) return isValidDateKey(value) ? value : undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : toDateKey(parsed);
}
