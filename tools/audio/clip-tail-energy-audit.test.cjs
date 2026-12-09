const { test } = require('node:test');
const assert = require('node:assert/strict');
const { measureEndEnergy } = require('../../services/audio-intelligence/tiers/tier2-edge-shape.cjs');
const { dedupe, sampleRows } = require('./clip-tail-energy-audit.cjs');
const tone = (n = 16000) => Int16Array.from({ length: n }, (_, i) => Math.sin(i * .2) * 12000);
test('sustained EOF flags; a natural decay and silence do not', () => {
  const cut = tone(); assert.equal(measureEndEnergy(cut).flagged, true);
  const clean = tone(); for (let i = 12000; i < clean.length; i++) clean[i] *= (16000 - i) / 4000;
  assert.equal(measureEndEnergy(clean).flagged, false);
  clean.fill(0, 15000); assert.equal(measureEndEnergy(clean).flagged, false);
});
test('silent and short inputs are unmeasured, never passed', () => {
  assert.equal(measureEndEnergy(new Int16Array(16000)).flagged, null);
  assert.equal(measureEndEnergy(tone(500)).flagged, null);
});
test('leading silence does not dilute the speech reference', () => {
  const long = new Int16Array(80000); long.set(tone(), 64000);
  assert.ok(Math.abs(measureEndEnergy(long).speechRmsDbfs - measureEndEnergy(tone()).speechRmsDbfs) < .01);
});
test('dedupe keeps aliases and deterministic calibration has no duplicate recordings', () => {
  const voice_id = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9';
  const rows = dedupe([{ id: 'a', s3_key: 'one', voice_id }, { id: 'b', s3_key: 'one', voice_id }, { id: 'c', s3_key: 'two', voice_id }]);
  assert.equal(rows.length, 2); assert.deepEqual(rows[0].ids, ['a', 'b']); assert.equal(sampleRows(rows, 100).length, 2);
});
