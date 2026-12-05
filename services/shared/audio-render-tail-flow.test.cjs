const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderClip } = require('./audio-render-entry.cjs');
const { TailEnergyError } = require('./audio-tail-energy.cjs');
const request = { courseCode: 'por_for_eng', role: 'known', text: 'café', replaceAudioId: 'clip', purpose: 'repair', requestedBy: 'test' };
const voice = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9';
function harness({ secondFails = false, refusal = null } = {}) {
  let paid = 0, writes = 0, masters = 0;
  const deps = {
    loadClip: async () => ({ id: 'clip', course_code: request.courseCode, role: 'known', language: 'eng', voice_id: voice, origin: 'tts', s3_key: 'old' }),
    resolve: async () => ({ language: 'eng', voiceId: voice, provider: 'cartesia', providerConfig: {} }),
    speak: async () => {
      if (refusal) throw refusal;
      paid++; return { audioBuffer: Buffer.from('provider take ' + paid), charsSpent: 4 };
    },
    replace: async () => {
      if (++masters === 1 || secondFails) throw new TailEnergyError('TAIL_ENERGY_TRUNCATED', 'cut', '/failed-' + masters);
      writes++; return { audioId: 'clip', revision: 2 };
    },
  };
  return { deps, counts: () => ({ paid, writes, masters }) };
}
test('route retries a failed master once, charges both attempts, and swaps only the clean take', async () => {
  const h = harness(); const out = await renderClip(request, h.deps);
  assert.deepEqual(h.counts(), { paid: 2, writes: 1, masters: 2 });
  assert.equal(out.charsSpent, 8); assert.equal(out.tailEnergyRetried, true); assert.equal(out.revision, 2);
});
test('two failed masters leave the original pointer alone', async () => {
  const h = harness({ secondFails: true });
  await assert.rejects(renderClip(request, h.deps), e => e.code === 'TAIL_ENERGY_TRUNCATED');
  assert.deepEqual(h.counts(), { paid: 2, writes: 0, masters: 2 });
});
test('a spend refusal is returned unchanged without mastering or replacement', async () => {
  const refusal = Object.assign(new Error('DAILY_TOTAL_CAP'), { code: 'DAILY_TOTAL_CAP', status: 402 });
  const h = harness({ refusal }); await assert.rejects(renderClip(request, h.deps), e => e === refusal);
  assert.deepEqual(h.counts(), { paid: 0, writes: 0, masters: 0 });
});
test('preparing the same repair after acceptance returns the live revision without paying again', async () => {
  const h = harness();
  h.deps.preparedReplacement = async () => null;
  h.deps.lastRerecord = async () => ({ source: 'audio-render-rerecord', new_s3_key: 'old', revision: 2,
    accepted_by: 'test via /api/audio/render', reason: 'repair', created_at: new Date().toISOString() });
  const out = await renderClip({ ...request, prepareReplacement: true }, h.deps);
  assert.equal(out.source, 'already-rerecorded'); assert.equal(out.revision, 2);
  assert.deepEqual(h.counts(), { paid: 0, writes: 0, masters: 0 });
});
