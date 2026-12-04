const { test } = require('node:test');
const assert = require('node:assert/strict');
const { leadInPeakDb, chain, commonTarget, frameMetrics } = require('./audition.cjs');
test('speech or insufficient lead-in never trains the noise profile', () => {
  assert.ok(!chain(leadInPeakDb(new Float32Array(48000).fill(.1))).includes('sn start'));
  assert.ok(!chain(leadInPeakDb(new Float32Array(100))).includes('sn start'));
  assert.ok(chain(leadInPeakDb(new Float32Array(48000).fill(.001))).includes('sn start'));
});
test('one common listening level protects the most transient raw', () => {
  const rows = [{ lufs: -30, truePeakDb: -4 }, { lufs: -16, truePeakDb: -2 }];
  const t = commonTarget(rows);
  assert.equal(t, -28);
  for (const m of rows) assert.ok(m.truePeakDb + t - m.lufs <= -2);
});
test('frame statistic measures known 20 dB contrast, not an asserted SNR', () => {
  const a = new Float32Array(48000).fill(.1); a.fill(.01, 0, 4800);
  assert.ok(Math.abs(frameMetrics(a).contrastDb - 20) < .001);
});
