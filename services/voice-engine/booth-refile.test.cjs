// Run with: node services/voice-engine/booth-refile.test.cjs
'use strict'
const assert = require('assert')
const { manifestKeyFor, daysSince, refusalFor, provenanceFor, createParkedReader } = require('./booth-refile.cjs')
const { pickTakes } = require('../../tools/audio/refile-set-aside.cjs')

const ID = '2026-12-31T18-44-27-286Z-0645d2e5'
const LATER = '2026-12-31T18-50-00-000Z-0645d2e5'
const manifest = { id: ID, voiceId: 'v1', lineId: 'voiceover:s:row-1', text: 'shirt', parkedAt: '2026-12-31T18:44:27.286Z', reason: 'room_far', audioKey: 'booth-parked/v1/2026-12-31/x.webm' }
const base = { manifest, voiceId: 'v1', resolved: { text: 'shirt' }, okBy: 'A', okBasis: 'chat' }
const reason = (over) => (refusalFor({ ...base, ...over }) || {}).reason

assert.strictEqual(manifestKeyFor('v1', ID), `booth-parked/v1/2026-12-31/${ID}.json`)
assert.strictEqual(manifestKeyFor('v1', `../${ID}`), null)
assert.strictEqual(manifestKeyFor('v1/..', ID), null)
assert.deepStrictEqual(daysSince('2026-12-31T18:44:27Z', new Date('2027-01-01T07:00:00Z')), ['2026-12-31', '2027-01-01'])

assert.strictEqual(refusalFor(base), null)
assert.strictEqual(reason({ okBy: ' ' }), 'ok_required')
assert.strictEqual(reason({ manifest: null }), 'not_parked')
assert.strictEqual(reason({ voiceId: 'v2' }), 'wrong_voice')
assert.strictEqual(reason({ resolved: null }), 'no_line')
assert.strictEqual(reason({ manifest: { ...manifest, text: 'T-shirt' } }), 'words_changed', 'an old T-shirt take never lands on shirt')
assert.strictEqual(reason({ manifest: { ...manifest, text: null } }), 'words_changed')
assert.strictEqual(reason({ existing: { audioId: 'a' } }), 'already_filed')
assert.strictEqual(reason({ newerParked: { id: LATER } }), 'newer_set_aside')
assert.strictEqual(provenanceFor(base).recorded_at, manifest.parkedAt)

const TSV = '# c\negg\tl1\tp1\ntree\tl2\tp2\n'
assert.deepStrictEqual(pickTakes(TSV, { except: 'egg' }).map((t) => t.word), ['tree'])
assert.throws(() => pickTakes(TSV, { except: 'eggs' }), /not on the list/)

;(async () => {
  const docs = { [`booth-parked/v1/2026-12-31/${LATER}.json`]: { ...manifest, id: LATER } }
  const s3 = { getJsonObject: async (k) => docs[k] || null, listObjects: async (p) => Object.keys(docs).filter((k) => k.startsWith(p)).map((key) => ({ key })) }
  assert.strictEqual((await createParkedReader({ s3 }).newerThan(manifest)).id, LATER)
  assert.strictEqual(await createParkedReader({ s3 }).newerThan({ ...manifest, lineId: 'other' }), null)
  assert.strictEqual(await createParkedReader({ s3 }).newerThan({ ...manifest, id: LATER }), null)
  console.log('booth-refile: all assertions passed')
})()
