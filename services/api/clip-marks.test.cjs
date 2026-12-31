'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { handler, clipMarks, parseIds, MAX_IDS } = require('./clip-marks.cjs')

// Mock only: no database connection is ever opened here. The mock has no write method, so a write would throw.
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const clip = (id, extra = {}) => ({ id, text: 'Hello.', role: 'known', course_code: 'tur_for_eng', language: 'eng', voice_id: 'v', s3_key: 'k', audio_revision: 1, rerecord_wanted: null, ...extra })
function mockDb (tables, fail = {}) {
  return { from (table) {
    let rows = tables[table] || []
    const q = {
      select () { return q },
      in (k, vs) { rows = rows.filter((r) => vs.includes(r[k])); return q },
      is (k, v) { rows = rows.filter((r) => (r[k] ?? null) === v); return q },
      then (ok, no) { return Promise.resolve(fail[table] ? { data: null, error: { message: fail[table] } } : { data: rows, error: null }).then(ok, no) },
    }
    return q
  } }
}
const call = async (query, db, gate = async () => ({ id: 'admin' })) => {
  const out = { status: 200, body: null }
  const res = { status (s) { out.status = s; return res }, json (b) { out.body = b; return res } }
  await handler({ gate, getClient: () => db })({ query }, res)
  return out
}

test('ids: each once and lower-cased; none, a bad one and more than the limit are refused', () => {
  assert.deepEqual(parseIds(`${A.toUpperCase()}, ${A}`).ids, [A])
  assert.match(parseIds('').error, /need/)
  assert.match(parseIds(`${A},nonsense`).error, /not a clip id: nonsense/)
  const many = (n) => Array.from({ length: n }, (_, i) => uuid(i)).join(',')
  assert.equal(parseIds(many(MAX_IDS)).ids.length, MAX_IDS)
  assert.match(parseIds(many(MAX_IDS + 1)).error, /at most 200/)
})

test('open flags of any course and either case are shown, all of them; lapsed ones are listed apart with both versions; closed ones are not', async () => {
  const db = mockDb({
    course_audio: [clip(A, { audio_revision: 2 })],
    audio_flags: [
      { audio_uuid: A.toUpperCase(), course_code: 'fra_for_eng', status: 'flagged', reason: 'clipped' },
      { audio_uuid: A, course_code: 'spa_for_eng', status: 'flagged', reason: 'noisy' },
      { audio_uuid: A, course_code: 'deu_for_eng', status: 'resolved', reason: 'old' },
    ],
    audio_clip_flags: [
      { audio_id: A, course_code: 'tur_for_eng', audio_revision: 2, severity: 'bad', reason: 'wrong word', resolution: null },
      { audio_id: A, course_code: 'tur_for_eng', audio_revision: 1, severity: 'bad', reason: 'earlier sound', resolution: null },
      { audio_id: A, course_code: 'tur_for_eng', audio_revision: 2, severity: 'bad', reason: 'cleared', resolution: 'cleared_by_human' },
    ],
  })
  const { clips } = await clipMarks(db, [A])
  assert.deepEqual(clips[0].openFlags.map((f) => f.reason), ['clipped', 'noisy', 'wrong word'])
  assert.deepEqual(clips[0].lapsedFlags.map((f) => [f.reason, f.flagVersion, f.clipVersion]), [['earlier sound', 1, 2]])
})

test('wanted for re-recording and other spoken words are shown; an older revision\'s words are not', async () => {
  const [b, c] = [uuid(2), uuid(3)]
  const db = mockDb({
    course_audio: [clip(A, { rerecord_wanted: { reason: 'clipped' } }), clip(b), clip(c, { audio_revision: 2 })],
    clip_spoken_text: [
      { audio_id: A, spoken_text: 'hello', audio_revision: 1 },
      { audio_id: b, spoken_text: 'Goodbye.', audio_revision: 1 },
      { audio_id: c, spoken_text: 'Goodbye.', audio_revision: 1 },
    ],
  })
  const { clips } = await clipMarks(db, [A, b, c])
  assert.deepEqual(clips.map((x) => x.recordedAsSaying), [null, 'Goodbye.', null])
  assert.deepEqual(clips.map((x) => x.rerecordWanted), [{ reason: 'clipped' }, null, null])
})

test('a question mark in only one of recorded and filed words is shown, either way round; other end punctuation is not', async () => {
  const cases = [
    ['You are ready.', 'You are ready?', true], ['You are ready?', 'you are ready', true],
    ['You are ready?', 'you are ready?', false], ['You are ready.', 'You are ready!', false],
    ['你好。', '你好？', true], ['Είσαι έτοιμος.', 'Είσαι έτοιμος;', true],
  ]
  const { clips } = await clipMarks(mockDb({
    course_audio: cases.map(([text], i) => clip(uuid(i), { text })),
    clip_spoken_text: cases.map(([, spoken_text], i) => ({ audio_id: uuid(i), spoken_text, audio_revision: 1 })),
  }), cases.map((_, i) => uuid(i)))
  assert.deepEqual(clips.map((c) => c.recordedAsSaying), cases.map(([, said, shown]) => (shown ? said : null)))
})

test('an id with no clip is named; every clip of a full call is answered in the order asked', async () => {
  const ids = Array.from({ length: MAX_IDS }, (_, i) => uuid(i))
  const out = await clipMarks(mockDb({ course_audio: ids.slice(1).reverse().map((id) => clip(id)) }), ids)
  assert.deepEqual(out.notFound, [ids[0]])
  assert.deepEqual(out.clips.map((c) => c.id), ids.slice(1))
})

test('a failed read of any of the four tables is an error, never an empty answer', async () => {
  for (const table of ['course_audio', 'audio_flags', 'audio_clip_flags', 'clip_spoken_text']) {
    const out = await call({ ids: A }, mockDb({ course_audio: [clip(A)] }, { [table]: 'timed out' }))
    assert.equal(out.status, 500, table)
    assert.match(out.body.error, /timed out/)
    assert.equal(out.body.clips, undefined)
  }
})

test('an answer as long as the row cap is an error, because some rows may be missing', async () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({ audio_uuid: A, course_code: `c${i}`, status: 'flagged' }))
  assert.equal((await call({ ids: A }, mockDb({ course_audio: [clip(A)], audio_flags: many }))).status, 500)
})

test('a caller the gate refuses reads nothing', async () => {
  const out = await call({ ids: A }, { from () { throw new Error('must not be read') } }, async () => null)
  assert.equal(out.body, null)
})
