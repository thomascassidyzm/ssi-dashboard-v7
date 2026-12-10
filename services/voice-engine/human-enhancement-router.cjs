'use strict'
// Admin option and durable raw-rebuild queue. No new uploader: every revision uses the booth's
// archive/process/level-protect/gate/version/supersede path. The manifest is saved after every take.
const express = require('express')
const path = require('path')
const config = require('../shared/human-enhancement-options.cjs')
const resources = require('../shared/enhancement-headroom.cjs')
const { resolveRecordist } = require('./recordist-queue.cjs')
const { recleanSourceRefusal } = require('../recording-upload-helpers.cjs')
const enabledVoices = () => Object.entries(config.options()).filter(([id, enabled]) => /^human_[a-z0-9_]+$/.test(id) && enabled === true).map(([id]) => id)
const counts = state => ({ total: state?.items.length || 0,
  done: state?.items.filter(t => t.status === 'done').length || 0,
  held: state?.items.filter(t => t.status === 'held').length || 0,
  left: state?.items.filter(t => !['done', 'held'].includes(t.status)).length || 0 })
function context(row) {
  try { return typeof row?.quality_notes === 'string' ? JSON.parse(row.quality_notes) : row?.quality_notes || null } catch { return null }
}
function rawInput(row, provenance) {
  const ctx = context(provenance)
  const denied = recleanSourceRefusal({ sourceCtx: ctx, clipS3Key: row.s3_key })
  if (denied) return { held: denied.reason }
  if (ctx.enhance?.applied) return { done: true }
  if (ctx.cadence === 'gapped') return { held: 'gapped-read-kept' }
  // S3's raw pointer on a revision may name a prior CLEANED upload. Only the original provenance
  // pointer is authoritative. Never substitute mastered audio or guess a raw key.
  if (!/^raw\/[a-zA-Z0-9-]+\.[a-z0-9]+$/.test(ctx.raw_s3_key || '')) return { held: 'original-raw-missing' }
  return { rawKey: ctx.raw_s3_key, ctx }
}
module.exports = function createRouter({ getDb, requireAdminOrAgent, handleRecordingUpload, s3,
  resolveVoice = resolveRecordist, headroom = resources.snapshot, now = () => new Date() }) {
  const router = express.Router()
  let busy = false
  const file = () => path.join(config.stateDir(), 'batch.json')
  const read = () => config.readJson(file(), null)
  const save = state => { state.updatedAt = now().toISOString(); config.writeJson(file(), state) }
  const summary = state => ({ ...counts(state), createdAt: state?.createdAt || null, updatedAt: state?.updatedAt || null,
    paused: state?.paused || null, lastTopUp: state?.lastTopUp || null, busy, voices: enabledVoices(),
    heldReasons: (state?.items || []).filter(t => t.status === 'held').reduce((a, t) => ({ ...a, [t.reason]: (a[t.reason] || 0) + 1 }), {}) })
  // Only admins or signed, scoped local agents. Booth links cannot change processing or run a batch.
  router.use(async (req, res, next) => {
    try {
      const scope = req.method === 'GET' ? 'takes:read' : req.path === '/options' ? 'voice-slot:write' : 'takes:write'
      if (await requireAdminOrAgent(req, res, scope)) next()
    } catch (e) { res.status(500).json({ error: e.message }) }
  })
  router.get('/options', (req, res) => {
    try { res.json({ voices: config.options(), devices: config.devices(), runtimeEnabled: process.env.POPTY_POST_TRIM_ENHANCE === 'on' }) }
    catch (e) { res.status(503).json({ error: e.message }) }
  })
  router.put('/options', async (req, res) => {
    try {
      const { voiceId, enabled, recordingDevice } = req.body || {}
      const validChoice = recordingDevice === undefined ? typeof enabled === 'boolean'
        : ['phone', 'other'].includes(recordingDevice) && enabled === undefined
      if (!/^human_[a-z0-9_]+$/.test(voiceId || '') || !validChoice) {
        return res.status(400).json({ error: 'human voiceId and either boolean enabled or recordingDevice (phone/other) required' })
      }
      const voice = await resolveVoice(getDb(), voiceId)
      if (!voice) return res.status(404).json({ error: 'unknown human voice' })
      res.json({ voices: recordingDevice === undefined ? config.setOption(voice.voiceId, enabled) : config.setDevice(voice.voiceId, recordingDevice), devices: config.devices(), runtimeEnabled: process.env.POPTY_POST_TRIM_ENHANCE === 'on' })
    } catch (e) { res.status(500).json({ error: e.message }) }
  })
  router.get('/batch', (req, res) => {
    try { res.json({ ...summary(read()), headroom: headroom(), offPeak: resources.offPeak(now()) }) }
    catch (e) { res.status(503).json({ error: e.message }) }
  })
  router.post('/batch/plan', async (req, res) => {
    if (busy) return res.status(409).json({ error: 'batch busy' })
    busy = true
    try {
      // Every plan tops up (cs #952): a take added since last night joins once, keyed by row id.
      // Existing items keep their status; an in-place revision keeps its id, so it never re-enters.
      const state = read() || { createdAt: now().toISOString(), items: [] }
      const known = new Set(state.items.map(t => t.audioId))
      let added = 0
      {
        for (const voiceId of enabledVoices()) {
          const voice = await resolveVoice(getDb(), voiceId)
          if (!voice) throw new Error(`unknown voice ${voiceId}`)
          let after = null
          for (;;) {
            let q = getDb().from('course_audio').select('id, course_code, voice_id, s3_key')
              .in('voice_id', voice.spellings || [voiceId]).eq('origin', 'human')
              .order('id', { ascending: true }).limit(200)
            if (after) q = q.gt('id', after)
            const { data, error } = await q
            if (error) throw new Error(error.message)
            for (const r of data || []) {
              if (known.has(r.id)) continue
              known.add(r.id); added++
              state.items.push({ audioId: r.id, courseCode: r.course_code, voiceId, storedVoiceId: r.voice_id,
                expectedKey: r.s3_key, status: 'pending', addedAt: now().toISOString() })
            }
            if (!data || data.length < 200) break
            after = data[data.length - 1].id
          }
        }
        if (added || !state.updatedAt) { state.lastTopUp = { at: now().toISOString(), added }; save(state) }
      }
      res.json(summary(state))
    } catch (e) { res.status(503).json({ error: e.message }) }
    finally { busy = false }
  })
  router.post('/batch/next', async (req, res) => {
    if (busy) return res.status(409).json({ error: 'batch busy' })
    busy = true
    let state, item
    try {
      state = read()
      if (!state) return res.status(409).json({ error: 'plan required' })
      if (req.body?.dryRun) return res.json({ ...summary(state), dryRun: true })
      // An explicit admin one-take smoke run can run now; unattended calls cannot escape the clock.
      const pause = (!req.body?.interactive && !resources.offPeak(now()) ? 'outside-night-window' : null) ||
        resources.refusal(headroom()) || (process.env.POPTY_POST_TRIM_ENHANCE !== 'on' ? 'runtime-disabled' : null)
      if (pause) { state.paused = pause; save(state); return res.json({ ...summary(state), deferred: true }) }
      const pending = state.items.filter(t => !['done', 'held'].includes(t.status) && config.isEnabled(t.voiceId))
      item = pending.find(t => t.voiceId !== state.lastVoice) || pending[0]
      if (!item) { state.paused = counts(state).left ? 'voice-option-disabled' : null; save(state); return res.json(summary(state)) }
      state.paused = null
      state.lastVoice = item.voiceId
      const finish = (status, reason, extra = {}) => {
        Object.assign(item, { status, reason, finishedAt: now().toISOString(), ...extra })
        save(state); res.json({ ...summary(state), item })
      }
      const { data: row, error } = await getDb().from('course_audio').select('id, course_code, voice_id, s3_key, text, role')
        .eq('id', item.audioId).eq('course_code', item.courseCode).maybeSingle()
      if (error) throw new Error(error.message)
      if (!row) return finish('held', 'clip-missing')
      if (row.voice_id !== item.storedVoiceId) return finish('held', 'voice-changed')
      const uuid = /^mastered\/([0-9a-f-]{36})\.mp3$/i.exec(row.s3_key || '')?.[1]
      if (!uuid) return finish('held', 'not-a-mastered-take')
      const { data: provs, error: provError } = await getDb().from('recording_provenance').select('audio_uuid, quality_notes, recording_device')
        .in('audio_uuid', [...new Set([uuid, uuid.toLowerCase(), uuid.toUpperCase()])])
      if (provError) throw new Error(provError.message)
      const prov = provs?.[0]
      const input = rawInput(row, prov)
      // A lost response after a completed swap is recognised through persisted provenance.
      if (input.done) return finish('done', 'already-enhanced', { resultKey: row.s3_key })
      if (row.s3_key !== item.expectedKey) return finish('held', 'newer-take-retained')
      if (input.held) return finish('held', input.held)
      const raw = await s3.getRawTakeBuffer(input.rawKey)
      if (!raw) return finish('held', 'original-raw-not-found')
      item.status = 'running'; item.startedAt = now().toISOString(); save(state)
      const uploadReq = Object.create(req)
      uploadReq.params = { courseCode: row.course_code }
      uploadReq.enhanceBackground = true
      uploadReq.body = { uuid: row.id, audioData: raw.buffer.toString('base64'), mimeType: raw.mimeType,
        metadata: { text: row.text, role: row.role, voiceId: item.voiceId, cadence: input.ctx.cadence || 'natural' },
        provenance: { reclean_of: prov.audio_uuid, enhance_rebuild: true, mode: 'reclean',
          recorded_by: 'popty-nightly-enhancement', recording_device: prov.recording_device } }
      let status = 200, body
      const capture = { status(code) { status = code; return capture }, json(b) { body = b; return capture }, send(b) { body = b; return capture } }
      await handleRecordingUpload(uploadReq, capture)
      if (status >= 500 || !body) throw new Error(body?.error || `upload ${status}`)
      if (status >= 400) return finish('held', body.reason || body.error || `upload-${status}`)
      if (body.audioProcessing?.enhance?.error) throw new Error(body.audioProcessing.enhance.error)
      if (body.skipped) return finish('held', body.reason)
      if (!body.success || !body.audioProcessing?.enhance?.applied) throw new Error('upload did not confirm enhancement')
      finish('done', 'level-preserved', { resultKey: body.s3Key })
    } catch (e) {
      // Transient failures remain left, never become successes or permanent holds. Re-read the live
      // revision on the next attempt, so a response lost after filing cannot apply the old raw twice.
      if (state) { if (item) item.status = 'pending'; state.paused = e.message; save(state) }
      // A capacity yield is a pause, not a failed job. The nightly client waits a minute on
      // deferred and rechecks headroom before retrying this durable pending take (#328·AQ).
      if (e.message.startsWith(resources.YIELD_PREFIX)) return res.json({ ...summary(state), deferred: true })
      res.status(503).json({ error: e.message, ...summary(state) })
    } finally { busy = false }
  })
  return router
}
module.exports.counts = counts
module.exports.rawInput = rawInput
module.exports.enabledVoices = enabledVoices
