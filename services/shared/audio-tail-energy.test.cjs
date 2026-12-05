const { test } = require('node:test');
const assert = require('node:assert/strict');
const { retryTailOnce, TailEnergyError, isTom006 } = require('./audio-tail-energy.cjs');
test('one failed mastered take gets exactly one fresh attempt', async () => {
  let calls = 0;
  const out = await retryTailOnce(async () => { if (++calls === 1) throw new TailEnergyError('TAIL_ENERGY_TRUNCATED', 'cut', '/first'); return 'clean'; });
  assert.equal(out, 'clean'); assert.equal(calls, 2);
});
test('two cut takes refuse; ordinary refusals never retry', async () => {
  let calls = 0;
  await assert.rejects(retryTailOnce(async () => { calls++; throw new TailEnergyError('TAIL_ENERGY_TRUNCATED', 'cut', '/failed'); }), /no further retry/);
  assert.equal(calls, 2);
  for (const code of ['REPEAT', 'DAILY_TOTAL_CAP', 'NOT_IN_CHAIN', 'TAIL_ENERGY_UNMEASURED']) {
    calls = 0; const refusal = Object.assign(new Error(code), { code });
    await assert.rejects(retryTailOnce(async () => { calls++; throw refusal; }), e => e === refusal); assert.equal(calls, 1);
  }
});
test('a refusal on the retry is final and unchanged', async () => {
  let calls = 0; const refusal = Object.assign(new Error('REPEAT'), { code: 'REPEAT' });
  await assert.rejects(retryTailOnce(async () => { if (++calls === 1) throw new TailEnergyError('TAIL_ENERGY_TRUNCATED', 'cut', '/first'); throw refusal; }), e => e === refusal);
  assert.equal(calls, 2);
});
test('gate applies only to calibrated Tom-006', () => {
  assert.equal(isTom006('cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9'), true);
  assert.equal(isTom006('other'), false);
});
