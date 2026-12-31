#!/usr/bin/env node
/**
 * file-paced.cjs: file an agreed list of set-aside booth takes SLOWLY, and stop by itself (cs #948; rules from #528,
 * 31 Dec 2026). Same list, same route and same refusals as tools/audio/refile-set-aside.cjs, whose dry run comes first.
 *
 *   node ops/booth-refile/file-paced.cjs --voice <v> --list <tsv> --agent <id> --key <name> --ok-by "…" --ok-basis "…" \
 *     --record <file> [--except "egg,tree"]  and one of:
 *       --check                      say whether it could start now; sends nothing
 *       --first "<word>"             file that one word, read it back, stop: somebody then LISTENS to it
 *       --rest --heard-by "<who>"    the others, once that person has heard the first word and said it is right
 *
 * Starts only when no booth take, in any voice, has arrived for 10 minutes and two memory readings are 1,200 MB or more.
 * One word at a time, 20 s apart. Stops if a take arrives, memory goes under 1,000 MB, a word takes over 30 s, or
 * anything cannot be read. Running it again is safe: filed words are skipped. The whole run is kept in --record.
 * It asks the database nothing: memory comes from the box's own log, so it runs only on the box Popty runs on.
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { execFile, execFileSync } = require('child_process')
const { parseArgs } = require('util')
const ROOT = path.join(__dirname, '..', '..')
const { pickTakes } = require(path.join(ROOT, 'tools/audio/refile-set-aside.cjs'))
const { dbFreeMemory, FLOOR_MB } = require(path.join(ROOT, 'services/shared/db-memory-floor.cjs'))
const { STAMP_DIR, TAKE_ROUTE } = require(path.join(ROOT, 'services/shared/work-stamp.cjs'))

const START_MB = 1200
const QUIET_MS = 10 * 60_000
const GAP_MS = 20_000
const SLOW_MS = 30_000
const GIVE_UP_MS = 150_000
const API_LOG = process.env.POPTY_API_LOG || path.join('/home/tomcassidy', '.local/log/popty-production-api.log')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Why the next word must not be sent, or null. Pure. `readings`: free MB, newest last; `since`: no take may be newer. */
function stopReason({ readings, lastTakeAt, uploading, since, floorMB }) {
  if (!readings.length || readings.some((mb) => mb == null)) return 'the database memory log is missing or stale'
  const low = readings.find((mb) => mb < floorMB)
  if (low != null) return `database free memory ${low} MB, under ${floorMB}`
  if (!lastTakeAt) return 'cannot tell when the last booth take was'
  if (uploading) return 'a booth take is uploading'
  if (lastTakeAt > since) return `a booth take arrived at ${new Date(lastTakeAt).toISOString()}`
  return null
}

/** The last take in any voice, from the API log and from the stamp the API keeps while a take uploads. */
function boothNow() {
  let logged = 0
  try {
    const out = execFileSync('bash', ['-c', 'grep -aoE "\\[BoothTake\\] ?[0-9]{4}-[0-9TZ:.-]+" "$0" | tail -n 1', API_LOG], { encoding: 'utf8' })
    logged = Date.parse(out.replace(/^\[BoothTake\] ?/, '').trim()) || 0
  } catch { /* 0 = cannot tell */ }
  let stamp = null
  try { stamp = JSON.parse(fs.readFileSync(path.join(STAMP_DIR, 'popty-production-api.json'), 'utf8')) } catch { /* cannot tell */ }
  if (!logged || !stamp) return { lastTakeAt: 0, uploading: false }
  return { lastTakeAt: Math.max(logged, Date.parse(stamp.lastTakeEnd) || 0), uploading: stamp.inFlight > 0 && TAKE_ROUTE.test(stamp.lastRoute || '') }
}

function call({ agent, key }, method, url, body) {
  const args = [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--agent', agent, ...(key ? ['--key', key] : []), method, url, ...(body ? [JSON.stringify(body)] : [])]
  return new Promise((resolve) => execFile(process.execPath, args, { timeout: GIVE_UP_MS }, (err, stdout, stderr) => {
    try { resolve(JSON.parse(stdout)) } catch { resolve({ noAnswer: String(stderr || (err && err.message) || stdout).trim().slice(0, 300) }) }
  }))
}

async function main() {
  const { values: v } = parseArgs({ options: {
    voice: { type: 'string' }, list: { type: 'string' }, agent: { type: 'string' }, key: { type: 'string' }, record: { type: 'string' },
    'ok-by': { type: 'string' }, 'ok-basis': { type: 'string' }, except: { type: 'string' },
    check: { type: 'boolean' }, first: { type: 'string' }, rest: { type: 'boolean' }, 'heard-by': { type: 'string' },
  } })
  for (const need of ['voice', 'list', 'agent', 'ok-by', 'ok-basis', 'record']) if (!v[need]) throw new Error(`--${need} is required`)
  if ([v.check, v.first, v.rest].filter(Boolean).length !== 1) throw new Error('say one of --check, --first "<word>", --rest')
  if (v.rest && !v['heard-by']) throw new Error('--rest needs --heard-by: who listened to the first word and said it is right')
  const takes = pickTakes(fs.readFileSync(v.list, 'utf8'), { except: v.except, only: v.first })
  if (v.first && takes.length !== 1) throw new Error(`--first is one word that is not rejected; that gives ${takes.length}`)
  const say = (line) => { const l = `${new Date().toISOString()} ${line}`; console.log(l); fs.appendFileSync(v.record, `${l}\n`) }

  say(`${v.check ? 'CHECK ONLY' : v.first ? `FIRST WORD: ${v.first}` : `THE REST, first word heard by ${v['heard-by']}`}; ${takes.length} word(s); left out: ${v.except || 'none'}`)
  const readings = [dbFreeMemory().freeMB]
  const early = stopReason({ readings, ...boothNow(), since: Date.now() - QUIET_MS, floorMB: START_MB })
  if (early) throw Object.assign(new Error(`not started: ${early}`), { say })
  await wait(65_000) // the memory log gets one line a minute: this makes it a second reading
  readings.push(dbFreeMemory().freeMB)
  const began = Date.now()
  const no = stopReason({ readings, ...boothNow(), since: began - QUIET_MS, floorMB: START_MB })
  if (no) throw Object.assign(new Error(`not started: ${no}`), { say })
  say(`clear to start: memory ${readings.join(' and ')} MB, no booth take for 10 minutes`)
  if (v.check) return

  const count = { filed: 0, already: 0, refused: 0 }
  const total = () => `${count.filed} filed, ${count.already} already filed, ${count.refused} refused, of ${takes.length}`
  const stop = (why) => { throw Object.assign(new Error(`STOPPED: ${why}. ${total()}`), { say }) }
  const base = `/api/recording/voice/${encodeURIComponent(v.voice)}`
  for (const [i, t] of takes.entries()) {
    if (i) await wait(GAP_MS)
    const why = stopReason({ readings: [dbFreeMemory().freeMB], ...boothNow(), since: began, floorMB: FLOOR_MB })
    if (why) stop(`before ${t.word}: ${why}`)
    const t0 = Date.now()
    const a = await call(v, 'POST', `${base}/parked/refile`, { parkedId: t.parkedId, okBy: v['ok-by'], okBasis: v['ok-basis'], dryRun: false })
    const ms = Date.now() - t0
    say(`${t.word}\t${ms} ms\t${JSON.stringify(a)}`)
    if (a.reason === 'booth_busy') stop(`at ${t.word}: a booth take is being saved`)
    if (a.reason === 'already_filed') count.already += 1
    else if (a.ok) {
      count.filed += 1
      if (a.text !== t.word || a.lineId !== t.lineId) stop(`the list says ${t.word} (${t.lineId}), Popty filed ${a.text} (${a.lineId})`)
      const back = await call(v, 'GET', `${base}/line/${encodeURIComponent(t.lineId)}/clip?json=1`)
      if (back.audioId !== a.audioId) stop(`${t.word} was filed as ${a.audioId} but reads back as ${back.audioId || JSON.stringify(back)}`)
      say(`${t.word}\tread back: ${back.audioId}`)
    } else if (a.reason && !a.noAnswer) count.refused += 1 // that one word stays set aside; the answer above says why
    else stop(`at ${t.word}: ${a.noAnswer ? `no answer from Popty (${a.noAnswer}); look whether it was filed` : a.error}`)
    if (ms > SLOW_MS) stop(`${t.word} took ${Math.round(ms / 1000)} s, over ${SLOW_MS / 1000}`)
  }
  if (v.first && count.refused) stop('the first word was refused, so there is nothing to listen to')
  say(`${v.first ? 'first word done; LISTEN to it before --rest' : 'finished'}. ${total()}`)
}

if (require.main === module) main().catch((e) => { (e.say || console.error)(e.message); process.exit(1) })
module.exports = { stopReason }
