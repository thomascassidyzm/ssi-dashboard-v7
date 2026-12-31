/**
 * /api/admin/booth-list-check — the live half of tools/recording/booth-list-compare.cjs, run by Popty because only
 * Popty holds the live login (cs #450). READ-ONLY. It builds one voice's booth list twice from live, with the clip
 * memory and then without, one after the other, each in a process of its own (services/voice-engine/booth-list-check.cjs
 * says why), and hands back the two lists. The tool compares them.
 *   POST /?voice=<voice id>            body: last night's clip facts, as octet-stream   → 202 { runId }
 *   GET  /:runId                       { state, ok, log }
 *   GET  /:runId/memory, /:runId/live  the finished lists, for KEEP_MS
 *   POST /stop                         ends the check under way at once
 * state: starting → building memory → building live → done. One run at a time; a Popty restart ends it.
 *
 * IT ENDS ITSELF when anyone saves a take (Popty's own stamp, shared/work-stamp.cjs), when the tool stops asking after
 * it, after LONGEST_MS, and on every stop in clip-facts-check.cjs (free memory, first failed read, slow read).
 * It cannot see someone reading in a booth who has not yet saved a take: --stop is for that.
 *
 * Popty's own memory is spared: the facts go from the request to disk and the lists from disk to the reply, unparsed.
 */
'use strict'
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { fork } = require('child_process')
const { Transform } = require('stream')
const { pipeline } = require('stream/promises')
const { roomToStart } = require('../voice-engine/clip-facts-check.cjs')
const { FACTS_FILE, buildEnv } = require('../voice-engine/booth-list-check.cjs')
const { STAMP_DIR, TAKE_ROUTE } = require('../shared/work-stamp.cjs')

const BUILDER = path.join(__dirname, '../voice-engine/booth-list-check.cjs')
const VOICE = /^[A-Za-z0-9][\w.-]{0,99}$/
const MAX_FACTS_BYTES = 200 * 1024 * 1024
const WATCHER_GONE_MS = 10_000 // the tool asks every second or two, so killing the tool ends the live reads
const LONGEST_MS = 15 * 60_000
const QUIET_MS = 10 * 60_000 // no take saved for this long before a run may start
const KEEP_MS = 10 * 60_000
const CHILD_HEAP_MB = 2048

/** When a take was last saved through this Popty (now, if one is being saved), in ms, or 0. */
function lastTakeAt() {
  const s = JSON.parse(fs.readFileSync(path.join(STAMP_DIR, 'popty-production-api.json'), 'utf8'))
  if (s.pid === process.pid && s.inFlight > 0 && TAKE_ROUTE.test(s.lastRoute || '')) return Date.now()
  return Date.parse(s.lastTakeEnd || '') || 0
}

function mount(app, { gate, getDb, logger }) {
  const URL = '/api/admin/booth-list-check'
  let run = null
  const clearFolder = (r) => { clearTimeout(r.keep); fs.rm(r.dir, { recursive: true, force: true }, () => {}) }

  /** The first finish is final. A build still going is killed, which cuts off its read. */
  const finish = (r, ok, why) => {
    if (r.state === 'done') return
    clearInterval(r.watch)
    r.room.stopped = r.room.stopped || why || 'finished'
    if (why) r.log.push(why)
    Object.assign(r, { state: 'done', ok })
    if (r.child) r.child.kill('SIGKILL')
    if (ok) { r.keep = setTimeout(() => clearFolder(r), KEEP_MS); r.keep.unref() } else clearFolder(r)
    logger.info(`[BoothListCheck] ${r.id} ${r.voiceId} ${ok ? 'built both lists' : `ended: ${why}`}`)
  }

  const oneBuild = (r, which) => new Promise((resolve, reject) => {
    r.state = `building ${which}`
    let why = null
    r.child = fork(BUILDER, ['--build', which, r.voiceId, r.dir], {
      env: buildEnv(r.dir), execArgv: [`--max-old-space-size=${CHILD_HEAP_MB}`], stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    r.child.on('message', (m) => { why = m && m.error })
    r.child.on('error', reject)
    r.child.on('exit', (code, signal) => {
      r.child = null
      if (code === 0) resolve()
      else reject(new Error(`the ${which} build did not finish: ${why || `ended with ${signal || code}`}`))
    })
  })

  app.post(URL, gate, async (req, res) => {
    const voiceId = String(req.query.voice || '')
    if (!VOICE.test(voiceId)) return res.status(400).json({ error: 'needs ?voice=<voice id>' })
    if (!req.is('application/octet-stream')) return res.status(400).json({ error: 'send the clip facts as application/octet-stream' })
    if (run && run.state !== 'done') return res.status(409).json({ error: 'a check is already running' })
    if (!getDb()) return res.status(503).json({ error: 'Popty has no live database login' })
    const began = Date.now()
    let r = null
    try {
      const quiet = began - lastTakeAt()
      if (quiet < QUIET_MS) return res.status(409).json({ error: `somebody saved a take ${Math.max(0, Math.round(quiet / 1000))} seconds ago; needs ${QUIET_MS / 60_000} minutes without one` })
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'booth-list-check-'))
      if (run) clearFolder(run)
      run = r = { id: crypto.randomUUID(), voiceId, dir, state: 'starting', ok: false, log: [], room: { stopped: null }, child: null, seenAt: began }
      r.watch = setInterval(() => {
        try {
          if (lastTakeAt() >= began) finish(r, false, 'STOPPED: somebody is recording')
          else if (Date.now() - r.seenAt > WATCHER_GONE_MS) finish(r, false, 'STOPPED: the tool that started this is no longer asking after it')
          else if (Date.now() - began > LONGEST_MS) finish(r, false, `STOPPED: still running after ${LONGEST_MS / 60_000} minutes`)
        } catch (err) { finish(r, false, `STOPPED: cannot tell whether anybody is recording (${err.message})`) }
      }, 2000)
      logger.info(`[BoothListCheck] ${r.id} ${voiceId} started`)
      let size = 0
      await pipeline(req, new Transform({
        transform(chunk, _, next) {
          size += chunk.length
          r.seenAt = Date.now()
          if (size > MAX_FACTS_BYTES) next(new Error('the clip facts are too large'))
          else next(null, chunk)
        },
      }), fs.createWriteStream(path.join(dir, FACTS_FILE)))
    } catch (err) {
      if (r) finish(r, false, `NOT STARTED: ${err.message}`)
      if (!res.headersSent && !res.destroyed) res.status(500).json({ error: err.message })
      return undefined
    }
    res.status(202).json({ runId: r.id })
    try {
      await roomToStart(r.room)
      for (const which of ['memory', 'live']) {
        if (r.state === 'done') return undefined
        await oneBuild(r, which)
      }
      finish(r, true)
    } catch (err) { finish(r, false, err.message) }
    return undefined
  })

  app.post(`${URL}/stop`, gate, (req, res) => {
    const going = Boolean(run && run.state !== 'done')
    if (going) finish(run, false, 'STOPPED: asked to stop')
    res.json({ stopped: going })
  })

  const theRun = (req, res) => {
    if (run && run.id === req.params.runId) return run
    res.status(404).json({ error: 'no such check: Popty may have restarted' })
    return null
  }
  app.get(`${URL}/:runId`, gate, (req, res) => {
    const r = theRun(req, res)
    if (!r) return
    r.seenAt = Date.now()
    res.json({ state: r.state, ok: r.ok, log: r.log })
  })
  app.get(`${URL}/:runId/:which`, gate, (req, res) => {
    const r = theRun(req, res)
    if (!r) return
    if (!r.ok || !['memory', 'live'].includes(req.params.which)) { res.status(404).json({ error: 'no such list' }); return }
    res.sendFile(path.join(r.dir, `${req.params.which}.json`), (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'the list is no longer kept' })
    })
  })
}

module.exports = { mount }
