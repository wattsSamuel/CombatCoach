const assert = require('node:assert/strict');
const { parseAttachments, serialiseAttachments, attachmentExtension } = require('../.test-build/attachments.js');

const items = [
  { uri: 'file:///a/1.jpg', type: 'image', name: 'Stance' },
  { uri: 'file:///a/2.mp4', type: 'video', name: 'Combo' },
];
assert.deepEqual(parseAttachments(serialiseAttachments(items)), items);
assert.deepEqual(parseAttachments(undefined), []);
assert.deepEqual(parseAttachments('not json'), []);
assert.deepEqual(parseAttachments('{"a":1}'), []);
assert.deepEqual(parseAttachments(JSON.stringify([{ uri: 1, type: 'image', name: 'x' }, { uri: 'u', type: 'gif', name: 'x' }, items[0]])), [items[0]]);

assert.equal(attachmentExtension('file:///x/photo.PNG', 'image'), 'png');
assert.equal(attachmentExtension('content://media/12', 'video'), 'mp4');
assert.equal(attachmentExtension('content://media/12', 'image'), 'jpg');

console.log('attachment tests passed');
