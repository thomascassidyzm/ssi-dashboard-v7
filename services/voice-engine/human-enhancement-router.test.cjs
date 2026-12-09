'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const express = require('express')
const createRouter = require('./human-enhancement-router.cjs')
const { GiB, refusal, offPeak } = require('../shared/enhancement-headroom.cjs')
const { morningLine } = require('../../tools/audio/enhance-human-nightly.cjs')
const good = { available: 12 * GiB, swapFree: 4 * GiB, swapTotal: 8 * GiB, diskFree: 47 * GiB,
  diskTotal: 301 * GiB, tmpFree: 10 * GiB, memoryPressure: 0, ioPressure: 0, load: 2, cpus: 16 }
const voiceId = 'human_dan_cym_s'
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
async function fixture(fn, { size = 1, upload, pressure = good, time = '2026-12-05T01:00:00Z' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enhancement-router-'))
  const prior = process.env.POPTY_ENHANCEMENT_STATE_DIR, runtime = process.env.POPTY_POST_TRIM_ENHANCE
  process.env.POPTY_ENHANCEMENT_STATE_DIR = dir
  process.env.POPTY_POST_TRIM_ENHANCE = 'on'
  const rows = Array.from({ length: size }, (_, i) => ({ id: uuid(i + 1), course_code: 'cym_s_for_eng', voice_id: voiceId,
    origin: 'human', s3_key: `mastered/${uuid(i + 1)}.mp3`, text: 'Shwmae', role: 'target1' }))
  const prov = rows.map(r => ({ audio_uuid: r.id, recording_device: 'iPhone Microphone', quality_notes: JSON.stringify({
    method: 'take', s3_key: r.s3_key, raw_s3_key: `raw/${r.id}.webm`, cadence: 'natural' }) }))
  const db = { from(table) {
    let data = table === 'course_audio' ? rows.slice() : prov.slice(), limit = Infinity
    const q = { select() { return q }, in(k, vals) { data = data.filter(x => vals.includes(x[k])); return q },
      eq(k, v) { data = data.filter(x => x[k] === v); return q }, gt(k, v) { data = data.filter(x => x[k] > v); return q },
      order(k) { data.sort((a, b) => a[k].localeCompare(b[k])); return q }, limit(n) { limit = n; return q },
      maybeSingle() { return Promise.resolve({ data: data[0] || null }) },
      then(resolve, reject) { return Promise.resolve({ data: data.slice(0, limit) }).then(resolve, reject) } }
    return q
  } }
  let calls = 0, downloaded = []
  const app = express(); app.use(express.json())
  app.use('/api/recording/enhancement', createRouter({ getDb: () => db,
    requireAdminOrAgent: async (req, res, scope) => {
      if (req.headers.authorization !== 'admin') { res.status(403).json({ error: 'admin required', scope }); return null }
      return { email: 'admin' }
    }, resolveVoice: async (_db, id) => id.startsWith('human_') ? { voiceId: id, spellings: [id] } : null,
    headroom: () => pressure, now: () => new Date(time),
    s3: { getRawTakeBuffer: async key => { downloaded.push(key); return { buffer: Buffer.from('original raw'), mimeType: 'audio/webm' } } },
    handleRecordingUpload: async (req, res) => {
      calls++
      assert.equal(req.enhanceBackground, true)
      assert.equal(Buffer.from(req.body.audioData, 'base64').toString(), 'original raw')
      if (upload) return upload(req, res, { rows, prov })
      res.json({ success: true, s3Key: 'mastered/new.mp3', audioProcessing: { enhance: { applied: true } } })
    } }))
  const server = app.listen(0)
  const api = async (method, route, body, auth = 'admin') => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/recording/enhancement${route}`, {
      method, headers: { authorization: auth, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: r.status, body: await r.json() }
  }
  try { await fn({ api, rows, prov, downloaded, calls: () => calls, dir }) }
  finally {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve))
    if (prior === undefined) delete process.env.POPTY_ENHANCEMENT_STATE_DIR; else process.env.POPTY_ENHANCEMENT_STATE_DIR = prior
    if (runtime === undefined) delete process.env.POPTY_POST_TRIM_ENHANCE; else process.env.POPTY_POST_TRIM_ENHANCE = runtime
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
test('all options and batch routes require admin authority; any human voice can be enabled and disabled', async () => {
  await fixture(async ({ api }) => {
    for (const [m, p] of [['GET', '/options'], ['PUT', '/options'], ['GET', '/batch'], ['POST', '/batch/plan'], ['POST', '/batch/next']]) {
      assert.equal((await api(m, p, m === 'GET' ? undefined : {}, 'booth-link')).status, 403)
    }
    assert.equal((await api('GET', '/options')).body.voices.human_eleri_cym_s, true)
    assert.equal((await api('PUT', '/options', { voiceId: 'human_new_voice', enabled: true })).body.voices.human_new_voice, true)
    assert.equal((await api('PUT', '/options', { voiceId, enabled: false })).body.voices[voiceId], false)
    assert.equal((await api('PUT', '/options', { voiceId: 'azure_foo', enabled: true })).status, 400)
    assert.equal((await api('PUT', '/options', { voiceId, enabled: 'false' })).status, 400)
  })
})
test('cohort pages past 200 and never changes on resume; dry run cannot write a revision', async () => {
  await fixture(async ({ api, rows, calls }) => {
    assert.equal((await api('POST', '/batch/plan', {})).body.left, 201)
    rows.pop()
    assert.equal((await api('POST', '/batch/plan', {})).body.left, 201)
    assert.equal((await api('POST', '/batch/next', { dryRun: true })).body.left, 201)
    assert.equal(calls(), 0)
  }, { size: 201 })
})
test('uses original raw and existing upload path, checkpoints completion and never repeats it', async () => {
  await fixture(async ({ api, calls, downloaded }) => {
    await api('POST', '/batch/plan', {})
    const r = await api('POST', '/batch/next', {})
    assert.equal(r.body.done, 1); assert.equal(r.body.left, 0)
    assert.deepEqual(downloaded, [`raw/${uuid(1)}.webm`])
    await api('POST', '/batch/next', {})
    assert.equal(calls(), 1)
  })
})
test('quieter candidate is held once and leaves the original alone', async () => {
  await fixture(async ({ api, calls }) => {
    await api('POST', '/batch/plan', {})
    const r = await api('POST', '/batch/next', {})
    assert.equal(r.body.held, 1); assert.equal(r.body.done, 0); assert.equal(r.body.left, 0)
    await api('POST', '/batch/next', {}); assert.equal(calls(), 1)
  }, { upload: async (_req, res) => res.json({ success: true, skipped: true, reason: 'quieter-at-safe-peak-cap' }) })
})
test('a newer take wins; missing original and gapped reads are explicit holds', async () => {
  await fixture(async ({ api, rows, prov, calls }) => {
    await api('POST', '/batch/plan', {})
    rows[0].s3_key = `mastered/${uuid(99)}.mp3`
    let r = await api('POST', '/batch/next', {}); assert.equal(r.body.item.reason, 'newer-take-retained')
    prov[1].quality_notes = JSON.stringify({ s3_key: rows[1].s3_key })
    r = await api('POST', '/batch/next', {}); assert.equal(r.body.item.reason, 'original-raw-missing')
    prov[2].quality_notes = JSON.stringify({ s3_key: rows[2].s3_key, cadence: 'gapped' })
    r = await api('POST', '/batch/next', {}); assert.equal(r.body.item.reason, 'gapped-read-kept')
    assert.equal(calls(), 0); assert.equal(r.body.held, 3)
  }, { size: 3 })
})
test('failed inference stays left; a lost response after a successful swap is recovered without a second upload', async () => {
  await fixture(async ({ api, calls }) => {
    await api('POST', '/batch/plan', {})
    let r = await api('POST', '/batch/next', {}); assert.equal(r.status, 503); assert.equal(r.body.left, 1)
    r = await api('POST', '/batch/next', {}); assert.equal(r.body.done, 1); assert.equal(calls(), 1)
  }, { upload: async (_req, _res, { rows, prov }) => {
    rows[0].s3_key = `mastered/${uuid(99)}.mp3`
    prov.push({ audio_uuid: uuid(99), quality_notes: JSON.stringify({ s3_key: rows[0].s3_key, enhance: { applied: true } }) })
    throw new Error('response lost after successful filing')
  } })
})
test('off-peak and resource gates defer without touching raw audio', async () => {
  for (const opts of [{ time: '2026-12-05T12:00:00Z' }, { pressure: { ...good, available: GiB } }]) {
    await fixture(async ({ api, calls, downloaded }) => {
      await api('POST', '/batch/plan', {})
      const r = await api('POST', '/batch/next', {})
      assert.equal(r.body.deferred, true); assert.equal(r.body.left, 1)
      assert.equal(calls(), 0); assert.equal(downloaded.length, 0)
    }, opts)
  }
})
test('disabled voice remains left; enabling it resumes the same cohort', async () => {
  await fixture(async ({ api, calls }) => {
    await api('POST', '/batch/plan', {})
    await api('PUT', '/options', { voiceId, enabled: false })
    const r = await api('POST', '/batch/next', {})
    assert.equal(r.body.paused, 'voice-option-disabled'); assert.equal(r.body.left, 1); assert.equal(calls(), 0)
    await api('PUT', '/options', { voiceId, enabled: true })
    assert.equal((await api('POST', '/batch/next', {})).body.done, 1)
  })
})
test('night window follows London summer time and reserves 15 minutes before morning', () => {
  assert.equal(offPeak(new Date('2026-12-05T00:29Z')), false)
  assert.equal(offPeak(new Date('2026-12-05T00:30Z')), true)
  assert.equal(offPeak(new Date('2026-12-05T05:15Z')), false)
  assert.equal(offPeak(new Date('2026-06-05T23:30Z')), true)
  assert.equal(offPeak(new Date('2026-06-05T04:15Z')), false)
})
test('RAM, disk, temporary storage, pressure and CPU independently pause the batch; swap occupancy does not', () => {
  assert.equal(refusal(good), null)
  for (const change of [{ available: GiB }, { diskFree: 10 * GiB }, { tmpFree: 0 },
    { memoryPressure: 3 }, { ioPressure: 10 }, { load: 15 }, { available: NaN }, { available: undefined }]) assert.ok(refusal({ ...good, ...change }))
  for (const swapTotal of [0, 8 * GiB]) assert.equal(refusal({ ...good, swapTotal, swapFree: 0 }), null)
})
test('morning line says done, held and left without turning holds into success', () => {
  assert.match(morningLine({ createdAt: 'today', done: 3, held: 4, left: 7 }), /3 done \/ 4 held \/ 7 left/)
  assert.match(morningLine(null), /GAP/)
})

test('running memory guard tolerates checkpoint startup but aborts sustained pressure or a hard floor immediately', () => {
  const { runningPressure } = require('../shared/enhancement-headroom.cjs')
  assert.equal(runningPressure({ ...good, memoryPressure: 3 }).reason, null)
  assert.equal(runningPressure({ ...good, memoryPressure: 6 }, 0).reason, null)
  assert.equal(runningPressure({ ...good, memoryPressure: 6 }, 1).reason, null)
  assert.match(runningPressure({ ...good, memoryPressure: 6 }, 2).reason, /15 seconds/)
  assert.equal(runningPressure(good, 2).strikes, 0)
  assert.match(runningPressure({ ...good, available: GiB }).reason, /ram/)
  for (const swapTotal of [0, 8 * GiB]) {
    const clearing = { ...good, swapTotal, swapFree: 0 }
    assert.equal(runningPressure(clearing).reason, null)
    assert.match(runningPressure({ ...clearing, available: GiB }).reason, /ram/)
    assert.match(runningPressure({ ...clearing, memoryPressure: 6 }, 2).reason, /15 seconds/)
  }
  assert.match(runningPressure({ ...good, tmpFree: 0 }).reason, /temporary disk/)
  assert.match(runningPressure({ ...good, memoryPressure: NaN }).reason, /measurement unavailable/)
  assert.match(runningPressure({ ...good, available: undefined }).reason, /measurement unavailable/)
})

test('swap clearing alone allows the next take without losing or holding a clip', async () => {
  for (const swapTotal of [0, 8 * GiB]) await fixture(async ({ api, calls }) => {
    await api('POST', '/batch/plan', {})
    const r = await api('POST', '/batch/next', {})
    assert.equal(r.status, 200); assert.equal(r.body.done, 1); assert.equal(r.body.left, 0)
    assert.equal(r.body.held, 0); assert.equal(calls(), 1)
  }, { pressure: { ...good, swapTotal, swapFree: 0 } })
})

test('capacity yield stays pending, defers while pressured and resumes the same take once calm', async () => {
  // Both paths exist: an exception, and enhancer error text serialised by the upload pipeline.
  for (const serialised of [false, true]) {
    const pressure = { ...good }
    let attempts = 0
    await fixture(async ({ api, calls, dir }) => {
      await api('POST', '/batch/plan', {})
      let r = await api('POST', '/batch/next', {})
      assert.equal(r.status, 200); assert.equal(r.body.deferred, true)
      assert.equal(r.body.left, 1); assert.equal(r.body.done, 0); assert.equal(r.body.held, 0)
      const saved = JSON.parse(fs.readFileSync(path.join(dir, 'batch.json'), 'utf8'))
      assert.equal(saved.items[0].audioId, uuid(1)); assert.equal(saved.items[0].status, 'pending')
      assert.match(saved.paused, /Background enhancement yielded:/)
      pressure.available = GiB
      r = await api('POST', '/batch/next', {})
      assert.equal(r.body.deferred, true); assert.equal(r.body.paused, 'ram-headroom')
      assert.equal(calls(), 1)
      Object.assign(pressure, good)
      r = await api('POST', '/batch/next', {})
      assert.equal(r.body.item.audioId, uuid(1)); assert.equal(r.body.done, 1)
      assert.equal(r.body.left, 0); assert.equal(r.body.paused, null); assert.equal(calls(), 2)
      await api('POST', '/batch/next', {}); assert.equal(calls(), 2)
    }, { pressure, upload: async (_req, res) => {
      if (++attempts === 1) {
        const error = 'Background enhancement yielded: memory pressure above 5% for 15 seconds'
        if (serialised) return res.json({ success: true, skipped: true,
          reason: 'enhancer-unavailable-or-no-read', audioProcessing: { enhance: { applied: false, error } } })
        throw new Error(error)
      }
      return res.json({ success: true, s3Key: 'mastered/new.mp3', audioProcessing: { enhance: { applied: true } } })
    } })
  }
})

test('phone defaults include new humans in backlog; explicit off survives device changes and other saves', async () => {
  await fixture(async ({ api, rows }) => {
    const id = 'human_new_phone'
    rows.push({ ...rows[0], id: uuid(44), voice_id: id })
    let r = await api('PUT', '/options', { voiceId: id, recordingDevice: 'phone' })
    assert.equal(r.body.voices[id], true)
    assert.equal(r.body.devices[id], 'phone')
    assert.equal((await api('POST', '/batch/plan', {})).body.total, 2)
    await api('PUT', '/options', { voiceId: id, enabled: false })
    await api('PUT', '/options', { voiceId: id, recordingDevice: 'other' })
    r = await api('PUT', '/options', { voiceId: id, recordingDevice: 'phone' })
    assert.equal(r.body.voices[id], false)
    await api('PUT', '/options', { voiceId: 'human_second', recordingDevice: 'phone' })
    await api('PUT', '/options', { voiceId, enabled: false })
    r = await api('PUT', '/options', { voiceId: 'human_second', recordingDevice: 'other' })
    assert.equal(r.body.voices.human_second, false)
    assert.equal((await api('PUT', '/options', { voiceId: 'azure_test', recordingDevice: 'phone' })).status, 400)
    assert.equal((await api('PUT', '/options', { voiceId: id, recordingDevice: 'phone', enabled: false })).status, 400)
  })
})
