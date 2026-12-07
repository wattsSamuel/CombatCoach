const assert = require('node:assert/strict');
const { addId, removeId, promoteFromWaitlist, parseCapacity, isRosterFull } = require('../.test-build/roster.js');

assert.deepEqual(addId(['a', 'b'], 'c'), ['a', 'b', 'c']);
assert.deepEqual(addId(['a', 'b'], 'a'), ['b', 'a']);
assert.deepEqual(removeId(['a', 'b'], 'a'), ['b']);
assert.deepEqual(removeId(['a'], 'z'), ['a']);

assert.deepEqual(promoteFromWaitlist(['a'], ['b', 'c'], 'b'), { roster: ['a', 'b'], waitlist: ['c'] });
assert.deepEqual(promoteFromWaitlist(['a', 'b'], ['b'], 'b'), { roster: ['a', 'b'], waitlist: [] });

assert.equal(parseCapacity(''), undefined);
assert.equal(parseCapacity(undefined), undefined);
assert.equal(parseCapacity('abc'), undefined);
assert.equal(parseCapacity('0'), undefined);
assert.equal(parseCapacity('2.5'), undefined);
assert.equal(parseCapacity('12'), 12);

assert.equal(isRosterFull(2, '2'), true);
assert.equal(isRosterFull(1, '2'), false);
assert.equal(isRosterFull(50, ''), false);

console.log('roster tests passed');
