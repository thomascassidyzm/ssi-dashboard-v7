/**
 * /api/admin/clip-facts-check — the live half of the clip memory check, run by Popty because only Popty holds the
 * live login (cs #450; services/voice-engine/clip-facts-check.cjs says why it is in two halves). READ-ONLY.
 * Called by tools/recording/clip-facts-compare.cjs:
 *   POST /            { takenAt, copyAt }   waits for room, reads the change log  → 202 { runId }
 *   POST /:runId      { groups, facts }     compares                              → 202
 *   GET  /:runId                            { state, changed, made, exitCode, log }
 *   POST /stop                              ends the check under way, cutting off its read
 * It also ends itself if the tool stops asking after it (WATCHER_GONE_MS) or it runs past LONGEST_MS.
 * state: starting → needs-facts → comparing → done. One run at a time, in memory: a Popty restart ends it, unproved.
 */
'use strict'
const crypto = require('crypto')
const { KINDS } = require('../voice-engine/clip-facts.cjs')
const check = require('../voice-engine/clip-facts-check.cjs')

const MAX_CLIPS = 5000
const FACTS_WAIT_MS = 2 * 60_000 // the tool sends them within seconds; a longer gap would excuse too many changes
const WATCHER_GONE_MS = 10_000 // the tool asks every second or two, so killing the tool ends the live reads
const LONGEST_MS = 10 * 60_000
const OLDEST_MS = 7 * 24 * 3600_000
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Plain reason the second step's body cannot be used, or null. */
function badFacts(body) {
  const { groups, facts } = body || {}
  if (!groups || typeof groups !== 'object' || !facts || typeof facts !== 'object') return 'needs groups and facts'
  const lists = Object.values(groups)
  if (!lists.every(Array.isArray)) return 'each group is a list of clip ids'
  const ids = lists.flat()
  if (!ids.length || ids.length > MAX_CLIPS) return `needs 1 to ${MAX_CLIPS} clips`
  if (!ids.every((id) => typeof id === 'string' && UUID.test(id))) return 'clip ids must be lower-case UUIDs'
  if (new Set(ids).size !== ids.length) return 'a clip is listed twice'
  if (!KINDS.every((k) => Array.isArray(facts[k]) && facts[k].every((f) => Array.isArray(f) && f.length === 2))) return `facts needs ${KINDS.join(', ')} as [id, value] pairs`
  return null
}

function mount(app, { gate, getDb, logger }) {
  const URL = '/api/admin/clip-facts-check'
  let run = null

  /** The first finish is final: whatever a stopped run was still doing cannot change its result. */
  const finish = (r, exitCode) => {
    if (r.state === 'done') return
    clearTimeout(r.timer)
    clearInterval(r.watch)
    r.log.push(`${r.live.state.reads} live reads, slowest ${r.live.state.slowestMs} ms.`)
    Object.assign(r, { state: 'done', exitCode })
    logger.info(`[ClipFactsCheck] ${r.id} finished, exit ${exitCode}`)
  }
  const stopped = (r) => (err) => { if (r.state !== 'done') r.log.push(err.message); finish(r, 2) }
  const halt = (r, why) => { r.live.halt(why); stopped(r)(new Error(r.live.state.stopped)) }

  app.post(URL, gate, (req, res) => {
    const { takenAt, copyAt } = req.body || {}
    const usable = (t) => Number.isFinite(t) && t <= Date.now() && t > Date.now() - OLDEST_MS
    if (!usable(takenAt) || !usable(copyAt)) return res.status(400).json({ error: 'takenAt and copyAt: times in ms, within the last 7 days' })
    if (run && run.state !== 'done') return res.status(409).json({ error: 'a check is already running' })
    const client = getDb()
    if (!client) return res.status(503).json({ error: 'Popty has no live database login' })
    const r = { id: crypto.randomUUID(), state: 'starting', takenAt, log: [], exitCode: null, live: check.guardedLive(client), seenAt: Date.now() }
    run = r
    const latest = Date.now() + LONGEST_MS
    r.watch = setInterval(() => {
      if (Date.now() - r.seenAt > WATCHER_GONE_MS) halt(r, 'the tool that started this is no longer asking after it')
      else if (Date.now() > latest) halt(r, `still running after ${LONGEST_MS / 60_000} minutes`)
    }, 2000)
    logger.info(`[ClipFactsCheck] ${r.id} started`)
    res.status(202).json({ runId: r.id })
    const begin = async () => {
      await check.roomToStart(r.live.state)
      Object.assign(r, await check.readChanged(r.live, takenAt, copyAt))
      if (r.live.state.stopped) return
      r.timer = setTimeout(() => halt(r, 'the old facts were not sent in time'), FACTS_WAIT_MS)
      r.state = 'needs-facts'
    }
    begin().catch(stopped(r))
  })

  app.post(`${URL}/stop`, gate, (req, res) => { // before /:runId, which would take "stop" for a run
    const going = Boolean(run && run.state !== 'done')
    if (going) halt(run, 'asked to stop')
    res.json({ stopped: going })
  })

  app.post(`${URL}/:runId`, gate, (req, res) => {
    const r = run
    if (!r || r.id !== req.params.runId) return res.status(404).json({ error: 'no such check' })
    if (r.state !== 'needs-facts') return res.status(409).json({ error: `this check is ${r.state}` })
    const bad = badFacts(req.body)
    if (bad) return res.status(400).json({ error: bad })
    clearTimeout(r.timer)
    r.state = 'comparing'
    res.status(202).json({ runId: r.id })
    const { groups, facts } = req.body
    check.compare({ live: r.live, takenAt: r.takenAt, changed: r.changed, deleted: r.deleted, groups, facts, log: (m) => r.log.push(String(m)) })
      // clip-facts carries on past a failed log read; a stopped run is never a pass.
      .then((code) => { if (r.live.state.stopped) throw new Error(r.live.state.stopped); finish(r, code) })
      .catch(stopped(r))
  })

  app.get(`${URL}/:runId`, gate, (req, res) => {
    const r = run
    if (!r || r.id !== req.params.runId) return res.status(404).json({ error: 'no such check: Popty may have restarted' })
    r.seenAt = Date.now()
    res.json({ state: r.state, exitCode: r.exitCode, log: r.log, ...(r.state === 'needs-facts' ? { changed: r.changed, made: r.made } : {}) })
  })
}

module.exports = { mount, badFacts }
