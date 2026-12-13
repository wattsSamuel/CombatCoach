const assert = require('node:assert/strict');

const { paymentMessage } = require('../.test-build/paymentTemplate.js');

const message = paymentMessage(
  'Hi {{client}}, {{amount}} is due on {{date}} at {{time}}. {{coach}}',
  { client: 'Alex', amount: '£45.00', date: '2026-12-13', time: '09:00', coach: 'Taylor' }
);

assert.equal(message, 'Hi Alex, £45.00 is due on 2026-12-13 at 09:00. Taylor');
console.log('Payment messaging tests passed');
