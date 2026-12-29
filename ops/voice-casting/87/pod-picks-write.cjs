// Writes the two Dutch pod picks from pod-picks-undo.json through the unchanged tools/agent-admin/call.cjs (cs #87).
//   node ops/voice-casting/87/pod-picks-write.cjs <startISO> <endISO> [--go]     (no --go: checks only, writes nothing)
// Stops at the first error, a slower answer than allowed, low or stale memory reading, or the end of the slot. No retries.
'use strict'
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process')
const root = path.join(__dirname, '../../..'), GO = process.argv.includes('--go')
const [from, to] = [process.argv[2], process.argv[3]].map((s) => Date.parse(s))
const LOG = path.join(__dirname, 'pod-picks-run.jsonl'), TIMES = path.join(process.env.CS_SCRATCH || '/tmp', `pod-times-${process.pid}.jsonl`)
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'pod-picks-undo.json'), 'utf8')).rows.filter((r) => r.key.startsWith('pod_voice_picks.nld.'))
const LIMIT = [20000, 3000]
// #528 lowered the floor from 1,200 to 1,050 MB for these two single-row saves only (29 Dec 2026).
const FLOOR_MB = 1050
const say = (o) => { const l = JSON.stringify({ at: new Date().toISOString(), ...o }); console.log(l); if (GO) fs.appendFileSync(LOG, l + '\n') }
const stop = (why) => { say({ STOP: why }); process.exit(1) }
if (!Number.isFinite(from) || !Number.isFinite(to)) stop('give the slot start and end')
if (rows.length !== 2 || rows[0].key !== 'pod_voice_picks.nld.m' || rows[1].key !== 'pod_voice_picks.nld.f') stop('expected exactly nld m then f')

function lastSample () {
  const day = new Date().toISOString().slice(0, 10)
  return JSON.parse(fs.readFileSync(`/home/tomcassidy/.local/state/ssi-db-memory/${day}.jsonl`, 'utf8').trim().split('\n').pop())
}
function memory (after = 0) {
  // The sampler writes once a minute: wait for a reading taken after the last save, 100 s at most.
  for (let i = 0; after && i < 50 && !(Date.parse(lastSample().at) > after); i++) spawnSync('sleep', ['2'])
  const m = lastSample()
  if (after && !(Date.parse(m.at) > after)) stop('no new memory reading since the last save')
  const ageS = Math.round((Date.now() - Date.parse(m.at)) / 1000)
  say({ memory: m.freeMB, sampledAt: m.at, ageS })
  if (!(m.freeMB >= FLOOR_MB)) stop(`free memory ${m.freeMB} MB is under ${FLOOR_MB}`)
  if (ageS > 180) stop('the memory reading is stale')
}
function call (method, url, body) {
  const args = ['tools/agent-admin/call.cjs', '--key', 'kai', '--agent', 'kai-87', method, url]
  if (body) args.push(JSON.stringify(body))
  const outFile = `${TIMES}.out`, fd = fs.openSync(outFile, 'w')
  const r = spawnSync('node', args, { cwd: root, timeout: 60000, stdio: ['ignore', fd, 'pipe'], encoding: 'utf8',
    env: { ...process.env, ANSWER_TIMES: TIMES, NODE_OPTIONS: `--require ${path.join(__dirname, 'time-answer.cjs')}` } })
  fs.closeSync(fd)
  const text = fs.readFileSync(outFile, 'utf8')
  let json = null; try { json = JSON.parse(text) } catch { /* reported by the caller */ }
  let t = {}; try { t = JSON.parse(fs.readFileSync(TIMES, 'utf8').trim().split('\n').pop()) } catch { /* no answer came */ }
  if (r.status !== 0 || !json) stop(`${method} ${url}: exit ${r.status} ${r.signal || ''} ${text.slice(0, 300)} ${String(r.stderr).slice(0, 300)} (it may still have been saved: read before anything else)`)
  return { json, ms: t.answerMs }
}
function slots () {
  const { json, ms } = call('GET', '/api/voicelab/pod-voices')
  const s = json.languages.find((l) => l.language === 'nld').slots
  const pick = (g) => (s.find((x) => x.gender === g) || {}).pick || null
  say({ read: 'nld', m: pick('m'), f: pick('f'), builtAt: json.builtAt, answerMs: ms })
  return { m: pick('m'), f: pick('f') }
}
const same = (p, r) => p && p.provider === r.apply.body.voice.provider && p.voice_id === r.apply.body.voice.voice_id
const inSlot = () => { const n = Date.now(); if (n < from || n >= to) stop('outside the slot') }

if (GO) inSlot()
memory()
const before = slots()
if (before.m || before.f) stop('a Dutch pod pick already exists')
if (!GO) { say({ checksOnly: true }); process.exit(0) }
let savedAt = 0
rows.forEach((r, i) => {
  if (i) memory(savedAt)
  inSlot()
  const { json, ms } = call(r.apply.method, r.apply.path, r.apply.body)
  say({ wrote: r.key, saved: json.pick, answerMs: ms, limitMs: LIMIT[i] })
  if (!json.ok || !same(json.pick, r)) stop(`${r.key} did not read back as sent`)
  savedAt = Date.now()
  if (!(ms <= LIMIT[i])) stop(`${r.key} saved, but the answer took ${ms} ms`)
  if (!i && !same(slots().m, r)) stop(`${r.key} is not in the read-back`)
})
const after = slots()
if (!same(after.m, rows[0]) || !same(after.f, rows[1])) stop('the final read does not show both picks')
say({ DONE: 'both picks saved and read back' })
