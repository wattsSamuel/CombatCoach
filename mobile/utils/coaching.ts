export type Row = { id: string; fields: Record<string, string | undefined> };

export function parseIds(value: string | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

export function toDateKey(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function addDays(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return toDateKey(new Date(year, month - 1, day + days).getTime());
}

const isCompleted = (row: Row) => row.fields.status === "Completed";

export function studentClassAttendance(classes: Row[], studentId: string) {
  const completed = classes.filter(
    (row) => isCompleted(row) && parseIds(row.fields.rosterStudentIds).includes(studentId)
  );
  const attended = completed.filter((row) =>
    parseIds(row.fields.attendedStudentIds).includes(studentId)
  );
  return { attended: attended.length, completed: completed.length };
}

export function classAttendanceTotals(classes: Row[]) {
  const completed = classes.filter(isCompleted);
  const rostered = completed.reduce((sum, row) => sum + parseIds(row.fields.rosterStudentIds).length, 0);
  const attended = completed.reduce((sum, row) => sum + parseIds(row.fields.attendedStudentIds).length, 0);
  return { rostered, attended, rate: rostered ? Math.round((attended / rostered) * 100) : undefined };
}

export function topAttendees(classes: Row[], limit: number) {
  const counts = new Map<string, number>();
  classes.filter(isCompleted).forEach((row) =>
    parseIds(row.fields.attendedStudentIds).forEach((id) =>
      counts.set(id, (counts.get(id) ?? 0) + 1)
    )
  );
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([id, count]) => ({ id, count }));
}

// Completed sessions per 7-day window ending today, oldest window first.
export function sessionsPerWeek(rows: Row[], today: string, weeks: number) {
  return Array.from({ length: weeks }, (_, index) => {
    const weeksBack = weeks - 1 - index;
    const start = addDays(today, -(weeksBack * 7 + 6));
    const end = addDays(today, -weeksBack * 7);
    return rows.filter((row) => {
      const date = row.fields.date ?? "";
      return isCompleted(row) && date >= start && date <= end;
    }).length;
  });
}

type PtOutcome = "Attended" | "No-show";

// Completed sessions saved before attendance existed count as attended.
function ptOutcome(row: Row): PtOutcome | undefined {
  if (row.fields.attendance === "No-show") return "No-show";
  if (row.fields.attendance === "Attended" || isCompleted(row)) return "Attended";
  return undefined;
}

export function ptAttendanceCounts(bookings: Row[]) {
  return {
    attended: bookings.filter((row) => ptOutcome(row) === "Attended").length,
    noShow: bookings.filter((row) => ptOutcome(row) === "No-show").length,
  };
}

export type StudentRef = { id: string; name?: string };

function bookingsFor(bookings: Row[], student: StudentRef) {
  const name = student.name?.trim().toLowerCase();
  return bookings.filter((row) =>
    row.fields.clientId
      ? row.fields.clientId === student.id
      : Boolean(name) && row.fields.client?.trim().toLowerCase() === name
  );
}

// Attendance totals plus the current run of consecutive no-shows, newest first.
export function studentPtAttendance(bookings: Row[], student: StudentRef) {
  const outcomes = bookingsFor(bookings, student)
    .map((row) => ({ row, outcome: ptOutcome(row) }))
    .filter((item): item is { row: Row; outcome: PtOutcome } => item.outcome !== undefined)
    .sort((left, right) =>
      `${right.row.fields.date ?? ""} ${right.row.fields.time ?? ""}`.localeCompare(
        `${left.row.fields.date ?? ""} ${left.row.fields.time ?? ""}`
      )
    );
  const streak = outcomes.findIndex((item) => item.outcome !== "No-show");
  return {
    attended: outcomes.filter((item) => item.outcome === "Attended").length,
    noShow: outcomes.filter((item) => item.outcome === "No-show").length,
    noShowStreak: streak === -1 ? outcomes.length : streak,
  };
}

export function noShowStreaks(
  bookings: Row[],
  students: (StudentRef & { inactive?: boolean })[],
  threshold = 2
) {
  return students
    .filter((student) => !student.inactive)
    .map((student) => ({
      id: student.id,
      name: student.name ?? "Unknown student",
      streak: studentPtAttendance(bookings, student).noShowStreak,
    }))
    .filter((item) => item.streak >= threshold)
    .sort((left, right) => right.streak - left.streak);
}

// Plain-text recap of the 7 days ending on `today`, suitable for the share sheet.
export function weeklySummaryText(
  classes: Row[],
  bookings: Row[],
  students: StudentRef[],
  today: string
) {
  const start = addDays(today, -6);
  const inWeek = (row: Row) => {
    const date = row.fields.date ?? "";
    return isCompleted(row) && date >= start && date <= today;
  };
  const weekClasses = classes.filter(inWeek);
  const weekPt = bookings.filter(inWeek);
  const pt = ptAttendanceCounts(weekPt);
  const totals = classAttendanceTotals(weekClasses);
  const names = new Map(students.map((student) => [student.id, student.name ?? "Unknown student"]));
  const top = topAttendees(weekClasses, 3).map(({ id, count }) => `${names.get(id) ?? "Unknown student"} (${count})`);

  return [
    `Weekly coaching summary (${start} to ${today})`,
    `Group classes completed: ${weekClasses.length}`,
    `PT sessions completed: ${weekPt.length} (${pt.attended} attended, ${pt.noShow} no-show)`,
    `Class attendance: ${totals.rate === undefined ? "no data" : `${totals.rate}%`}`,
    top.length ? `Most present: ${top.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// Plain-text summary of the day's outstanding sessions, or undefined when there are none.
export function summariseDay(date: string, classes: Row[], bookings: Row[]) {
  const classRows = classes.filter((row) => row.fields.date === date && !isCompleted(row));
  const bookingRows = bookings.filter((row) => row.fields.date === date && !isCompleted(row));
  if (classRows.length + bookingRows.length === 0) return undefined;

  const entries = [
    ...classRows.map((row) => ({
      time: row.fields.startTime ?? row.fields.time ?? "",
      name: row.fields.name || "Class",
    })),
    ...bookingRows.map((row) => ({
      time: row.fields.time ?? "",
      name: row.fields.client || "PT session",
    })),
  ].sort((left, right) => left.time.localeCompare(right.time));

  const counts = [
    classRows.length ? `${classRows.length} ${classRows.length === 1 ? "class" : "classes"}` : "",
    bookingRows.length ? `${bookingRows.length} PT` : "",
  ].filter(Boolean);
  const first = entries[0];
  return `${counts.join(" · ")}. First up: ${first.time ? `${first.time} ` : ""}${first.name}.`;
}
