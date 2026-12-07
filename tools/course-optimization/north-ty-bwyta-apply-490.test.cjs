'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { PHRASES, LEGO, onlyRestaurantChanged, opsFor } = require('./north-ty-bwyta-apply-490.cjs');
test('only the restaurant word changes; punctuation and the rest are kept', () => {
  assert.strictEqual(PHRASES.length, 13);
  for (const [, b, a] of PHRASES) assert.ok(onlyRestaurantChanged(b, a));
  assert.ok(!onlyRestaurantChanged('i fwyty, heno', 'i dŷ bwyta heno'));
  assert.ok(!onlyRestaurantChanged('i fwyty heno', 'i fwyty heno'));
  assert.strictEqual(LEGO.after.target_text, 'i dŷ bwyta');
});
test('every op carries expect so a drifted row is refused', () => {
  const ops = opsFor();
  assert.strictEqual(ops.length, 14);
  for (const o of ops) assert.ok(o.expect && o.expect.target_text);
});
