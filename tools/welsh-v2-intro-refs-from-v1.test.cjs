'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { plan } = require('./welsh-v2-intro-refs-from-v1.cjs')

const L = (id, k, t, p = null, kn = null) => ({ id: `u-${id}`, lego_id: id, known_text: k, target_text: t, presentation_audio_id: p, known_audio_id: kn })

test('fills only NULL columns from the identical-text v1 LEGO, expect null', () => {
  const r = plan({
    v2Legos: [L('S0001L01', 'I want', 'dw i isio'), L('S0002L01', 'to speak', 'siarad', 'keep', null), L('S0003L01', 'new', 'newydd')],
    v1Legos: [L('S0001L01', 'I want', 'dw i isio', 'p1', 'k1'), L('S0005L01', 'to speak', 'siarad', 'p2', 'k2')],
    liveClip: () => true,
  })
  assert.deepStrictEqual(r.ops, [
    { op: 'lego.update', id: 'u-S0001L01', lego_id: 'S0001L01', set: { presentation_audio_id: 'p1', known_audio_id: 'k1' }, expect: { presentation_audio_id: null, known_audio_id: null } },
    { op: 'lego.update', id: 'u-S0002L01', lego_id: 'S0002L01', set: { known_audio_id: 'k2' }, expect: { known_audio_id: null } },
  ])
  assert.deepStrictEqual(r.noMatch.map((x) => x.lego_id), ['S0003L01'])
})

test('a v1 clip without bytes is never pointed at', () => {
  const r = plan({ v2Legos: [L('S0001L01', 'a', 'b')], v1Legos: [L('S0001L01', 'a', 'b', 'gone', 'k1')], liveClip: (id) => id !== 'gone' })
  assert.deepStrictEqual(r.ops[0].set, { known_audio_id: 'k1' })
  assert.deepStrictEqual(r.unfixed, [{ lego_id: 'S0001L01', columns: ['presentation_audio_id'] }])
})
