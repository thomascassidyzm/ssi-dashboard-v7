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
test('a failed post-master verdict preserves unchanged provider bytes and the trim decision', async () => {
  const fs = require('fs/promises'), path = require('path'), os = require('os');
  const { checkMaster } = require('./audio-tail-energy.cjs');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tail-retention-test-'));
  try {
    const rawPath = path.join(dir, 'raw'), masteredPath = path.join(dir, 'mastered');
    const raw = Buffer.from([0, 255, 1, 128]);
    await fs.writeFile(rawPath, raw); await fs.writeFile(masteredPath, Buffer.from('mastered'));
    let failure;
    try { await checkMaster({ rawPath, masteredPath, text: 'café', voiceId: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9',
      eosTail: { trimmed: false, removedMs: 0, refused: 'kept original' }, evidenceRoot: path.join(dir, 'evidence'), measure: async () => ({ flagged: true, deltaDb: 0 }) }); }
    catch (e) { failure = e; }
    assert.equal(failure.code, 'TAIL_ENERGY_TRUNCATED');
    assert.deepEqual(await fs.readFile(path.join(failure.evidence, 'provider.bin')), raw);
    assert.equal(JSON.parse(await fs.readFile(path.join(failure.evidence, 'decision.json'))).eosTail.refused, 'kept original');
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
