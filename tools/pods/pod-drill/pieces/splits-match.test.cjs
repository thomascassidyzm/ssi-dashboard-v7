// node --test tools/pods/pod-drill/pieces/splits-match.test.cjs
const test = require('node:test'), assert = require('node:assert');
const { turnFaults } = require('./splits-match.cjs');
const line = 'Excuse me, is this seat taken?';
test('matched pieces pass, as recorded clips and as spans', () => {
  assert.deepEqual(turnFaults([['Entschuldigung,', 'Excuse me,', 'a', 'x'], ['ist dieser Platz besetzt?', 'is this seat taken?', 'b', 'y']]), []);
  assert.deepEqual(turnFaults([['Bore da.', 'Good morning.', 'a', 'x', [0, 900], null], ['Sut wyt ti?', 'How are you?', 'a', 'y', [900, 2000], null]]), []);
});
test('the whole known line under each piece is refused', () => {
  assert.ok(turnFaults([['Entschuldigung,', line, 'a', 'x', null, null, { lineKnown: true }], ['ist dieser Platz besetzt?', line, 'b', 'x', null, null, { lineKnown: true }]]).length);
  assert.ok(turnFaults([['Entschuldigung,', '', 'a', null], ['ist dieser Platz besetzt?', line, 'b', 'x']]).length);
});
test('different words over the same sound are refused; the same words twice are not', () => {
  assert.ok(turnFaults([['A', 'one', 'a', 'x'], ['B', 'two', 'b', 'x']]).length);
  assert.deepEqual(turnFaults([['Na.', 'No.', 'a', 'x'], ['Na.', 'No.', 'a', 'x']]), []);
});
test('the same known line under two different target pieces is refused', () => {
  assert.ok(turnFaults([['Entschuldigung,', line, 'a', 'x'], ['ist dieser Platz besetzt?', line, 'b', 'x']]).length);
});
test('a turn of one piece is the whole line', () => assert.deepEqual(turnFaults([['A', '', 'a', null]]), []));
