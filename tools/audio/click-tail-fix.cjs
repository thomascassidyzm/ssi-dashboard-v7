#!/usr/bin/env node
/**
 * Repair the click at the end of target clips (cs #673): the client of POST /api/production/:courseCode/click-tail-repair
 * (services/shared/click-tail-repair.cjs does the work). Touches no database itself.
 *
 *   node tools/audio/click-tail-fix.cjs --course C --in list.jsonl --ledger L.jsonl [--role target2] [--limit N] [--include-held] [--dry-run]
 *   node tools/audio/click-tail-fix.cjs --course C --ledger L.jsonl --undo [--dry-run]
 * list.jsonl is click-tail-list.cjs's output.
 * --include-held also repairs 'held' clips; only for a list a listener has approved. The ledger holds every verdict and swap; verdict 'held' is left for a person.
 */
'use strict'
const { courseArg } = require('../../services/shared/current-course.cjs')
const fs = require('fs')

const API = process.env.POPTY_API || 'http://localhost:3470'
const BATCH = 40
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n))
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [])

/** The listed clips still to do: one per audio id, this role, without a verdict in the ledger (an undone one is redone). */
function pending (list, ledger, role, includeHeld) {
  const done = new Set()
  for (const l of ledger) { if (l.kind === 'swap' || (l.kind === 'verdict' && !(includeHeld && l.verdict === 'held'))) done.add(l.oldId); if (l.kind === 'undo') done.delete(l.oldId) }
  const seen = new Map()
  for (const r of list) if ((!role || r.role === role) && !done.has(r.audio_id) && !seen.has(r.audio_id)) seen.set(r.audio_id, r)
  return [...seen.values()]
}

async function main (argv) {
  const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d }, has = (f) => argv.includes(f)
  const course = courseArg(opt('--course')), ledgerFile = opt('--ledger'), dryRun = has('--dry-run')
  if (!course || !ledgerFile || (!has('--undo') && !opt('--in'))) throw new Error('use --course C --ledger L.jsonl (--in list.jsonl | --undo)')
  const log = (line) => { if (!dryRun) fs.appendFileSync(ledgerFile, JSON.stringify(line) + '\n') }
  async function call (body) {
    const res = await fetch(`${API}/api/production/${course}/click-tail-repair`, { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'x-agent-id': 'click-tail-fix-673' }, signal: AbortSignal.timeout(600000) })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`HTTP ${res.status} ${out.error || ''}`)
    for (const r of out.refused || []) { console.log('REFUSED', r.oldId || r.audioId, r.slot, r.role, r.code, r.error); log({ kind: 'refused', slot: r.slot, role: r.role, code: r.code, audioId: r.audioId, oldId: r.oldId }); process.exitCode = 1 }
    return out
  }
  if (has('--undo')) {
    const lines = readJsonl(ledgerFile), undone = new Set(lines.filter((l) => l.kind === 'undo').map((l) => l.newId))
    const swaps = lines.filter((l) => l.kind === 'swap' && !undone.has(l.newId))
    console.log(`${dryRun ? 'would undo' : 'undoing'} ${swaps.length} clips`)
    if (dryRun) return
    for (const some of chunk(swaps, BATCH)) {
      const out = await call({ undo: some })
      const stuck = new Set((out.refused || []).map((r) => r.audioId))
      for (const s of some) if (!stuck.has(s.oldId)) log({ kind: 'undo', oldId: s.oldId, newId: s.newId })
      console.log('relinked', out.linked)
    }
    return
  }
  const todo = pending(readJsonl(opt('--in')), readJsonl(ledgerFile), opt('--role'), has('--include-held')).slice(0, Number(opt('--limit', 1e9)))
  const tally = {}
  console.log(`${todo.length} clips to check`)
  for (const some of chunk(todo, BATCH)) {
    const out = await call({ audioIds: some.map((s) => s.audio_id), dryRun, includeHeld: has('--include-held') })
    for (const s of out.swaps) log({ kind: 'swap', ...s })
    if (todo.length <= 5) console.log(out.storedError ? `stored entries not read: ${out.storedError}` : JSON.stringify({ stored: out.stored }, null, 1))
    for (const [id, v] of Object.entries(out.verdicts)) {
      tally[v] = (tally[v] || 0) + 1
      if (v === 'clean' || v === 'held' || v === 'still-clicks') log({ kind: 'verdict', oldId: id, verdict: v })
    }
    console.log(JSON.stringify(tally), `linked ${out.linked}`)
    if ((out.refused || []).length) throw new Error('stopped: a slot refused (see REFUSED above and the ledger)')
  }
  console.log(`${dryRun ? 'dry run: ' : ''}done`, JSON.stringify(tally))
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { pending }
