const assert = require("node:assert/strict");
const {
  addDays,
  classAttendanceTotals,
  parseIds,
  ptAttendanceCounts,
  sessionsPerWeek,
  studentClassAttendance,
  summariseDay,
  topAttendees,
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
assert.equal(summariseDay("2025-01-11", classes, bookings), "1 class · 1 PT. First up: 07:30 Kim.");
assert.equal(summariseDay("2025-01-12", classes, bookings), undefined);

console.log("coaching tests passed");
