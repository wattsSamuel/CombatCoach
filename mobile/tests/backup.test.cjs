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

console.log('Backup tests passed');
