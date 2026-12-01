#!/usr/bin/env node
'use strict'
// node assemble-band.cjs <band>.plan.json [--post dry|apply]
// Pairs every text op with the audio.link that points its known slot at the clip speaking the NEW words
// (from <band>.clips.json), so a row is never left silent: in one edit-batch transaction the text changes,
// the trigger nulls the old link, and the next op links the new clip. Rows with no clip yet are HELD (left untouched).
// Writes <band>.changeset.jsonl (ssi-changeset/1, ops in pairs → apply with --batch 24 so a pair never splits).
// --post dry|apply sends it through Popty's edit-batch door (≤100 ops/request), x-agent-id kai-cs198; undo files kept in <band>.applied.jsonl.
const fs = require('fs'), path = require('path')
const cs = require('../../../services/shared/changeset.cjs')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470'
const planFile = path.resolve(process.argv[2])
const post = process.argv.includes('--post') ? process.argv[process.argv.indexOf('--post') + 1] : null
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'))
const clips = JSON.parse(fs.readFileSync(planFile.replace(/\.plan\.json$/, '.clips.json'), 'utf8'))
const clipFor = (text) => { const c = clips[`known\u0000${text}`]; return c && c.ok && c.audioId ? c.audioId : null }
const ops = [], held = []
for (const o of plan.ops) {
  const { _id, ...op } = o
  if (op.op === 'phrase.delete') { ops.push(op); continue }
  const audio = clipFor(op.set.known_text)
  if (!audio) { held.push(`${_id}: no clip for "${op.set.known_text}"`); continue }
  const link = op.op === 'seed.update' ? { op: 'audio.link', target: 'seed', seed_number: op.seed_number, slot: 'known', audio_id: audio }
    : op.op === 'lego.update' ? { op: 'audio.link', target: 'lego', lego_id: op.lego_id, slot: 'known', audio_id: audio }
    : { op: 'audio.link', target: 'phrase', phrase_id: op.phrase_id, slot: 'known', audio_id: audio }
  ops.push(op, link)
}
// deletes go last so a pair never straddles them
ops.sort((a, b) => (a.op === 'phrase.delete') - (b.op === 'phrase.delete'))
const out = planFile.replace(/\.plan\.json$/, '.changeset.jsonl')
cs.write(out, { course: 'eng_for_sin', job: '#198 (kai)', why: `Sinhala known side re-said (${plan.band}); Kai YES 1 Dec 12:20Z`, source: 'script-view snapshot via Popty' }, ops)
console.log(`${out}: ${ops.length} ops (${ops.filter((o) => o.op === 'phrase.delete').length} deletes); held ${held.length}`)
for (const h of held) console.log('HELD', h)
if (!post) process.exit(0)
;(async () => {
  const ledger = planFile.replace(/\.plan\.json$/, '.applied.jsonl')
  for (let i = 0; i < ops.length;) {
    let chunk = ops.slice(i, i + 100)
    if (chunk.length === 100 && /\.update$/.test(chunk[99].op)) chunk = chunk.slice(0, 99) // keep a text op with its link
    const r = await fetch(`${POPTY}/api/production/eng_for_sin/edit-batch`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-id': 'kai-cs198', 'x-agent-role': 'content-editor' }, body: JSON.stringify({ ops: chunk, apply: post === 'apply' }) })
    const j = await r.json().catch(() => ({}))
    const line = { at: new Date().toISOString(), mode: post, from: i, n: chunk.length, status: r.status, ok: r.ok && j.ok !== false, event_id: j.event_id || null, undo_file: j.undo_file || null, error: j.error || null, code: j.code || null }
    fs.appendFileSync(ledger, JSON.stringify(line) + '\n')
    console.log(JSON.stringify(line))
    if (!line.ok) { console.log(JSON.stringify(j).slice(0, 1500)); process.exit(2) }
    i += chunk.length
  }
})()
