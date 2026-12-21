import { toDateKey as formatDateKey } from "./dates";

export type Row = { id: string; fields: Record<string, string | undefined> };

export function belongsToCoach(assignedCoach: string | undefined, coachName: string) {
  return !coachName || !assignedCoach || assignedCoach.toLowerCase() === coachName.toLowerCase();
}

export function packageCoveredBookings(bookings: Row[], student: StudentRef) {
  return bookingsFor(bookings, student).filter(
    booking => booking.fields.paymentSource === "package"
  );
}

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
  return formatDateKey(new Date(timestamp));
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

export function attendanceTotals(
  bookings: Row[],
  classes: Row[],
  start: string,
  end: string
) {
  const inRange = (row: Row) => {
    const date = row.fields.date ?? "";
    return date >= start && date <= end;
  };
  const pt = ptAttendanceCounts(bookings.filter(inRange));
  const classTotals = classAttendanceTotals(classes.filter(inRange));
  const attended = pt.attended + classTotals.attended;
  const completed = pt.attended + pt.noShow + classTotals.rostered;
  return {
    attended,
    completed,
    rate: completed ? Math.round((attended / completed) * 100) : undefined,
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
  today: string,
  includeClasses = true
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
    includeClasses ? `Group classes completed: ${weekClasses.length}` : "",
    `PT sessions completed: ${weekPt.length} (${pt.attended} attended, ${pt.noShow} no-show)`,
    includeClasses
      ? `Class attendance: ${totals.rate === undefined ? "no data" : `${totals.rate}%`}`
      : "",
    includeClasses && top.length ? `Most present: ${top.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// Plain-text summary of the day's outstanding sessions, or undefined when there are none.
export function summariseDay(date: string, classes: Row[], bookings: Row[]) {
  const classRows = classes.filter((row) => row.fields.date === date && !isCompleted(row) && row.fields.status !== "Cancelled");
  const bookingRows = bookings.filter((row) => row.fields.date === date && !isCompleted(row) && row.fields.status !== "Cancelled");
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

export type PackageStudent = StudentRef & {
  inactive?: boolean;
  credits?: number;
  packageStart?: string;
  unpaid?: boolean;
};

function sameStudent(row: Row, student: StudentRef) {
  const clientId = row.fields.clientId;
  if (clientId) return clientId === student.id;
  const name = (row.fields.student ?? "").trim().toLowerCase();
  return !!name && name === (student.name ?? "").trim().toLowerCase();
}

// Maps a student record's fields onto the shape the package helpers need.
// Purchases add their sessions to any credits set on the student, and the earliest start wins.
export function packageStudent(row: Row, purchases: Row[] = []): PackageStudent {
  const legacy = Number(row.fields.ptCredits);
  const base = Number.isInteger(legacy) && legacy > 0 ? legacy : 0;
  const mine = purchases.filter((purchase) =>
    sameStudent(purchase, { id: row.id, name: row.fields.name })
  );
  const bought = mine.reduce((sum, purchase) => {
    const sessions = Number(purchase.fields.sessions);
    return sum + (Number.isInteger(sessions) && sessions > 0 ? sessions : 0);
  }, 0);
  const starts = [row.fields.ptPackageStart, ...mine.map((purchase) => purchase.fields.date)].filter(
    (date): date is string => !!date
  );
  const total = base + bought;
  return {
    id: row.id,
    name: row.fields.name,
    inactive: row.fields.status === "Inactive",
    credits: total > 0 ? total : undefined,
    packageStart: starts.length ? starts.reduce((a, b) => (a < b ? a : b)) : undefined,
    unpaid: row.fields.ptPaid === "Unpaid" || mine.some((purchase) => purchase.fields.paid === "Unpaid"),
  };
}

// Revenue from paid purchases per calendar month (YYYY-MM), oldest first, for the last `months` months.
export function monthlyIncome(purchases: Row[], today: string, months: number) {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: months }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (months - 1 - index), 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    const total = purchases
      .filter((purchase) => purchase.fields.paid !== "Unpaid" && (purchase.fields.date ?? "").startsWith(key))
      .reduce((sum, purchase) => sum + (Number(purchase.fields.amount) || 0), 0);
    return { month: key, total };
  });
}

export function monthlyPtIncome(
  purchases: Row[],
  bookings: Row[],
  students: Row[],
  today: string,
  months: number
) {
  const totals = new Map(
    monthlyIncome(purchases, today, months).map(month => [month.month, month.total])
  );
  const paidSessionTotal = (row: Row) =>
    row.fields.paymentStatus === "Paid"
      ? Number(row.fields.rate) || 0
      : 0;
  bookings.forEach(booking => {
    if (booking.fields.paymentSource === "package") return;
    if (booking.fields.status === "Cancelled") return;
    const date = booking.fields.date ?? "";
    const month = date.slice(0, 7);
    if (totals.has(month)) {
      totals.set(month, (totals.get(month) ?? 0) + paidSessionTotal(booking));
    }
  });
  students.forEach(student => {
    if (student.fields.ptPaid !== "Paid") return;
    const month = (student.fields.ptPaymentDate ?? "").slice(0, 7);
    if (totals.has(month)) {
      totals.set(month, (totals.get(month) ?? 0) + (Number(student.fields.ptPaymentAmount) || 0));
    }
  });
  return monthlyIncome(purchases, today, months).map(({ month }) => ({
    month,
    total: totals.get(month) ?? 0,
  }));
}

export function ptFinancialSummary(
  purchases: Row[],
  bookings: Row[],
  students: Row[],
  today: string
) {
  const startOfMonth = `${today.slice(0, 7)}-01`;
  const inMonth = (date?: string) => Boolean(date && date >= startOfMonth && date <= today);
  const pastInMonth = (date?: string) => Boolean(inMonth(date) && date && date < today);
  let paid = 0;
  let outstanding = 0;
  let projected = 0;
  purchases.forEach(purchase => {
    if (!inMonth(purchase.fields.date)) return;
    const amount = Number(purchase.fields.amount) || 0;
    if (purchase.fields.paid === "Paid") paid += amount;
    else outstanding += amount;
  });
  bookings.forEach(booking => {
    if (booking.fields.paymentSource === "package") return;
    if (booking.fields.status === "Cancelled") return;
    const amount = Number(booking.fields.rate) || 0;
    if (booking.fields.paymentStatus === "Paid") {
      if (inMonth(booking.fields.date)) paid += amount;
    } else if (pastInMonth(booking.fields.date)) {
      outstanding += amount;
    }
    if (
      booking.fields.paymentStatus !== "Paid" &&
      (booking.fields.date ?? "") >= today
    ) {
      projected += amount;
    }
  });
  students.forEach(student => {
    if (!inMonth(student.fields.ptPaymentDate)) return;
    const amount = Number(student.fields.ptPaymentAmount) || 0;
    if (student.fields.ptPaid === "Paid") paid += amount;
    else outstanding += amount;
  });
  return { paid, outstanding, projected };
}

export function studentRevenue(
  purchases: Row[],
  bookings: Row[],
  students: Row[]
) {
  return students.map(student => {
    const refs = { id: student.id, name: student.fields.name };
    const packageRevenue = purchases
      .filter(purchase =>
        purchase.fields.studentId === student.id ||
        purchase.fields.student?.trim().toLowerCase() === student.fields.name?.trim().toLowerCase()
      )
      .filter(purchase => purchase.fields.paid === "Paid")
      .reduce((sum, purchase) => sum + (Number(purchase.fields.amount) || 0), 0);
    const sessionRevenue = bookingsFor(bookings, refs)
      .filter(booking =>
        booking.fields.paymentStatus === "Paid" &&
        booking.fields.paymentSource !== "package"
      )
      .reduce((sum, booking) => sum + (Number(booking.fields.rate) || 0), 0);
    const legacy = student.fields.ptPaid === "Paid"
      ? Number(student.fields.ptPaymentAmount) || 0
      : 0;
    return {
      id: student.id,
      name: student.fields.name || "Unnamed student",
      total: packageRevenue + sessionRevenue + legacy,
    };
  }).filter(item => item.total > 0).sort((a, b) => b.total - a.total);
}

// Latest grading per student whose next grading date has arrived.
export function gradingsDue(gradings: Row[], students: StudentRef[], today: string) {
  return students.flatMap((student) => {
    const mine = gradings
      .filter((row) => sameStudent(row, student))
      .sort((a, b) => (b.fields.date ?? "").localeCompare(a.fields.date ?? ""));
    const latest = mine[0];
    const due = latest?.fields.nextDue;
    return due && due <= today
      ? [{ id: student.id, name: student.name ?? "Unknown student", grade: latest.fields.grade ?? "", due }]
      : [];
  });
}

// Attended and no-show sessions both use a credit; bookings before the package start do not.
export function ptPackageStatus(bookings: Row[], student: PackageStudent) {
  if (!student.credits) return undefined;
  const used = bookingsFor(bookings, student).filter(
    (row) =>
      (row.fields.paymentSource === "package" || ptOutcome(row) !== undefined) &&
        row.fields.packageCreditRestored !== "true" &&
      (!student.packageStart || (row.fields.date ?? "") >= student.packageStart)
  ).length;
  return { credits: student.credits, used, remaining: student.credits - used };
}

export function lowCreditStudents(bookings: Row[], students: PackageStudent[], threshold = 2) {
  return students
    .filter((student) => !student.inactive)
    .flatMap((student) => {
      const status = ptPackageStatus(bookings, student);
      return status && status.remaining <= threshold
        ? [{ id: student.id, name: student.name ?? "Unknown student", remaining: status.remaining }]
        : [];
    })
    .sort((left, right) => left.remaining - right.remaining);
}

export function unpaidPackages(students: PackageStudent[]) {
  return students
    .filter((student) => !student.inactive && student.credits && student.unpaid)
    .map((student) => ({ id: student.id, name: student.name ?? "Unknown student" }));
}

function daysBetween(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  return Math.round(
    (Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)) / 86400000
  );
}

// Active students who have attended before but not within the last `days` days.
export function lapsedStudents(
  classes: Row[],
  bookings: Row[],
  students: (StudentRef & { inactive?: boolean })[],
  today: string,
  days = 21
) {
  return students
    .filter((student) => !student.inactive)
    .flatMap((student) => {
      const dates = [
        ...classes
          .filter((row) => isCompleted(row) && parseIds(row.fields.attendedStudentIds).includes(student.id))
          .map((row) => row.fields.date ?? ""),
        ...bookingsFor(bookings, student)
          .filter((row) => ptOutcome(row) === "Attended")
          .map((row) => row.fields.date ?? ""),
      ].filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
      if (dates.length === 0) return [];
      const last = dates.reduce((latest, date) => (date > latest ? date : latest));
      const daysSince = daysBetween(last, today);
      return daysSince >= days
        ? [{ id: student.id, name: student.name ?? "Unknown student", daysSince }]
        : [];
    })
    .sort((left, right) => right.daysSince - left.daysSince);
}

function classRate(classes: Row[], studentId: string | undefined, start: string, end: string) {
  const inRange = classes.filter((row) => {
    const date = row.fields.date ?? "";
    return isCompleted(row) && date >= start && date <= end;
  });
  if (studentId === undefined) return classAttendanceTotals(inRange).rate;
  const { attended, completed } = studentClassAttendance(inRange, studentId);
  return completed ? Math.round((attended / completed) * 100) : undefined;
}

// Class attendance rate (%) per 7-day window ending today, oldest first; undefined when no data.
export function attendanceRatePerWeek(classes: Row[], today: string, weeks: number) {
  return Array.from({ length: weeks }, (_, index) => {
    const weeksBack = weeks - 1 - index;
    return classRate(classes, undefined, addDays(today, -(weeksBack * 7 + 6)), addDays(today, -weeksBack * 7));
  });
}

// Compares a student's class attendance over the last 28 days with the 28 days before.
export function studentAttendanceTrend(classes: Row[], studentId: string, today: string) {
  const recent = classRate(classes, studentId, addDays(today, -27), today);
  const previous = classRate(classes, studentId, addDays(today, -55), addDays(today, -28));
  if (recent === undefined || previous === undefined) return { recent, previous, direction: undefined };
  const change = recent - previous;
  return { recent, previous, direction: change >= 10 ? "up" : change <= -10 ? "down" : "steady" } as const;
}

export type AttentionItem = { key: string; studentId: string; name: string; text: string };

// Everything a coach should chase up: no-show runs, low or unpaid PT packages, and lapsed students.
export function coachAttention(
  classes: Row[],
  bookings: Row[],
  studentRows: Row[],
  today: string,
  extras: { purchases?: Row[]; gradings?: Row[] } = {}
) {
  const students = studentRows.map((row) => packageStudent(row, extras.purchases));
  const items: AttentionItem[] = [
    ...gradingsDue(extras.gradings ?? [], students.filter((s) => !s.inactive), today).map((item) => ({
      key: `grading-${item.id}`,
      studentId: item.id,
      name: item.name,
      text: `grading due${item.grade ? ` (current: ${item.grade})` : ""}`,
    })),
    ...noShowStreaks(bookings, students).map((item) => ({
      key: `noshow-${item.id}`,
      studentId: item.id,
      name: item.name,
      text: `${item.streak} PT no-shows in a row`,
    })),
    ...lowCreditStudents(bookings, students).map((item) => ({
      key: `credits-${item.id}`,
      studentId: item.id,
      name: item.name,
      text:
        item.remaining <= 0
          ? "PT package used up"
          : `${item.remaining} PT ${item.remaining === 1 ? "session" : "sessions"} left`,
    })),
    ...unpaidPackages(students).map((item) => ({
      key: `unpaid-${item.id}`,
      studentId: item.id,
      name: item.name,
      text: "PT package unpaid",
    })),
    ...lapsedStudents(classes, bookings, students, today).map((item) => ({
      key: `lapsed-${item.id}`,
      studentId: item.id,
      name: item.name,
      text: `no attendance for ${item.daysSince} days`,
    })),
  ];
  return items;
}

// Splits free text into the web links it contains, one per line.
export function parseLinks(value: string | undefined) {
  return (value ?? "")
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => /^https?:\/\/\S+$/i.test(part));
}

