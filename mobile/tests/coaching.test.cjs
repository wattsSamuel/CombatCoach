const assert = require("node:assert/strict");
const {
  addDays,
  attendanceTotals,
  attendanceRatePerWeek,
  classAttendanceTotals,
  coachAttention,
  lapsedStudents,
  lowCreditStudents,
  noShowStreaks,
  packageStudent,
  parseIds,
  parseLinks,
  ptAttendanceCounts,
  ptPackageStatus,
  sessionsPerWeek,
  studentAttendanceTrend,
  studentClassAttendance,
  studentPtAttendance,
  summariseDay,
  topAttendees,
  unpaidPackages,
  weeklySummaryText,
} = require("../.test-build/coaching.js");

const row = (id, fields) => ({ id, fields });
const classes = [
  row("c1", { status: "Completed", date: "2025-01-10", rosterStudentIds: '["a","b"]', attendedStudentIds: '["a"]' }),
  row("c2", { status: "Completed", date: "2025-01-09", rosterStudentIds: '["a"]', attendedStudentIds: '["a"]' }),
  row("c3", { date: "2025-01-11", name: "Pads", startTime: "18:00", rosterStudentIds: '["a"]' }),
];

assert.deepEqual(parseIds('["x"]'), ["x"]);
assert.deepEqual(parseIds("nope"), []);
assert.deepEqual(parseIds(undefined), []);
assert.equal(addDays("2025-01-31", 1), "2025-02-01");
assert.equal(addDays("2025-01-01", -1), "2024-12-31");

assert.deepEqual(studentClassAttendance(classes, "a"), { attended: 2, completed: 2 });
assert.deepEqual(studentClassAttendance(classes, "b"), { attended: 0, completed: 1 });
assert.deepEqual(classAttendanceTotals(classes), { rostered: 3, attended: 2, rate: 67 });
assert.equal(classAttendanceTotals([]).rate, undefined);
assert.deepEqual(topAttendees(classes, 1), [{ id: "a", count: 2 }]);
assert.deepEqual(sessionsPerWeek(classes, "2025-01-12", 2), [0, 2]);

const bookings = [
  row("b1", { date: "2025-01-11", time: "09:00", client: "Sam", status: "Completed", attendance: "Attended" }),
  row("b2", { date: "2025-01-11", time: "07:00", client: "Lee", attendance: "No-show", status: "Completed" }),
  row("b3", { date: "2025-01-11", time: "07:30", client: "Kim" }),
];
assert.deepEqual(ptAttendanceCounts(bookings), { attended: 1, noShow: 1 });
assert.deepEqual(
  attendanceTotals(bookings, classes, "2025-01-01", "2025-01-31"),
  { attended: 3, completed: 5, rate: 60 }
);
assert.equal(attendanceTotals([], [], "2025-01-01", "2025-01-31").rate, undefined);
assert.equal(summariseDay("2025-01-11", classes, bookings), "1 class · 1 PT. First up: 07:30 Kim.");
assert.equal(summariseDay("2025-01-12", classes, bookings), undefined);

const history = [
  row("p1", { clientId: "a", date: "2025-01-01", time: "09:00", status: "Completed", attendance: "Attended" }),
  row("p2", { clientId: "a", date: "2025-01-03", time: "09:00", status: "Completed", attendance: "No-show" }),
  row("p3", { client: "Alex", date: "2025-01-05", time: "09:00", status: "Completed", attendance: "No-show" }),
  row("p4", { clientId: "a", date: "2025-01-06", time: "09:00" }),
  row("p5", { clientId: "b", date: "2025-01-02", time: "09:00", status: "Completed" }),
];
assert.deepEqual(studentPtAttendance(history, { id: "a", name: "Alex" }), { attended: 1, noShow: 2, noShowStreak: 2 });
assert.deepEqual(studentPtAttendance(history, { id: "b", name: "Bo" }), { attended: 1, noShow: 0, noShowStreak: 0 });
const streaky = [
  ...history,
  row("p6", { clientId: "a", date: "2025-01-07", time: "09:00", status: "Completed", attendance: "No-show" }),
];
assert.deepEqual(noShowStreaks(streaky, [{ id: "a", name: "Alex" }, { id: "b", name: "Bo" }]), [{ id: "a", name: "Alex", streak: 3 }]);
assert.deepEqual(noShowStreaks(streaky, [{ id: "a", name: "Alex", inactive: true }]), []);

assert.equal(
  weeklySummaryText(classes, bookings, [{ id: "a", name: "Alex" }], "2025-01-12"),
  [
    "Weekly coaching summary (2025-01-06 to 2025-01-12)",
    "Group classes completed: 2",
    "PT sessions completed: 2 (1 attended, 1 no-show)",
    "Class attendance: 67%",
    "Most present: Alex (2)",
  ].join("\n")
);
assert.equal(
  weeklySummaryText(classes, bookings, [{ id: "a", name: "Alex" }], "2025-01-12", false),
  [
    "Weekly coaching summary (2025-01-06 to 2025-01-12)",
    "PT sessions completed: 2 (1 attended, 1 no-show)",
  ].join("\n")
);

const pkg = { id: "a", name: "Alex", credits: 3, packageStart: "2025-01-02" };
assert.deepEqual(ptPackageStatus(history, pkg), { credits: 3, used: 2, remaining: 1 });
assert.deepEqual(ptPackageStatus(history, { ...pkg, packageStart: undefined }), { credits: 3, used: 3, remaining: 0 });
assert.equal(ptPackageStatus(history, { id: "a" }), undefined);
assert.deepEqual(lowCreditStudents(history, [pkg, { id: "b", name: "Bo", credits: 10 }]), [{ id: "a", name: "Alex", remaining: 1 }]);
assert.deepEqual(lowCreditStudents(history, [{ ...pkg, inactive: true }]), []);
assert.deepEqual(unpaidPackages([{ ...pkg, unpaid: true }, { id: "b", name: "Bo", unpaid: true }]), [{ id: "a", name: "Alex" }]);
assert.deepEqual(
  packageStudent(row("a", { name: "Alex", ptCredits: "5", ptPackageStart: "2025-01-01", ptPaid: "Unpaid" })),
  { id: "a", name: "Alex", inactive: false, credits: 5, packageStart: "2025-01-01", unpaid: true }
);
assert.equal(packageStudent(row("a", { ptCredits: "abc" })).credits, undefined);

const roster = [{ id: "a", name: "Alex" }, { id: "b", name: "Bo" }];
assert.deepEqual(lapsedStudents(classes, history, roster, "2025-02-10"), [
  { id: "b", name: "Bo", daysSince: 39 },
  { id: "a", name: "Alex", daysSince: 31 },
]);
assert.deepEqual(lapsedStudents(classes, history, roster, "2025-01-12"), []);
assert.deepEqual(lapsedStudents(classes, history, [{ id: "z", name: "New" }], "2025-02-10"), []);
assert.deepEqual(attendanceRatePerWeek(classes, "2025-01-12", 2), [undefined, 67]);

const trending = [...classes, row("c4", { status: "Completed", date: "2025-02-20", rosterStudentIds: '["a"]', attendedStudentIds: "[]" })];
assert.deepEqual(studentAttendanceTrend(trending, "a", "2025-03-01"), { recent: 0, previous: 100, direction: "down" });
assert.equal(studentAttendanceTrend(classes, "a", "2025-03-01").direction, undefined);

assert.deepEqual(parseLinks("see https://a.com/x\nand http://b.org nope ftp://c"), ["https://a.com/x", "http://b.org"]);

const attention = coachAttention(
  classes,
  history,
  [
    row("a", { name: "Alex", ptCredits: "3", ptPaid: "Unpaid" }),
    row("b", { name: "Bo", status: "Inactive", ptCredits: "1" }),
  ],
  "2025-02-10"
);
assert.deepEqual(
  attention.map((item) => item.key),
  ["noshow-a", "credits-a", "unpaid-a", "lapsed-a"]
);
assert.equal(attention[1].text, "PT package used up");

const { buildIcs } = require("../.test-build/ics.js");
const {
  monthlyIncome,
  monthlyPtIncome,
  ptFinancialSummary,
  studentRevenue,
  gradingsDue,
} = require("../.test-build/coaching.js");

{
  const s = row("s1", { name: "Sam", ptCredits: "2", ptPackageStart: "2025-02-01" });
  const buys = [
    row("p1", { student: "sam", date: "2025-01-15", sessions: "10", amount: "300", paid: "Paid" }),
    row("p2", { student: "Other", date: "2025-01-16", sessions: "5", amount: "99", paid: "Unpaid" }),
  ];
  const pkg = packageStudent(s, buys);
  assert.equal(pkg.credits, 12);
  assert.equal(pkg.packageStart, "2025-01-15");
  assert.equal(pkg.unpaid, false);
  assert.equal(packageStudent(s, [row("p3", { student: "Sam", sessions: "1", paid: "Unpaid" })]).unpaid, true);
  assert.equal(packageStudent(row("s2", { name: "Nobody" }), buys).credits, undefined);

  const income = monthlyIncome([...buys, row("p4", { date: "2025-02-03", amount: "50" })], "2025-02-10", 3);
  assert.deepEqual(income.map((m) => m.month), ["2024-12", "2025-01", "2025-02"]);
  assert.deepEqual(income.map((m) => m.total), [0, 300, 50]);
  assert.deepEqual(
    monthlyPtIncome(
      buys,
      [
        row("booking-paid", { date: "2025-02-02", rate: "45", paymentStatus: "Paid" }),
        row("booking-unpaid", { date: "2025-02-03", rate: "60", paymentStatus: "Unpaid" }),
      ],
      [row("legacy", { ptPaymentAmount: "80", ptPaymentDate: "2025-02-04", ptPaid: "Paid" })],
      "2025-02-10",
      3
    ).map((m) => m.total),
    [0, 300, 125]
  );
  const financialBookings = [
    row("covered", {
      client: "Sam",
      date: "2025-02-06",
      rate: "45",
      paymentStatus: "Paid",
      paymentSource: "package",
    }),
    row("paid-individual", {
      client: "Sam",
      date: "2025-02-07",
      rate: "25",
      paymentStatus: "Paid",
    }),
    row("future", {
      client: "Sam",
      date: "2025-02-20",
      rate: "30",
      paymentStatus: "Unpaid",
    }),
    row("cancelled", {
      client: "Sam",
      date: "2025-02-08",
      rate: "40",
      paymentStatus: "Unpaid",
      status: "Cancelled",
    }),
    row("today", {
      client: "Sam",
      date: "2025-02-10",
      rate: "35",
      paymentStatus: "Unpaid",
    }),
  ];
  assert.deepEqual(
    ptFinancialSummary([], financialBookings, [], "2025-02-10"),
    { paid: 25, outstanding: 0, projected: 65 }
  );
  assert.deepEqual(
    studentRevenue([], financialBookings, [row("sam", { name: "Sam" })]),
    [{ id: "sam", name: "Sam", total: 25 }]
  );

  const gradings = [
    row("g1", { student: "Sam", date: "2025-01-01", grade: "Yellow", nextDue: "2025-02-01" }),
    row("g2", { student: "Sam", date: "2025-02-05", grade: "Orange", nextDue: "2025-08-01" }),
  ];
  assert.equal(gradingsDue(gradings, [{ id: "s1", name: "Sam" }], "2025-03-01").length, 0);
  assert.equal(gradingsDue(gradings, [{ id: "s1", name: "Sam" }], "2025-09-01")[0].grade, "Orange");
  const items = coachAttention([], [], [s], "2025-09-01", { gradings });
  assert.ok(items.some((i) => i.key === "grading-s1"));
}

{
  const ics = buildIcs(
    [{ uid: "a", title: "Pads, boxing", date: "2025-03-01", startTime: "23:30", durationMinutes: 60, description: "x;y" }],
    new Date("2025-01-01T00:00:00Z")
  );
  assert.match(ics, /DTSTART:20250301T233000/);
  assert.match(ics, /DTEND:20250302T003000/);
  assert.match(ics, /SUMMARY:Pads\\, boxing/);
  assert.match(ics, /DESCRIPTION:x\\;y/);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR") && ics.trimEnd().endsWith("END:VCALENDAR"));
}

{
  const { scheduleEvents, ptReminderMessage } = require("../.test-build/ics.js");
  const events = scheduleEvents(
    [
      row("b1", { client: "Sam", date: "2025-03-02", time: "10:00", duration: "45" }),
      row("b2", { client: "Old", date: "2025-01-01", time: "10:00" }),
      row("b3", { client: "Done", date: "2025-03-03", time: "10:00", status: "Completed" }),
    ],
    [row("c1", { name: "Pads", date: "2025-03-01", startTime: "18:00", endTime: "19:30" })],
    "2025-03-01"
  );
  assert.deepEqual(events.map((e) => [e.uid, e.durationMinutes]), [["c1", 90], ["b1", 45]]);
  assert.match(ptReminderMessage({ client: "Sam", date: "2025-03-02", time: "10:00" }, "Coach"), /Hi Sam.*2025-03-02 at 10:00.*Coach/);
}

console.log("coaching tests passed");
