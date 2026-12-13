export type IcsEvent = {
  uid: string;
  title: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  description?: string;
};

const escapeText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Floating local time (no timezone) so events appear at the same wall-clock time on any device.
function stamp(date: string, time: string, addMinutes = 0) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute + addMinutes));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
}

type Row = { id: string; fields: Record<string, string | undefined> };

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

// Upcoming (today onwards) PT bookings and planned classes as calendar events.
export function scheduleEvents(bookings: Row[], classes: Row[], today: string): IcsEvent[] {
  const pt = bookings
    .filter((row) => !["Completed", "Cancelled"].includes(row.fields.status ?? "") && (row.fields.date ?? "") >= today && row.fields.time)
    .map((row) => ({
      uid: row.id,
      title: `PT: ${row.fields.client ?? "Client"}`,
      date: row.fields.date as string,
      startTime: row.fields.time as string,
      durationMinutes: Number(row.fields.duration) > 0 ? Number(row.fields.duration) : 60,
      description: row.fields.notes,
    }));
  const group = classes
    .filter((row) => !["Completed", "Cancelled"].includes(row.fields.status ?? "") && (row.fields.date ?? "") >= today && row.fields.startTime)
    .map((row) => {
      const start = row.fields.startTime as string;
      const length = row.fields.endTime ? minutesOf(row.fields.endTime) - minutesOf(start) : 0;
      return {
        uid: row.id,
        title: row.fields.name ?? "Class",
        date: row.fields.date as string,
        startTime: start,
        durationMinutes: length > 0 ? length : 60,
        description: row.fields.drills,
      };
    });
  return [...pt, ...group].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

export function ptReminderMessage(fields: Record<string, string | undefined>, coachName?: string) {
  const sign = coachName ? ` See you then! – ${coachName}` : " See you then!";
  return `Hi ${fields.client ?? "there"}, a reminder of your PT session on ${fields.date} at ${fields.time}.${sign}`;
}

export function buildIcs(events: IcsEvent[], now = new Date()) {
  const created = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Combat Coach//EN", "CALSCALE:GREGORIAN"];
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}@combatcoach`,
      `DTSTAMP:${created}`,
      `DTSTART:${stamp(event.date, event.startTime)}`,
      `DTEND:${stamp(event.date, event.startTime, event.durationMinutes)}`,
      `SUMMARY:${escapeText(event.title)}`
    );
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

