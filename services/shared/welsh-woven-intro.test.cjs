const { test } = require('node:test')
const assert = require('node:assert/strict')
const { buildWovenIntro } = require('./welsh-woven-intro.cjs')
const { ARAN_ENGLISH_PRO_CLONE: PRO } = require('./aran-clone-standin.cjs')
const { normalizeForAudio } = require('./text-normalize.cjs')
const req = { courseCode: 'cym_nv2_for_eng', role: 'presentation', legoId: 'S1003L01', wovenIntro: true }
function fixture({ known = 'how', linked = null, carrierOrigin = 'human', missingEnglish = false } = {}) {
  const writes = []
  const clip = (id, text, voice_id, origin = 'human') => ({ id, text, voice_id, origin, s3_key: `mastered/${id}.mp3` })
  const deps = {
    loadLego: async () => ({ lego_id: req.legoId, known_text: known, target_text: 'sut', target1_audio_id: 'T', presentation_audio_id: linked }),
    findIntro: async () => null,
    findTakes: async (voice, texts) => new Map(texts.filter(() => !(missingEnglish && voice === PRO)).map(t => [normalizeForAudio(t),
      clip(voice === PRO ? 'X' : t === 'is' ? 'J' : 'F', t, voice, voice === PRO ? 'tts' : carrierOrigin)])),
    loadClip: async () => clip('T', 'sut', 'human_dan_cym_n'),
    fetchObject: async k => Buffer.from(k), decode: async () => new Float32Array(2),
    join: (pcms, gaps) => { assert.deepEqual(gaps, [190, 230, 320, 0]); return { pcm: new Float32Array(8) } },
    encode: () => Buffer.from('wav'), master: async () => ({ buffer: Buffer.from('mp3'), durationMs: 2000 }),
    store: async x => { writes.push(x); return { audioId: 'NEW' } },
    linkFill: async () => { writes.push('link'); return { linked: true } },
  }
  return { deps, writes }
}
test('Cymraeg carrier, own English PRO words, is, Welsh; provenance marks mixed clip tts', async () => {
  const { deps, writes } = fixture()
  const out = await buildWovenIntro(req, deps)
  assert.equal(out.source, 'woven-spliced')
  assert.equal(out.text, 'The Cymraeg for <src>how</src> is <tgt>sut</tgt>.')
  assert.deepEqual(out.pieces.map(p => p.audioId), ['F', 'X', 'J', 'T'])
  assert.equal(writes[0].origin, 'tts')
  assert.equal(writes[0].splicedFrom.length, 4)
})
test('English is retains PRO voice independently of recorded is joiner', async () => {
  const { deps, writes } = fixture({ known: 'is' })
  const out = await buildWovenIntro({ ...req, dryRun: true }, deps)
  assert.deepEqual(out.pieces.map(p => p.audioId), ['F', 'X', 'J', 'T'])
  assert.deepEqual(writes, [])
})
test('missing English or nonhuman carrier waits without writes', async () => {
  for (const opts of [{ missingEnglish: true }, { carrierOrigin: 'tts' }]) {
    const { deps, writes } = fixture(opts)
    await assert.rejects(buildWovenIntro(req, deps), { code: 'INTRO_WAITING' })
    assert.deepEqual(writes, [])
  }
})
test('existing presentation is preserved and scope is enforced before any lookup', async () => {
  const { deps, writes } = fixture({ linked: 'HUMAN' })
  assert.equal((await buildWovenIntro(req, deps)).audioId, 'HUMAN')
  assert.deepEqual(writes, [])
  for (const patch of [{ legoId: 'S1002L01' }, { legoId: 'S1669L01' }, { courseCode: 'fra_for_eng' }, { role: 'known' }, { legoId: 'bad' }]) {
    await assert.rejects(buildWovenIntro({ ...req, ...patch }, {}), { code: 'WOVEN_SCOPE' })
  }
})
test('stale or opposite-dialect English is refused', async () => {
  const { deps, writes } = fixture({ known: 'South words' })
  await assert.rejects(buildWovenIntro({ ...req, text: 'The Cymraeg for <src>North words</src> is <tgt>sut</tgt>.' }, deps), { code: 'INTRO_TEXT_MISMATCH' })
  assert.deepEqual(writes, [])
})
