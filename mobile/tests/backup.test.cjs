const assert = require('node:assert/strict');
const { parseBackup } = require('../.test-build/utils/backup.js');

const backup = parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: {
    bookings: [{
      id: 'booking-1',
      createdAt: '2026-12-01T10:00:00.000Z',
      fields: {
        client: 'Client',
        date: '2026-12-07',
        time: '10:00',
        duration: '60',
        notificationId: 'device-specific-id',
      },
    }],
  },
}));

assert.equal(backup.records[0].kind, 'bookings');
assert.equal(backup.records[0].entry.fields.client, 'Client');
assert.equal(backup.records[0].entry.fields.notificationId, undefined);
assert.throws(() => parseBackup('not-json'));
assert.throws(() => parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: { bookings: [{ id: 'bad', createdAt: 'now', fields: { date: '2026-02-30' } }] },
})));

const classBackup = parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: {
    classes: [{
      id: 'class-1',
      createdAt: '2026-12-01T10:00:00.000Z',
      fields: {
        name: 'Boxing fundamentals',
        date: '2026-12-07',
        startTime: '10:00',
        endTime: '11:00',
        capacity: '12',
        rosterStudentIds: '["student-1"]',
        classReminderEnabled: 'true',
        classReminderMinutes: '15',
        classNotificationId: 'device-specific-id',
      },
    }],
    'class-templates': [{
      id: 'template-1',
      createdAt: '2026-12-01T10:00:00.000Z',
      fields: { name: 'Boxing fundamentals', warmup: 'Footwork' },
    }],
  },
}));
assert.equal(classBackup.records.length, 2);
assert.equal(classBackup.records[0].entry.fields.classReminderMinutes, '15');
assert.equal(classBackup.records[0].entry.fields.classNotificationId, undefined);
assert.equal(classBackup.records[1].kind, 'class-templates');
assert.throws(() => parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: {
    classes: [{
      id: 'bad-reminder',
      createdAt: 'now',
      fields: { classReminderEnabled: 'true', classReminderMinutes: '30' },
    }],
  },
})));
assert.throws(() => parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: {
    classes: [{ id: 'duplicate', createdAt: 'now', fields: {} }],
    students: [{ id: 'duplicate', createdAt: 'now', fields: {} }],
  },
})));

const migrated = parseBackup(JSON.stringify({
  version: 1,
  combos: [],
  records: {
    classes: [{ id: 'old', createdAt: 'now', fields: { name: 'Old', time: '09:00' } }],
    journal: [{ id: 'j', createdAt: 'now', fields: { date: '2026-03-05T12:00:00.000Z' } }],
  },
}));
assert.equal(migrated.records[0].entry.fields.startTime, '09:00');
assert.equal(migrated.records[0].entry.fields.time, undefined);
assert.match(migrated.records[1].entry.fields.date, /^2026-03-0[456]$/);
assert.throws(() => parseBackup(JSON.stringify({ version: 99, combos: [], records: {} })), /newer version/);
assert.equal(parseBackup(JSON.stringify({ version: 2, combos: [], records: { packages: [] } })).records.length, 0);

const { backupsToPrune, latestBackupName } = require('../.test-build/utils/backupFiles.js');
const names = ['auto-2026-01-01.json', 'auto-2026-01-02.json', 'auto-2026-01-03.json', 'other.txt'];
assert.deepEqual(backupsToPrune(names, 2), ['auto-2026-01-01.json']);
assert.equal(latestBackupName(names), 'auto-2026-01-03.json');
assert.equal(latestBackupName([]), undefined);

console.log('Backup tests passed');
