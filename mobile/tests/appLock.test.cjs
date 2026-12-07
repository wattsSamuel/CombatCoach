const assert = require('node:assert/strict');
const { shouldRelock, LOCK_GRACE_MS } = require('../.test-build/appLock.js');

assert.equal(shouldRelock(undefined, 1_000_000), false);
assert.equal(shouldRelock(1_000, 1_000 + LOCK_GRACE_MS - 1), false);
assert.equal(shouldRelock(1_000, 1_000 + LOCK_GRACE_MS), true);

console.log('app lock tests passed');
