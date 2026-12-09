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
test('ghost tile fwyty is rewritten, LEGO tiles left alone', () => {
  const { ghostTileOps } = require('./north-ty-bwyta-apply-490.cjs');
  const d = [{ known: 'so', legoId: 'S0160L01', target: 'felly', isGhost: false }, { known: '', legoId: null, target: ' fwyty', isGhost: true }];
  const [op] = ghostTileOps(d);
  assert.strictEqual(op.set.decomposition[1].target, ' dŷ bwyta');
  assert.deepStrictEqual(op.expect.decomposition, d);
  assert.deepStrictEqual(ghostTileOps(op.set.decomposition), []);
});
test('round 2: seed mutated in context, standalone component radical', () => {
  const { round2Ops } = require('./north-ty-bwyta-apply-490.cjs');
  const [seed, lego, c02] = round2Ops([{ known: '', legoId: null, target: 'fwyty', isGhost: true }]);
  assert.strictEqual(seed.set.target_text, 'wyt ti isio mynd i dŷ bwyta heno?');
  assert.strictEqual(lego.set.components[1].target, 'tŷ bwyta');
  assert.strictEqual(c02.set.target_text, 'tŷ bwyta');
  assert.strictEqual(c02.set.decomposition[0].target, 'tŷ bwyta');
});
