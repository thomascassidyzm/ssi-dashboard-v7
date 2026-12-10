const { test } = require('node:test')
const assert = require('node:assert/strict')
const { batch } = require('./welsh-woven-stitch.cjs')
test('bounded pass skips filled slots, uses own English and stops on runtime refusal', async () => {
  const requests = [], ledger = []
  const totals = await batch({ course: 'cym_sv2_for_eng', limit: 2, record: x => ledger.push(x),
    api: async (path, body) => {
      if (!body) return { slots: [
        { lego_id: 'S1003L01', presentation_audio_id: 'HUMAN' },
        { lego_id: 'S1003L02', known_text: 'South words', target_text: 'Cymraeg' },
        { lego_id: 'S1003L03', known_text: 'next', target_text: 'nesaf' },
      ] }
      requests.push(body)
      return { ok: false, code: 'INTRO_TEXT_MISMATCH' }
    } })
  assert.equal(requests.length, 1)
  assert.equal(requests[0].text, 'The Cymraeg for <src>South words</src> is <tgt>Cymraeg</tgt>.')
  assert.equal(requests[0].dryRun, true)
  assert.equal(requests[0].wovenIntro, true)
  assert.equal(totals.refused, 1)
  assert.equal(ledger.length, 1)
})
