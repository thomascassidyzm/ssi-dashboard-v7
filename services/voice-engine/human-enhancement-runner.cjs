'use strict'
// THE Resemble queue (cs #621): every Dan and Eleri take, one queue, one runner, inside Popty's own process.
//   prepare: today's clip + its original → the same cut → Resemble → levelled → checked against today's clip.
//   link:    re-read the clip, and only if it is still the one checked, file it through the ordinary upload path
//            (new revision, new address; the old file and the original are kept).
// The order is tools/audio/resemble/order.json; a new take joins at the front. The runner only works where an
// operator has put a control file: <state>/control.json {paused, linking: true|false|[clip ids], linkDialogues}.
const fs = require('fs')
const path = require('path')
const config = require('../shared/human-enhancement-options.cjs')
const { recleanSourceRefusal, resolveRawFormat } = require('../recording-upload-helpers.cjs')

const ORDER = path.join(__dirname, '../../tools/audio/resemble/order.json')
const MIN = 60 * 1000
const MAX_ATTEMPTS = 3
// The Drill plays fixed time spans inside dialogue clips, so a remade one must not move. All of the first 979 clips were within this.
const DIALOGUE_LAG_MS = 30
// Learners' apps play both South Welsh courses from published files that name each clip's address, so a linked clip is
// only heard once its course is published again. At most this often while the queue runs, and once when a course is through.
const PUBLISH_EVERY = 3 * 60 * MIN
// Resemble works at night only, 23:00 to 07:00 UK (Tom, 2026-12-23), and stands aside when the box is short of memory. Its
// models take about 8 GB, so it wants more free to load them than to carry on. Linking finished clips is light and goes on by day.
const NIGHT = { from: 23, to: 7 }
const GB = 1024 ** 3
const ROOM = { toLoad: 14 * GB, toCarryOn: 4 * GB }
const londonHour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/London' })
const isNight = (at = Date.now()) => { const h = Number(londonHour.format(at)); return h >= NIGHT.from || h < NIGHT.to }
function availableMemory() {
  return Number(/^MemAvailable:\s+(\d+)/m.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) * 1024
}
const CLOSED = ['done', 'held', 'failed']
const BATCH_VOICES = Object.keys(config.DEFAULTS)
const sleep = ms => new Promise(r => setTimeout(r, ms).unref())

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

/** Done, left and finishing dates. Work left in list order at the last day's speed, counting night hours only. */
function summary(state, now = Date.now()) {
  const items = state?.items || []
  const worked = items.filter(t => t.preparedAt && now - Date.parse(t.preparedAt) < 24 * 60 * MIN)
  const first = worked.reduce((a, t) => Math.min(a, Date.parse(t.preparedAt)), now)
  const STEP = 10 * MIN
  let nightSteps = 0
  for (let at = first; at < now; at += STEP) if (isNight(at)) nightSteps++
  const atNight = worked.filter(t => isNight(Date.parse(t.preparedAt))).length
  const perHour = atNight > 1 ? atNight * 6 / Math.max(1, nightSteps) : 0
  const toMake = items.filter(t => t.status === 'pending' || t.status === 'running')
  let at = now, steps = 0
  // Asked in rising order of n, so one walk through the coming nights serves every clip.
  const eta = n => {
    if (perHour < 0.1) return null
    while (steps * perHour < n * 6) { if (isNight(at)) steps++; at += STEP }
    return new Date(at).toISOString()
  }
  const belts = {}
  for (const t of items) {
    if (!t.belt) continue
    const b = belts[t.belt] ||= { done: 0, left: 0, held: 0, finish: null, byVoice: {} }
    const who = b.byVoice[/dan/.test(t.voiceId) ? 'Dan' : 'Eleri'] ||= { done: 0, left: 0, held: 0 }
    const as = t.status === 'done' ? 'done' : CLOSED.includes(t.status) ? 'held' : 'left'
    b[as]++; who[as]++
  }
  toMake.forEach((t, i) => { if (t.belt) belts[t.belt].finish = eta(i + 1) })
  const count = s => items.filter(t => t.status === s).length
  return { total: items.length, done: count('done'), held: count('held'), failed: count('failed'), waitingToLink: count('ready'),
    left: toMake.length, doneLastDay: items.filter(t => t.status === 'done' && now - Date.parse(t.finishedAt) < 24 * 60 * MIN).length,
    madeLastDay: worked.length, perHour: +perHour.toFixed(1), finish: eta(toMake.length), belts,
    heldReasons: items.filter(t => t.status === 'held').reduce((a, t) => ({ ...a, [t.reason]: (a[t.reason] || 0) + 1 }), {}) }
}

const day = iso => iso ? new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' }).format(new Date(iso)) : 'no date yet'
function morningLine(s, control) {
  const slow = s.left && s.madeLastDay < 100 ? `ALARM: only ${s.madeLastDay} recordings made in the last day. ` : ''
  const belts = Object.entries(s.belts).filter(([, b]) => b.finish).map(([name, b]) =>
    `${name} ${day(b.finish)} (${Object.entries(b.byVoice).filter(([, w]) => w.left).map(([who, w]) => `${who} ${w.left} left`).join(', ')})`).join(', ')
  return `${slow}Dan and Eleri through Resemble: ${s.doneLastDay} put live in the last day, ${s.done} in all; ${s.left} left at ${Math.round(s.perHour)} an hour, finishing ${s.left ? day(s.finish) : 'now'}.` +
    (belts ? ` By belt: ${belts}.` : '') +
    (s.waitingToLink ? ` ${s.waitingToLink} made and waiting to go live${control.linking === true ? '' : ' (going live is paused)'}.` : '') +
    (s.held + s.failed ? ` ${s.held + s.failed} set aside.` : '')
}

function createRunner({ getDb, s3, handleRecordingUpload, logger = console,
  notify = require('./take-failure-alert.cjs').defaultNotify, publishCourse = require('../shared/publish-chunks.cjs').publishCourse }) {
  const enhance = require('../shared/post-trim-enhance.cjs')
  const check = require('../shared/enhance-check.cjs')
  const audioProcessor = require('../audio-processor.cjs')
  const loudness = require('../audio-intelligence/tiers/loudness.cjs')
  const file = name => path.join(config.stateDir(), name)
  const control = () => config.readJson(file('control.json'), null)
  const preparedFile = item => file(`prepared/${item.audioId}.mp3`)
  let state = null, active = false, linkBusy = false, yielding = false, lanes = 0, wanted = 0, healthyAt = Date.now(), progressAt = Date.now()
  const alarmed = {}

  const save = () => { state.updatedAt = new Date().toISOString(); config.writeJson(file('queue.json'), state) }
  const set = (item, fields) => { Object.assign(item, fields); save() }
  const close = (status, reason, extra = {}) => ({ status, reason, finishedAt: new Date().toISOString(), ...extra })
  function alarm(kind, text) {
    logger.error(`[Resemble] ${text}`)
    if (Date.now() - (alarmed[kind] || 0) < 3 * 60 * MIN) return
    alarmed[kind] = Date.now()
    Promise.resolve().then(() => notify({ toPerson: 'Tom', text: `ALARM, Dan and Eleri through Resemble: ${text}`, relay: 'popty-human-enhancement' }))
      .catch(e => { alarmed[kind] = 0; logger.error(`[Resemble] alarm not sent: ${e.message}`) })
  }

  function load() {
    state = config.readJson(file('queue.json'), null) || { createdAt: new Date().toISOString(), items: [] }
    const known = new Set(state.items.map(t => t.audioId))
    for (const o of config.readJson(ORDER, { items: [] }).items) {
      if (known.has(o.id) || !config.inScope(o.voice)) continue
      state.items.push({ audioId: o.id, courseCode: o.course, voiceId: o.voice, belt: o.belt || null, kind: o.kind,
        ...(o.hold ? { status: 'held', reason: o.hold } : { status: 'pending' }) })
    }
    // A restart cut these off part-way; nothing was filed.
    for (const t of state.items) if (t.status === 'running') t.status = 'pending'
    // Set aside on speech length before the check compared the edges themselves (cs #864): check again.
    for (const t of state.items) if (t.status === 'held' && t.reason === 'speech-length-changed' && t.check?.edgeDb === undefined) Object.assign(t, { status: 'pending', reason: null, finishedAt: null })
    save()
  }

  /** A new or revised take: next in line, and unfinished until it has been through. */
  function enqueue({ audioId, courseCode, voiceId }) {
    if (!config.inScope(voiceId)) return
    try {
      if (!state) load()
      const at = state.items.findIndex(t => t.audioId === audioId)
      const old = at >= 0 ? state.items.splice(at, 1)[0] : null
      state.items.unshift({ audioId, courseCode, voiceId, belt: old?.belt || null, kind: 'new', status: 'pending', addedAt: new Date().toISOString() })
      save()
      if (!active) alarm('inactive', 'a new take was saved but the runner is not running, so the take is not finished.')
    } catch (e) { alarm('enqueue', `a new take (${audioId}) could not join the queue: ${e.message}`) }
  }

  async function readClip(item) {
    const { data: row, error } = await getDb().from('course_audio').select('id, course_code, voice_id, s3_key, text, role')
      .eq('id', item.audioId).eq('course_code', item.courseCode).maybeSingle()
    if (error) throw new Error(error.message)
    if (!row) return { held: 'clip-missing' }
    if (!config.inScope(row.voice_id) || row.voice_id !== item.voiceId) return { held: 'not-dan-or-eleri' }
    const uuid = /^mastered\/([0-9a-f-]{36})\.mp3$/i.exec(row.s3_key || '')?.[1]
    if (!uuid) return { held: 'not-a-mastered-take' }
    const { data: provs, error: provError } = await getDb().from('recording_provenance').select('audio_uuid, quality_notes, recording_device')
      .in('audio_uuid', [...new Set([uuid, uuid.toLowerCase(), uuid.toUpperCase()])])
    if (provError) throw new Error(provError.message)
    return { row, prov: provs?.[0], ...rawInput(row, provs?.[0]) }
  }
  async function served(key) {
    const r = await fetch(await s3.getAudioSignedUrl(null, 3600, { s3Key: key }), { signal: AbortSignal.timeout(2 * MIN) })
    if (!r.ok) throw new Error(`today's clip could not be read (${r.status})`)
    return Buffer.from(await r.arrayBuffer())
  }

  async function prepare(item) {
    const clip = await readClip(item)
    if (clip.done) return close('done', 'already-enhanced', { resultKey: clip.row.s3_key })
    if (clip.held) return close('held', clip.held)
    const [raw, before] = await Promise.all([s3.getRawTakeBuffer(clip.rawKey), served(clip.row.s3_key)])
    if (!raw) return close('held', 'original-raw-not-found')
    const [rawSamples, beforeSamples] = await Promise.all([check.decode(raw.buffer), check.decode(before)])
    const cut = check.locateCut(rawSamples, beforeSamples)
    if (!cut || cut.refused) return close('held', 'todays-cut-not-found-in-original', { cut })
    const level = await loudness.measure(before)
    if (!level.measured) return close('held', 'todays-level-not-measured')
    let made = null
    // The options retainAndProcessTake gives the linking pass, so what is checked is what goes live.
    const { buffer, metadata } = await audioProcessor.processRecordingBuffer(raw.buffer, {
      inputFormat: resolveRawFormat(raw.mimeType).inputFormat, trimSilence: true, normalize: true, targetLUFS: -16,
      readStyle: 'natural', recordingDevice: clip.prov.recording_device || null, cutSec: cut, enhanceReferenceLufs: level.lufs,
      enhanceTrimmed: async (input, output) => (made = await enhance.enhanceWav(input, output, { background: true })) })
    if (!metadata.enhance?.applied) throw new Error(metadata.enhance?.error || metadata.enhance?.reason || metadata.reason || 'no enhanced result')
    const result = await check.compare(before, buffer)
    if (item.kind === 'dialogue' && Math.abs(result.lagMs) > DIALOGUE_LAG_MS) result.bad.push('dialogue-timing-moved')
    fs.mkdirSync(path.dirname(preparedFile(item)), { recursive: true })
    fs.writeFileSync(preparedFile(item), buffer)
    const facts = { fromKey: clip.row.s3_key, cut, cacheFile: made?.cacheFile, limitedDb: metadata.enhance.limitedDb, check: result, preparedAt: new Date().toISOString() }
    return result.bad.length ? close('held', result.bad.join('+'), facts) : { status: 'ready', reason: null, ...facts }
  }

  async function link(item) {
    const clip = await readClip(item)
    if (clip.done) return close('done', 'already-enhanced', { resultKey: clip.row.s3_key })
    if (clip.held) return close('held', clip.held)
    // A newer take or trim went live since this was made: make it again from that one.
    if (clip.row.s3_key !== item.fromKey) return { status: 'pending', reason: 'newer-clip-went-live' }
    const raw = await s3.getRawTakeBuffer(clip.rawKey)
    if (!raw) return close('held', 'original-raw-not-found')
    const { row, prov, ctx } = clip
    let status = 200, body
    const capture = { status(code) { status = code; return capture }, json(b) { body = b; return capture }, send(b) { body = b; return capture } }
    await handleRecordingUpload({ headers: {}, params: { courseCode: row.course_code }, enhanceBackground: true, enhanceCutSec: item.cut,
      body: { uuid: row.id, audioData: raw.buffer.toString('base64'), mimeType: raw.mimeType,
        metadata: { text: row.text, role: row.role, voiceId: item.voiceId, cadence: ctx.cadence || 'natural' },
        provenance: { reclean_of: prov.audio_uuid, enhance_rebuild: true, mode: 'reclean',
          recorded_by: 'popty-nightly-enhancement', recording_device: prov.recording_device } } }, capture)
    if (status >= 500 || !body) throw new Error(body?.error || `upload ${status}`)
    if (status >= 400) return close('held', body.reason || body.error || `upload-${status}`)
    if (body.skipped || !body.success || !body.audioProcessing?.enhance?.applied) {
      throw new Error(body.audioProcessing?.enhance?.error || body.reason || 'upload did not confirm enhancement')
    }
    // The raw enhancer result stays in cache/ (item.cacheFile), so a different finish never needs a second run (cs #769).
    return close('done', 'linked', { resultKey: body.s3Key })
  }

  const mayLink = (item, c) => item.status === 'ready' && (item.kind === 'new' ||
    ((c.linking === true || (Array.isArray(c.linking) && c.linking.includes(item.audioId))) && (item.kind !== 'dialogue' || c.linkDialogues === true)))

  async function run(item, step, during) {
    set(item, { status: during, startedAt: new Date().toISOString() })
    let fields
    try { fields = { ...(await step(item)), attempts: 0, retryAt: null }; progressAt = Date.now() } catch (e) {
      const attempts = (item.attempts || 0) + 1
      const failed = attempts >= MAX_ATTEMPTS
      fields = { status: failed ? 'failed' : step === link ? 'ready' : 'pending', attempts, reason: e.message.slice(0, 300),
        retryAt: new Date(Date.now() + attempts * 5 * MIN).toISOString(), ...(failed ? { finishedAt: new Date().toISOString() } : {}) }
      logger.error(`[Resemble] ${item.audioId}: ${e.message}`)
      if (failed) alarm('failed', `a recording failed ${attempts} times and is marked not finished (${item.audioId}): ${e.message.slice(0, 200)}`)
    }
    // Re-recorded while this ran: the queue holds a fresh entry, and this result is about the old take.
    if (state.items.includes(item)) set(item, fields)
  }

  /** Short of memory: no new clip starts, and the idle enhancer drops its models by itself (tools/audio/resemble/serve.py). */
  function hasRoom(health) {
    const free = availableMemory()
    const ok = free >= (health.loaded === false ? ROOM.toLoad : ROOM.toCarryOn)
    if (!ok) progressAt = Date.now()
    if (ok === yielding) { yielding = !ok; logger.log(`[Resemble] ${ok ? 'memory is free again, carrying on' : 'standing aside, short of memory'}: ${(free / GB).toFixed(1)} GB available`) }
    return ok
  }

  async function lane(index) {
    for (;;) {
      let worked = false
      try {
        const c = control()
        const due = t => !t.retryAt || Date.parse(t.retryAt) <= Date.now()
        if (index < wanted && c && !c.paused && process.env.POPTY_POST_TRIM_ENHANCE === 'on') {
          const ready = !linkBusy && !require('../shared/work-stamp.cjs').readDraining() && state.items.find(t => mayLink(t, c) && due(t))
          const next = !ready && isNight() && state.items.find(t => t.status === 'pending' && due(t) && config.isEnabled(t.voiceId))
          if (ready) {
            linkBusy = true; worked = true
            // On disk it stays 'ready': a restart mid-way re-reads the live clip and settles it.
            try { await run(ready, link, 'ready') } finally { linkBusy = false }
          } else if (next) {
            next.status = 'running'
            const health = await enhance.serviceHealth()
            if (health) healthyAt = Date.now()
            if (health && hasRoom(health)) { worked = true; await run(next, prepare, 'running') } else next.status = 'pending'
          }
        }
      } catch (e) { logger.error(`[Resemble] lane ${index}: ${e.message}`) }
      await sleep(worked ? 50 : 15000)
    }
  }

  /** More lanes than workers: a lane also cuts, checks and links, and a worker should not wait for that. */
  function staff(health) {
    wanted = Math.ceil(health.workers * 1.5)
    while (lanes < wanted) lane(lanes++)
  }

  async function publishLinked() {
    const published = state.published ||= {}
    for (const course of new Set(state.items.map(t => t.courseCode))) {
      const mine = state.items.filter(t => t.courseCode === course)
      const last = published[course] || { at: state.createdAt, tried: null, ok: true }
      if (!mine.some(t => t.reason === 'linked' && t.finishedAt > last.at)) continue
      const through = !mine.some(t => ['pending', 'running', 'ready'].includes(t.status))
      if (last.tried && Date.now() - Date.parse(last.tried) < (last.ok && !through ? PUBLISH_EVERY : 10 * MIN)) continue
      const from = new Date().toISOString()
      let r = null
      // Long courses answer 202 until every file is written.
      for (let i = 0; i < 20; i++) { r = await publishCourse(course, { log: logger }); if (!r.ok || r.body?.done !== false) break }
      const ok = r.ok && r.body?.done === true
      published[course] = { at: ok ? from : last.at, tried: from, ok }
      save()
      if (!ok) alarm('publish', `the course files for ${course} could not be published, so learners do not get its new clips yet: ${r.skipped || r.body?.error || r.status}`)
    }
  }

  async function watch() {
    for (;;) {
      try {
        const c = control() || {}
        const s = summary(state)
        const health = await enhance.serviceHealth()
        if (health) { healthyAt = Date.now(); staff(health) }
        if (c.paused || !s.left || !isNight()) progressAt = healthyAt = Date.now()
        else if (Date.now() - healthyAt > 10 * MIN) alarm('service', `the enhancer has not answered for ${Math.round((Date.now() - healthyAt) / MIN)} minutes; ${s.left} recordings are waiting.`)
        else if (Date.now() - progressAt > 60 * MIN) alarm('stalled', `nothing has finished for ${Math.round((Date.now() - progressAt) / MIN)} minutes; ${s.left} recordings are waiting.`)
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())
        // Only just after the night: a take recorded later in the day is waiting for tonight, not late.
        if (Number(londonHour.format(new Date())) === NIGHT.to && state.morningLineFor !== today && (s.left || s.waitingToLink)) {
          await notify({ toPerson: 'Tom', text: morningLine(s, c), relay: 'popty-human-enhancement' })
          state.morningLineFor = today; save()
        }
        await publishLinked()
      } catch (e) { logger.error(`[Resemble] watch: ${e.message}`) }
      await sleep(5 * MIN)
    }
  }

  async function start() {
    if (active || !control() || process.env.POPTY_POST_TRIM_ENHANCE !== 'on') return
    load()
    active = true
    watch()
    let health
    while (!(health = await enhance.serviceHealth())) await sleep(30000)
    logger.log(`[Resemble] ${summary(state).left} recordings to make, ${health.workers} at a time`)
    staff(health)
  }
  return { start, enqueue, status: () => ({ active, night: isNight(), yielding, control: control(), ...summary(state || config.readJson(file('queue.json'), null)),
    createdAt: state?.createdAt || null, updatedAt: state?.updatedAt || null, voices: BATCH_VOICES }) }
}
module.exports = { createRunner, rawInput, summary, morningLine, isNight, BATCH_VOICES }
