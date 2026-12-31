/**
 * booth-list-check.cjs — ONE BOOTH LIST BUILT FOR COMPARING, in a process of its own (cs #450). READ-ONLY.
 *
 *   node services/voice-engine/booth-list-check.cjs --build copy|memory|live <voice id> <folder>
 *
 * tools/recording/booth-list-compare.cjs starts the copy build; Popty starts the other two
 * (services/api/booth-list-check-routes.cjs), because only Popty holds the live login. All three run this one file, so
 * the lists differ only in where the rows and the clip facts came from.
 *
 * WHY ITS OWN PROCESS. The booth's held lists, its remembered clip facts and its list of recent voices are kept in the
 * process, and beside it on disk. A build here has its own memory and is given an empty folder for its files
 * (buildEnv), so Popty's are never filled, cleared or replaced, and a booth in use never waits for this one's work.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')

const FACTS_FILE = 'clip-facts-compare.json' // clip-facts names its file by the port, set to 'compare' below
const buildEnv = (dir) => ({ ...process.env, POPTY_WORK_STAMP_DIR: dir, PRODUCTION_API_PORT: 'compare', POPTY_CLIP_FACTS: 'on' })
const WRITES = ['insert', 'update', 'upsert', 'delete']

/** The client with writes refused, noting which clips are asked for by id, what came back, and which clip every slot
 *  read (any *_audio_id column) holds. */
function watched(db, seen) {
  const wrap = (q, table) => new Proxy(q, {
    get(t, k) {
      if (WRITES.includes(k)) throw new Error(`the booth list check is read-only: ${k} on ${table} refused`)
      if (k === 'then') {
        return (ok, bad) => {
          seen.reads += 1
          return t.then((r) => {
            for (const row of [].concat((r && r.data) || [])) {
              if (!row.id) continue
              if (table === 'course_audio') seen.rows.set(row.id, { ...seen.rows.get(row.id), ...row })
              for (const col of Object.keys(row)) if (col.endsWith('_audio_id')) seen.slots.set(`${table} ${row.id} ${col}`, row[col])
            }
            return r
          }).then(ok, bad)
        }
      }
      const v = t[k]
      if (typeof v !== 'function') return v
      return (...a) => {
        if (k === 'in' && table === 'course_audio' && a[0] === 'id') for (const id of a[1]) seen.ids.add(id)
        return wrap(v.apply(t, a), table)
      }
    },
  })
  return { from: (table) => wrap(db.from(table), table) }
}

/** Under every client in this process, whoever made it: nothing but reads may leave for the database's REST door. */
function refuseWrites() {
  const send = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = String((input && input.url) || input)
    const method = String(init.method || (input && input.method) || 'GET').toUpperCase()
    if (url.includes('/rest/v1/') && method !== 'GET' && method !== 'HEAD') throw new Error(`the booth list check is read-only: ${method} refused`)
    return send(input, init)
  }
}

async function build(which, voiceId, dir) {
  if (!['copy', 'memory', 'live'].includes(which) || !voiceId || !dir) throw new Error('--build copy|memory|live <voice id> <folder>')
  const startedAt = Date.now()
  refuseWrites() // before anything below makes a client
  const { buildQueue, resolveRecordist } = require('./recordist-queue.cjs')
  const { asBackgroundWarm } = require('./recordist-queue-cache.cjs')
  const { enableClipFacts, KINDS } = require('./clip-facts.cjs')
  const { guardedLive, clipsByIds, changesSince, valueOf } = require('./clip-facts-check.cjs')
  const copy = which === 'copy' ? await require('../../tools/lib/nightly-copy-client.cjs').openNightlyCopy({ app: 'booth-list-compare' }) : null
  const live = copy ? null : guardedLive(require('../supabase-client.cjs').getClient())
  const seen = { ids: new Set(), rows: new Map(), slots: new Map(), reads: 0 }
  const db = watched(copy ? copy.db : live, seen)
  if (which === 'memory') enableClipFacts(() => db)
  const recordist = await resolveRecordist(db, voiceId)
  if (live && live.state.stopped) throw new Error(live.state.stopped)
  if (!recordist) throw new Error(`no booth for voice ${voiceId}`)
  // Unmasked, so a line put back to be recorded again can be told from one never read. The mask only hides that mark.
  // As a background build, so it is not taken for a booth in use (recordist-router's own warm does the same).
  const queue = await asBackgroundWarm(() => buildQueue(db, recordist, { includeRecorded: true, maskRejectedHistory: false }))
  // Some booth code carries on after a failed read, so a list is only used when no read failed.
  if (live && live.state.stopped) throw new Error(live.state.stopped)
  if (copy && copy.failures.length) throw new Error(`the copy could not answer: ${copy.failures.join('; ')}`)
  if (queue.encouragementsUnavailable || (queue.phrases && queue.phrases.unavailable)) throw new Error('the list came back with a part missing')
  // Every phrase line of this reader, whichever batch it is in: the queue itself holds only the batch being served.
  const phraseLines = typeof queue.allPhraseLines === 'function' ? queue.allPhraseLines() : []
  const out = { queue, phraseLines, ids: [...seen.ids], rows: [...seen.rows.values()], slots: [...seen.slots], startedAt, asked: seen.reads }
  if (copy) {
    const seed = [...(await clipsByIds(copy.db, out.ids)).values()]
    out.rows = seed
    out.at = copy.at
    fs.writeFileSync(path.join(dir, FACTS_FILE), JSON.stringify({ v: 1, syncedTo: copy.at, facts: Object.fromEntries(KINDS.map((k) => [k, seed.map((r) => [r.id, valueOf[k](r), copy.at])])) }))
  }
  if (which === 'live') {
    const since = JSON.parse(fs.readFileSync(path.join(dir, 'memory.json'), 'utf8')).startedAt
    out.changedDuring = (await changesSince(live, since)).length
  }
  if (live) out.reads = { count: live.state.reads, slowestMs: live.state.slowestMs }
  out.ms = Date.now() - startedAt
  out.peakMB = Math.round(process.resourceUsage().maxRSS / 1024)
  fs.writeFileSync(path.join(dir, `${which}.json`), JSON.stringify(out))
}

module.exports = { FACTS_FILE, buildEnv }

if (require.main === module) {
  require('dotenv').config({ quiet: true })
  const [which, voiceId, dir] = process.argv[2] === '--build' ? process.argv.slice(3, 6) : []
  if (process.send) {
    // Started by Popty. If Popty restarts, this must not read on alone, and nobody else is left to clear the folder.
    process.on('disconnect', () => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(2) })
    // Popty comes first: this one yields the processor. Its out-of-memory score stays Popty's own: systemd stops all of
    // Popty if any process in its unit is killed for memory (OOMPolicy=stop), so it must not be made likelier to go.
    try { os.setPriority(10) } catch { /* not vital */ }
  }
  // It leaves at once: the booth code keeps timers and the copy keeps a connection.
  build(which, voiceId, dir).then(() => process.exit(0), (e) => {
    console.error(e.message)
    if (process.send) process.send({ error: e.message }, () => process.exit(2))
    else process.exit(2)
  })
}
