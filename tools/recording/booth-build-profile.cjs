#!/usr/bin/env node
/**
 * booth-build-profile.cjs — HOW LONG ONE BOOTH VOICE'S LIST TAKES TO BUILD, AND HOW LONG IT FREEZES THE PROCESS
 * (cs #948). Popty is one Node process: while a build computes, no take can be answered. On 31 Dec 2026 overlapping
 * builds of one voice held it for up to 9.8 s at a time and Aran's takes took 25-38 s.
 *
 * NIGHTLY COPY ONLY (tools/lib/nightly-copy-client.cjs, which refuses any other database). Never live, writes nothing.
 *
 *   node tools/recording/booth-build-profile.cjs human_aran_eng [--builds 2]
 *   node --cpu-prof --cpu-prof-dir=<dir> tools/recording/booth-build-profile.cjs human_aran_eng     which code it is
 *
 *   node tools/recording/booth-build-profile.cjs human_aran_eng --replay 40       takes against rebuilds, for 40 s
 *   node tools/recording/booth-build-profile.cjs human_aran_eng --rerecord        the re-record card's list, per step
 *
 * Prints, per build, wall time, processor time and the longest freeze (a 20 ms timer's lateness). The reads are local,
 * so wall time is shorter than on live; processor time and freezes are the comparable figures. `list` is a fingerprint
 * of every line in order: two versions of the code that print the same one build the same list.
 *
 * --replay is a STAND-IN for a session, not one: every 4 s a pretend take (40 waits of 100 ms, so 4.0 s when nothing is
 * in its way) starts, marks the voice changed half way and at the end as a take does, and then asks for a fresh list.
 * No audio, no upload, no write: it shows only what the rebuilds do to a take.
 */
'use strict'
const crypto = require('crypto')
const { openNightlyCopy } = require('../lib/nightly-copy-client.cjs')
const { resolveRecordist, buildQueue, voiceTakes } = require('../../services/voice-engine/recordist-queue.cjs')
const boothRerecord = require('../../services/voice-engine/booth-rerecord.cjs')
const { createBoothQueueCache } = require('../../services/voice-engine/booth-queue-cache.cjs')
const { invalidateLanguageQueueCache } = require('../../services/voice-engine/recordist-queue-cache.cjs')

const voiceId = process.argv[2]
const i = process.argv.indexOf('--builds')
const builds = Math.min(Math.max(Number(i > 0 ? process.argv[i + 1] : 2) || 2, 1), 10)

function watchFreezes(stepMs = 20) {
  let last = performance.now()
  const late = []
  const t = setInterval(() => { const now = performance.now(); if (now - last - stepMs > 100) late.push(Math.round(now - last - stepMs)); last = now }, stepMs)
  return () => { clearInterval(t); return late.sort((a, b) => b - a) }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const fingerprint = (queue) => crypto.createHash('sha256').update(JSON.stringify(queue.lines)).digest('hex').slice(0, 16)

async function replay(copy, seconds) {
  const recordist = await resolveRecordist(copy.db, voiceId, {})
  if (!recordist) throw new Error(`no such booth voice: ${voiceId}`)
  const cache = createBoothQueueCache()
  let running = 0, most = 0, built = 0
  const build = async () => {
    running += 1; most = Math.max(most, running); built += 1
    try {
      const queue = await buildQueue(copy.db, recordist, { includeRecorded: true })
      return { language: recordist.language, voiceIds: [voiceId], queue }
    } finally { running -= 1 }
  }
  const changed = () => { invalidateLanguageQueueCache(recordist.language); cache.invalidateVoice(voiceId) }
  await cache.get(voiceId, build)
  built = 0; most = 0
  const stop = watchFreezes()
  const takes = [], reads = [], all = []
  const take = async () => {
    const t = performance.now()
    for (let step = 1; step <= 40; step += 1) { await wait(100); if (step === 20 || step === 40) changed() }
    takes.push(performance.now() - t)
    const r = performance.now()
    await cache.get(voiceId, build)
    reads.push(performance.now() - r)
  }
  for (const end = performance.now() + seconds * 1000; performance.now() < end;) { all.push(take()); await wait(4000) }
  await Promise.all(all)
  const late = stop()
  const list = (a) => a.map((ms) => (ms / 1000).toFixed(1)).join(' ')
  console.log(`replay, ${takes.length} pretend takes: takes ${list(takes)} s (4.0 = unhindered); fresh lists ${list(reads)} s; ${built} builds, at most ${most} together; frozen ${late.reduce((a, b) => a + b, 0)} ms in all, longest ${late[0] || 0} ms`)
}

/** The re-record card's list, made after EVERY fresh build (recordist-router rerecordListFor): each step's processor time. */
async function rerecord(copy) {
  const recordist = await resolveRecordist(copy.db, voiceId, {})
  if (!recordist) throw new Error(`no such booth voice: ${voiceId}`)
  const queue = await buildQueue(copy.db, recordist, { includeRecorded: true })
  const step = async (name, fn) => {
    const cpu = process.cpuUsage()
    const stop = watchFreezes()
    const got = await fn()
    await wait(50)
    const used = process.cpuUsage(cpu)
    console.log(`${name}: processor ${Math.round((used.user + used.system) / 1000)} ms, longest freeze ${stop()[0] || 0} ms`)
    return got
  }
  const idx = await step('index the lines', () => boothRerecord.indexQueue(queue))
  const takes = await step('read the takes', () => voiceTakes(copy.db, recordist, idx.courses, { provenanceFor: (t) => boothRerecord.isOrphanTake(idx, t) }))
  const list = await step('pair the text changes', () => boothRerecord.buildRerecordList(queue, takes, idx))
  const print = crypto.createHash('sha256').update(JSON.stringify(list.items)).digest('hex').slice(0, 16)
  console.log(`${idx.pool.size} lines, ${takes.length} takes (${takes.filter((t) => boothRerecord.isOrphanTake(idx, t)).length} orphans), ${list.items.length} on the card, ${list.items.filter((it) => it.why === 'text_changed').length} text changes, list ${print}`)
}

async function main() {
  if (!voiceId || voiceId.startsWith('--')) throw new Error('name a booth voice, e.g. human_aran_eng')
  const copy = await openNightlyCopy({ app: 'tool:booth-build-profile' })
  try {
    console.log(`${voiceId} on ${copy.name}`)
    if (process.argv.includes('--rerecord')) return await rerecord(copy)
    const r = process.argv.indexOf('--replay')
    if (r > 0) return await replay(copy, Math.min(Math.max(Number(process.argv[r + 1]) || 40, 4), 120))
    for (let n = 1; n <= builds; n += 1) {
      const recordist = await resolveRecordist(copy.db, voiceId, {})
      if (!recordist) throw new Error(`no such booth voice: ${voiceId}`)
      invalidateLanguageQueueCache(recordist.language) // as a take does
      const stop = watchFreezes()
      const cpu = process.cpuUsage()
      const t = performance.now()
      const queue = await buildQueue(copy.db, recordist, { includeRecorded: true })
      const ms = Math.round(performance.now() - t)
      const used = process.cpuUsage(cpu)
      await wait(50) // let the timer see a freeze that ended the build
      const late = stop()
      console.log(`build ${n}: ${ms} ms, processor ${Math.round((used.user + used.system) / 1000)} ms, longest freeze ${late[0] || 0} ms, freezes over 100 ms: ${late.length} (${late.slice(0, 8).join(', ')}), lines ${queue.lines.length}, recorded ${queue.recorded} of ${queue.total}, list ${fingerprint(queue)}`)
    }
    for (const f of new Set(copy.failures)) console.log(`NOT READ: ${f}`)
  } finally { await copy.close() }
}
main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1) })
