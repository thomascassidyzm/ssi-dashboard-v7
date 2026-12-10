#!/usr/bin/env node
'use strict'
// API-only, bounded, resumable intro pass. Re-read live slots on every run;
// successful links disappear from the next pass. Run sustained work in cs-long.
// node tools/audio/welsh-woven-stitch.cjs --course cym_nv2_for_eng --limit 25 [--apply]
// --ledger ops/87-welsh-woven-audio/stitch.jsonl (commit after each batch).
const fs = require('node:fs')
const { humanIntroText } = require('../../services/shared/human-intro-splice.cjs')
const { COURSES } = require('../../services/shared/welsh-woven-intro.cjs')

async function batch({ course, limit, apply = false, after = '', api, record }) {
  if (!COURSES.includes(course) || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Welsh v2 course and limit 1–100 required')
  const inventory = await api(`/api/production/${course}/welsh-woven-audio-slots`)
  if (!Array.isArray(inventory.slots)) throw new Error('Inventory unavailable; no work started')
  const totals = { attempted: 0, stitched: 0, libraryLinked: 0, ready: 0, refused: 0, nextAfter: after }
  for (const slot of inventory.slots.filter(s => !s.presentation_audio_id && s.lego_id > after).slice(0, limit)) {
    const body = { courseCode: course, role: 'presentation', legoId: slot.lego_id,
      text: humanIntroText({ fragment: 'The Cymraeg for', joiner: 'is', withTarget: true }, slot),
      wovenIntro: true, dryRun: !apply, purpose: 'cs87 woven intro from recorded Cymraeg carrier, PRO English library, is and Welsh', job: '#87' }
    const result = await api('/api/audio/render', body)
    record({ at: new Date().toISOString(), course, legoId: slot.lego_id, dryRun: !apply, result })
    totals.attempted++
    totals.nextAfter = slot.lego_id
    if (!result.ok) totals.refused++
    else if (!apply) totals.ready++
    else if (result.legoLinked && result.source === 'woven-spliced') totals.stitched++
    else if (result.legoLinked && result.source === 'library') totals.libraryLinked++
    // A runtime without the new mode, or a grant refusal, is a batch stop.
    if (!result.ok && result.code !== 'INTRO_WAITING') break
  }
  return totals
}
async function main() {
  const args = process.argv.slice(2)
  const opt = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback
  const base = process.env.POPTY_URL || 'http://localhost:3470'
  const ledger = opt('--ledger', 'ops/87-welsh-woven-audio/stitch.jsonl')
  const api = async (path, body) => {
    const response = await fetch(base + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(180000),
      headers: { 'Content-Type': 'application/json', 'x-agent-id': 'cs-87-welsh-woven-stitch' },
      ...(body ? { body: JSON.stringify(body) } : {}) })
    return response.json()
  }
  console.log(JSON.stringify(await batch({ course: opt('--course'), limit: Number(opt('--limit', 25)), after: opt('--after', ''), apply: args.includes('--apply'), api,
    record: row => fs.appendFileSync(ledger, JSON.stringify(row) + '\n') })))
}
module.exports = { batch }
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1 })
