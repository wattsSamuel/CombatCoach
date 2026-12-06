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

console.log('Backup tests passed');
