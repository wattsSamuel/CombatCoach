const assert = require('node:assert/strict');

const { generateCombo } = require('../.test-build/utils/comboGenerator.js');

const techniques = [
  { name: 'Jab', category: 'Punches' },
  { name: 'Cross', category: 'Punches' },
  { name: 'Lead Hook', category: 'Punches' },
  { name: 'Slip', category: 'Defence' },
  { name: 'Lead Body Kick', category: 'Kicks' },
];

const savedCombos = [{
  techniques: ['Jab', 'Cross', 'Lead Hook', 'Lead Body Kick'],
  style: 'Kickboxing',
  difficulty: 'Intermediate',
  favourite: 1,
}];

const learned = generateCombo({
  techniques,
  savedCombos,
  style: 'Kickboxing',
  difficulty: 'Intermediate',
  random: () => 0.01,
});
assert.equal(learned.length, 5);
assert.equal(learned[0], 'Jab');
assert.equal(learned[1], 'Cross');
assert.ok(learned.every((technique, index) => index === 0 || technique !== learned[index - 1]));

assert.equal(
  generateCombo({
    techniques,
    savedCombos,
    style: 'Kickboxing',
    difficulty: 'Beginner',
    random: () => 0.999,
  }).length,
  4
);

assert.deepEqual(generateCombo({ techniques: [], savedCombos, style: 'Boxing', difficulty: '' }), []);

console.log('Combo generator tests passed');
