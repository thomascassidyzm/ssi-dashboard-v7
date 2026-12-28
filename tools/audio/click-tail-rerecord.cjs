#!/usr/bin/env node
'use strict'
/**
 * Re-record the clips a click-tail scan left in doubt, then point their slots at the new takes (cs #673).
 * Touches no database: POST /api/audio/render, then POST /api/production/:course/link-clip. Old clips stay.
 *
 *   node tools/audio/click-tail-rerecord.cjs --course C --plan redo.jsonl --inv inventory.jsonl --ledger L.jsonl [--go]
 *
 * plan rows are click-tail-inventory rows plus why (held | click | abrupt | same LEGO); pod take-G rows are taken
 * from --inv (old-voice ones in the live pod-1) and rendered in the voice that line's speaker has now.
 * Each new clip is scanned as served; one that fails is re-made once. A LEGO's slots in one role move together,
 * and only when every clip of that group passed. The ledger is the undo list (before → after per slot).
 * Without --go: counts only. Re-running resumes from the ledger.
 */
const { courseArg } = require('../../services/shared/current-course.cjs')
const fs = require('fs')
const L = require('./click-tail-lib.cjs')
const { measure } = require('./click-tail-scan.cjs')
const { postUntilAnswered } = require('../../services/shared/popty-try-later.cjs')

const API = process.env.POPTY_URL || 'http://localhost:3470'
const AGENT = 'click-tail-rerecord-673'
const ABRUPT_DB = -20 // louder than this in the last 15 ms: cut off mid-sound
const START_MB = 1200; const PAUSE_MB = 1000
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [])
const freeMb = () => Math.round(Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) / 1024)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const OLD_VOICE = (v) => !/^(cartesia|azure)/.test(v || '')
const noCues = (t) => String(t || '').replace(/\[pause\]|<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

/** One work item per (role, voice, words); each carries the slots that will take the new clip. */
function workList (course, plan, inv) {
  const items = new Map()
  const add = (role, voiceId, text, slot, pod) => {
    const key = `${role}|${voiceId || ''}|${text}`
    if (!items.has(key)) items.set(key, { key, role, voiceId, text, pod, abrupt: false, slots: [] })
    const it = items.get(key)
    it.slots.push(slot); it.abrupt = it.abrupt || slot.why === 'abrupt'
  }
  for (const r of plan) {
    const link = r.kind === 'lego' ? { legoId: r.slot } : r.kind === 'phrase' ? { phraseId: r.slot } : { seedNumber: Number(r.slot.slice(1)) }
    const group = `${r.kind === 'lego' ? r.slot : r.kind === 'phrase' ? r.lego : r.slot}|${r.role}`
    add(r.role, null, r.target_text, { ...link, role: r.role, audioId: r.audio_id, why: r.why, group })
  }
  const live = inv.filter((r) => r.pod_id === `${course}:pod-1`)
  const speakerVoice = new Map(live.filter((r) => r.kind === 'pod-turn' && !OLD_VOICE(r.voice_id)).map((r) => [r.slot, { voiceId: r.voice_id, role: r.role }]))
  for (const r of live.filter((x) => x.kind === 'pod-takeg' && OLD_VOICE(x.voice_id))) {
    const s = speakerVoice.get(r.slot)
    if (!s) throw new Error(`no current voice for ${r.slot} (${r.speaker})`)
    add(s.role, s.voiceId, noCues(r.clip_text), { podSentenceId: r.slot, role: 'takeg', audioId: r.audio_id, why: 'old voice dialogue', group: `${r.slot}|takeg` }, r.slot)
  }
  return [...items.values()]
}

const passes = (m, abrupt) => m.verdict === 'clean' && !(abrupt && m.cliffDb >= ABRUPT_DB)

/** Slots go back through the repair route's restore, which allows the voice each held before. */
async function undo (course, ledgerFile) {
  const lines = readJsonl(ledgerFile)
  const undone = new Set(lines.filter((l) => l.kind === 'unlink').map((l) => `${l.slot}|${l.role}|${l.after}`))
  const back = lines.filter((l) => l.kind === 'link' && !undone.has(`${l.slot}|${l.role}|${l.after}`))
  console.log(`undoing ${back.length} slots`)
  for (let i = 0; i < back.length; i += 25) {
    const some = back.slice(i, i + 25)
    const res = await fetch(`${API}/api/production/${course}/click-tail-repair`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, signal: AbortSignal.timeout(600000),
      body: JSON.stringify({ restore: some.map((l) => ({ ...l.where, audioId: l.before, replace: true, expectCurrent: l.after })) }),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok || !('linked' in out)) throw new Error(`restore HTTP ${res.status} ${out.error || ''}`)
    console.log('relinked', out.linked, 'refused', (out.refused || []).length)
    if ((out.refused || []).length) { console.log(JSON.stringify(out.refused)); continue }
    for (const l of some) fs.appendFileSync(ledgerFile, JSON.stringify({ kind: 'unlink', slot: l.slot, role: l.role, after: l.after }) + '\n')
  }
}

async function main (argv) {
  const opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined }
  const course = courseArg(opt('--course')); const ledgerFile = opt('--ledger')
  if (course && ledgerFile && argv.includes('--undo')) return undo(course, ledgerFile)
  if (!course || !ledgerFile || !opt('--plan') || !opt('--inv')) throw new Error('use --course C --plan P --inv I --ledger L [--go]')
  const items = workList(course, readJsonl(opt('--plan')), readJsonl(opt('--inv')))
  const slots = items.reduce((n, i) => n + i.slots.length, 0)
  console.log(`${items.length} clips to record, ${items.reduce((n, i) => n + i.text.length, 0)} characters, ${slots} slots`)
  if (!argv.includes('--go')) return
  if (freeMb() < START_MB) throw new Error(`only ${freeMb()} MB free, need ${START_MB} to start`)

  const ledger = readJsonl(ledgerFile)
  const log = (line) => { ledger.push(line); fs.appendFileSync(ledgerFile, JSON.stringify(line) + '\n') }
  const made = new Map(ledger.filter((l) => l.kind === 'clip').map((l) => [l.key, l]))
  const { fetchServed } = require('../../services/shared/ingest-cut.cjs').liveDeps({})
  const scan = async (id, text, revision) => {
    const pcm = await L.decode(await fetchServed({ id, audio_revision: revision }))
    return measure(pcm, text)
  }
  const render = async (it, extra) => {
    while (freeMb() < PAUSE_MB) { console.log(`${freeMb()} MB free, waiting`); await sleep(60000) }
    const r = await postUntilAnswered(`${API}/api/audio/render`, {
      headers: { 'x-agent-id': AGENT },
      body: { courseCode: course, role: it.role, text: it.text, purpose: 'cs #673 re-record clips left in doubt', job: '#673', voiceId: it.voiceId || undefined, podSentenceId: it.pod, ...extra },
    })
    return r.body
  }

  let next = 0; let stop = null; let chars = 0
  const todo = items.filter((i) => !made.has(i.key))
  const worker = async () => {
    while (!stop && next < todo.length) {
      const it = todo[next++]
      try {
        let res = await render(it)
        if (!res.ok) {
          log({ kind: 'refused', key: it.key, code: res.code, error: res.error })
          if (res.tryLater || res.code === 'DAILY_TOTAL_CAP') stop = res.code
          continue
        }
        chars += res.charsSpent || 0
        let m = await scan(res.audioId, it.text, res.revision)
        // Only a take made just now is replaced in place: a library clip may already be playing somewhere else.
        if (!passes(m, it.abrupt) && res.source === 'rendered') {
          const again = await render(it, { replaceAudioId: res.audioId })
          if (again.ok) { chars += again.charsSpent || 0; res = { ...res, ...again, audioId: again.audioId || res.audioId }; m = await scan(res.audioId, it.text, res.revision) }
          else log({ kind: 'refused', key: it.key, code: again.code, error: again.error })
        }
        const line = { kind: 'clip', key: it.key, audioId: res.audioId, source: res.source, pass: passes(m, it.abrupt), verdict: m.verdict, cliffDb: m.cliffDb }
        made.set(it.key, line); log(line)
        if (made.size % 50 === 0) console.log(`${made.size}/${items.length} recorded, ${chars} characters spent`)
      } catch (e) { log({ kind: 'error', key: it.key, error: e.message.slice(0, 300) }) }
    }
  }
  await Promise.all([worker(), worker()])
  console.log(`recorded: ${[...made.values()].filter((l) => l.pass).length} pass, ${[...made.values()].filter((l) => !l.pass).length} fail, ${chars} characters spent${stop ? `, STOPPED on ${stop}` : ''}`)

  const groups = new Map()
  for (const it of items) for (const s of it.slots) {
    if (!groups.has(s.group)) groups.set(s.group, [])
    groups.get(s.group).push({ ...s, clip: made.get(it.key) })
  }
  const linkedBefore = new Set(ledger.filter((l) => l.kind === 'link').map((l) => `${l.slot}|${l.role}|${l.before}`))
  const ready = []
  for (const [group, list] of groups) {
    if (!list.every((s) => s.clip && s.clip.pass)) { log({ kind: 'group-held', group, clips: list.filter((s) => !s.clip || !s.clip.pass).length }); continue }
    for (const s of list) {
      const slot = s.legoId || s.phraseId || s.podSentenceId || `S${String(s.seedNumber).padStart(4, '0')}`
      if (linkedBefore.has(`${slot}|${s.role}|${s.audioId}`)) continue
      const { why, group: g, clip, audioId: before, ...where } = s
      ready.push({ slot, group: g, link: { ...where, audioId: clip.audioId, replace: true, expectCurrent: before } })
    }
  }
  let linked = 0
  for (let i = 0; i < ready.length; i += 25) {
    const some = ready.slice(i, i + 25)
    const res = await fetch(`${API}/api/production/${course}/link-clip`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT },
      body: JSON.stringify({ links: some.map((r) => r.link) }), signal: AbortSignal.timeout(600000),
    })
    const out = await res.json().catch(() => ({}))
    if (!out.results) throw new Error(`link-clip HTTP ${res.status} ${out.code || ''} ${out.error || ''}`)
    out.results.forEach((r, n) => {
      const { slot, group, link } = some[n]
      const { audioId, expectCurrent, replace, ...where } = link
      if (r.ok) { linked++; log({ kind: 'link', slot, group, role: link.role, where, before: expectCurrent, after: audioId }) }
      else log({ kind: 'link-refused', slot, role: link.role, group, code: r.code, error: r.error })
    })
  }
  const count = (kind) => ledger.filter((l) => l.kind === kind).length
  console.log(`done: ${linked} slots repointed now; ${count('link-refused')} link refusals, ${count('group-held')} groups held, ${count('refused')} render refusals, ${count('error')} errors`)
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { workList, passes }
