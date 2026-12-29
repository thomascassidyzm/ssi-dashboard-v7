// Writes the seven remaining phrase-cast rows from undo.json through the unchanged tools/agent-admin/call.cjs (cs #87).
//   node ops/voice-casting/87/phrase-rows-write.cjs <startISO> <endISO> --go     (anything else writes nothing and calls nothing)
// Terms for 31 Dec 2026, only on #528's 'go marks': one row at a time, 30 s between saves, up to 20 s per save, each confirmed by
// its own reply; one list read before and one after (up to 60 s each). Start at 1,200 MB free memory or more, stop under 1,000 MB.
// The first error, odd reply or save over 20 s stops the run and triggers the read-back there and then. No retries.
// Every save makes Popty rebuild its languages list, so the live rows are compared once, before the first save.
'use strict'
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process')
const root = path.join(__dirname, '../../..')
const { isTomCastRow } = require(path.join(root, 'services/shared/voice-cast-gate.cjs'))
const KEYS = ['nor:f', 'rus:m', 'rus:f', 'guj:m', 'guj:f', 'pan:m', 'tam:m'].map((k) => k.replace(':', ':phrase:') + ':0')
const START_MB = 1200, FLOOR_MB = 1000, SAVE_MS = 20000, GAP_MS = 30000, READ_MS = 60000
// Give up waiting: a save after 25 s, a read after 65 s (60 s of answer plus start-up and signing). Neither is ever repeated.
const GIVE_UP = { PUT: 25000, GET: 65000 }
// No save starts this close to the end, so the slowest save and then the slowest read-back still finish inside the slot.
const LEAVE_MS = GIVE_UP.PUT + GIVE_UP.GET + 5000

function planned () {
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'undo.json'), 'utf8')).rows
  const rows = KEYS.map((k) => all.find((r) => r.key === k))
  if (rows.some((r) => !r || r.apply.body.voiceId !== r.previous.voice_id || r.restore.body.notes !== r.previous.notes)) throw new Error('undo.json does not hold the seven rows as expected')
  return rows
}
const rowText = (voice, notes, by, active) => JSON.stringify([voice, notes, by, active])
const previousText = (r) => rowText(r.previous.voice_id, r.previous.notes, r.previous.assigned_by, true)
// Every phrase, known and guide slot in the languages list, so a change to any other slot shows too.
function flat (json) {
  const m = {}
  for (const l of json.languages) {
    for (const [side, slots] of [['phrase', l.slots], ['known', l.known && l.known.slots], ['guide', l.guide && l.guide.slots]]) {
      for (const [g, list] of Object.entries(slots || {})) for (const x of [].concat(list)) m[[l.code, side, side === 'guide' ? '' : g, x.rank].join(':')] = rowText(x.voiceId, x.notes, x.assignedBy, x.active)
    }
  }
  return m
}
function replyFault (r, j) {
  const b = r.apply.body, language = r.key.split(':')[0]
  if (!j || j.ok !== true) return 'the reply is not ok'
  for (const [k, v] of Object.entries({ language, slot: 'phrase', gender: b.gender, rank: 0, voiceId: b.voiceId, swapped: false, displaced: null })) if (j[k] !== v) return `the reply has ${k} = ${JSON.stringify(j[k])}`
  return null
}
function savedFault (r, live) {
  if (!live) return 'missing from the read-back'
  const [v, n, by, active] = JSON.parse(live)
  if (v !== r.apply.body.voiceId || n !== r.apply.body.notes || active !== true) return 'differs from what was sent'
  return isTomCastRow({ voice_id: v, notes: n, assigned_by: by }) ? null : 'does not count as chosen'
}

function main () {
  const [from, to] = [process.argv[2], process.argv[3]].map((s) => Date.parse(s))
  if (process.argv[4] !== '--go' || !Number.isFinite(from) || !Number.isFinite(to)) { console.log('usage: phrase-rows-write.cjs <startISO> <endISO> --go'); process.exit(64) }
  const LOG = path.join(__dirname, 'phrase-rows-run.jsonl'), TMP = path.join(process.env.CS_SCRATCH || '/tmp', `phrase-${process.pid}`)
  const say = (o) => { const l = JSON.stringify({ at: new Date().toISOString(), ...o }); console.log(l); fs.appendFileSync(LOG, l + '\n') }
  const memoryFault = (floor) => {
    const f = `/home/tomcassidy/.local/state/ssi-db-memory/${new Date().toISOString().slice(0, 10)}.jsonl`
    const m = JSON.parse(fs.readFileSync(f, 'utf8').trim().split('\n').pop()), ageS = Math.round((Date.now() - Date.parse(m.at)) / 1000)
    say({ memory: m.freeMB, sampledAt: m.at, ageS })
    return !(m.freeMB >= floor) ? `free memory ${m.freeMB} MB is under ${floor}` : ageS > 180 ? 'the memory reading is stale' : null
  }
  const call = (method, url, body) => {
    fs.rmSync(`${TMP}.times`, { force: true })
    const args = ['tools/agent-admin/call.cjs', '--key', 'kai', '--agent', 'kai-87', method, url]
    if (body) args.push(JSON.stringify(body))
    const fd = fs.openSync(`${TMP}.out`, 'w'), started = new Date().toISOString()
    const r = spawnSync('node', args, { cwd: root, timeout: GIVE_UP[method], stdio: ['ignore', fd, 'pipe'], encoding: 'utf8',
      env: { ...process.env, ANSWER_TIMES: `${TMP}.times`, NODE_OPTIONS: `--require ${path.join(__dirname, 'time-answer.cjs')}` } })
    fs.closeSync(fd)
    const text = fs.readFileSync(`${TMP}.out`, 'utf8')
    let json = null, ms; try { json = JSON.parse(text) } catch { /* reported below */ }
    try { ms = JSON.parse(fs.readFileSync(`${TMP}.times`, 'utf8').trim()).answerMs } catch { /* no answer came */ }
    const error = r.status !== 0 || !json || !Number.isFinite(ms) ? `exit ${r.status} ${r.signal || ''} ${text.slice(0, 300)} ${String(r.stderr).slice(0, 300)}` : null
    say({ call: method, url, started, answerMs: ms, bytes: Buffer.byteLength(text), ...(error ? { error } : {}) })
    return { json, ms, error }
  }

  const rows = planned(), tried = []
  let before = null
  const finish = (why, readBack) => {
    let bad = false
    if (tried.length && readBack) {
      const g = call('GET', '/api/voicelab/languages')
      if (g.error) { bad = true; say({ readBack: 'FAILED: the saves are confirmed only by their own replies' }) } else {
        const after = flat(g.json)
        for (const r of tried) { const fault = savedFault(r, after[r.key]); if (fault) bad = true; say({ readBack: r.key, live: after[r.key], fault }) }
        const mine = new Set(tried.map((r) => r.key))
        const others = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !mine.has(k) && before[k] !== after[k])
        if (others.length) bad = true
        say({ otherSlotsChanged: others })
      }
    } else if (tried.length) say({ readBack: 'not made: memory is low and the read is heavy' })
    say({ [why || bad ? 'STOP' : 'DONE']: why || (bad ? 'the read-back shows a fault' : 'all saves read back'), tried: tried.map((r) => r.key) })
    process.exit(why || bad ? 1 : 0)
  }

  if (Date.now() < from || Date.now() >= to - LEAVE_MS) finish('outside the slot')
  const low = memoryFault(START_MB); if (low) finish(low)
  const pre = call('GET', '/api/voicelab/languages')
  if (pre.error) finish('the first read failed')
  if (pre.ms > READ_MS) finish(`the first read took ${pre.ms} ms`)
  before = flat(pre.json)
  for (const r of rows) {
    if (before[r.key] !== previousText(r)) { say({ HELD: r.key, live: before[r.key] }); continue }
    if (tried.length) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, GAP_MS)
    if (Date.now() >= to - LEAVE_MS) finish('out of time', true)
    const m = memoryFault(tried.length ? FLOOR_MB : START_MB); if (m) finish(m, false)
    tried.push(r)
    const w = call(r.apply.method, r.apply.path, r.apply.body)
    if (w.error) finish(`${r.key}: error (it may still have been saved)`, true)
    const fault = replyFault(r, w.json)
    say({ wrote: r.key, reply: w.json, answerMs: w.ms, limitMs: SAVE_MS, fault })
    if (fault) finish(`${r.key}: ${fault}`, true)
    if (w.ms > SAVE_MS) finish(`${r.key} saved, but the answer took ${w.ms} ms`, true)
  }
  finish(null, true)
}
module.exports = { planned, flat, replyFault, savedFault, previousText }
if (require.main === module) main()
