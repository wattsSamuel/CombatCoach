const assert = require("node:assert/strict");
const {
  backupIsDue,
  compareUpcomingDate,
  isValidDateKey,
  isValidTime,
  normaliseDateKey,
  parseDateKey,
  startTimestamp,
  toDateKey,
} = require("../.test-build/dates.js");

assert.equal(toDateKey(new Date(2025, 0, 5)), "2025-01-05");
assert.equal(isValidDateKey("2025-02-28"), true);
assert.equal(isValidDateKey("2025-02-30"), false);
assert.equal(isValidDateKey("2025-2-3"), false);
assert.equal(isValidDateKey("0010-01-01"), false);
assert.equal(parseDateKey("nope"), undefined);
assert.equal(parseDateKey("2024-02-29").getDate(), 29);

assert.equal(isValidTime("09:30"), true);
assert.equal(isValidTime("24:00"), false);
assert.equal(isValidTime("9:30"), false);

assert.equal(startTimestamp("2025-01-05", "09:30"), new Date(2025, 0, 5, 9, 30).getTime());
assert.equal(startTimestamp("2025-01-05", "bad"), undefined);
assert.equal(startTimestamp("bad", "09:30"), undefined);

assert.equal(normaliseDateKey("2025-01-05"), "2025-01-05");
assert.equal(normaliseDateKey(new Date(2025, 0, 5, 23, 30).toISOString()), "2025-01-05");
assert.equal(normaliseDateKey("garbage"), undefined);
assert.equal(normaliseDateKey(undefined), undefined);

const now = new Date(2025, 0, 20).getTime();
assert.equal(backupIsDue(undefined, now), true);
assert.equal(backupIsDue("garbage", now), true);
assert.equal(backupIsDue(new Date(2025, 0, 15).toISOString(), now), false);
assert.equal(backupIsDue(new Date(2025, 0, 13).toISOString(), now), true);

const dated = [
  ["2025-01-28", "18:00"],
  ["2025-01-19", "18:00"],
  ["2025-01-21", "10:00"],
  ["2025-01-20", "08:00"],
  ["2025-01-20", "14:00"],
];
dated.sort((left, right) => compareUpcomingDate(...left, ...right, "2025-01-20", "10:00"));
assert.deepEqual(dated, [
  ["2025-01-20", "14:00"],
  ["2025-01-21", "10:00"],
  ["2025-01-28", "18:00"],
  ["2025-01-20", "08:00"],
  ["2025-01-19", "18:00"],
]);

{
  const { formatDate } = require("../.test-build/dates.js");
  assert.equal(formatDate("2025-03-03"), "Mon 3 Mar");
  assert.equal(formatDate("2025-03-03", "2025-03-03"), "Today");
  assert.equal(formatDate("2025-03-04", "2025-03-03"), "Tomorrow");
  assert.equal(formatDate("garbage"), "garbage");
}

console.log("date tests passed");
