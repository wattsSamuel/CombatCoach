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

export function ptAttendanceCounts(bookings: Row[]) {
  return {
    attended: bookings.filter((row) => row.fields.attendance === "Attended").length,
    noShow: bookings.filter((row) => row.fields.attendance === "No-show").length,
  };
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
