#!/usr/bin/env node
'use strict'
// jpn_for_eng call F (cs #360): voice the changed English through the ONE audio route (tools/audio/render.cjs), one
// at a time, then write an audio.link edit batch. Library first is the route's own job; a refusal is recorded, never retried.
//   node tools/course-optimization/jpn-call-f-render-2026-12-16.cjs <changes.json> <out-results.json> <out-link-batch.json>
const fs = require('fs'), { spawnSync } = require('child_process'), path = require('path')
const [cf, outF, linkF] = process.argv.slice(2)
const { changes } = JSON.parse(fs.readFileSync(cf, 'utf8'))
const done = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : []
const R = path.resolve(__dirname, '../..')
function render(role, text, lego, purpose) {
  const r = spawnSync(process.execPath, [R + '/tools/audio/render.cjs', '--course', 'jpn_for_eng', '--role', role, '--text', text, '--lego', lego, '--purpose', purpose], { encoding: 'utf8', env: { ...process.env, AGENT_ID: 'kai-360' } })
  let body = null; try { body = JSON.parse(r.stdout) } catch {}
  return { exit: r.status, body, err: body ? undefined : (r.stdout + r.stderr).slice(-400) }
}
const jobs = []
for (const c of changes) {
  const lego = c.kind === 'lego' ? c.id : c.lego
  jobs.push({ key: c.id + ':known', target: c.kind, id: c.id, slot: 'known', role: 'known', text: c.after, lego })
  if (c.kind === 'lego') jobs.push({ key: c.id + ':presentation', target: 'lego', id: c.id, slot: 'presentation', role: 'presentation', text: `The Japanese for: '${c.after}', is:`, lego })
}
for (const j of jobs) {
  if (done.find(d => d.key === j.key && d.audio_id)) continue // loop guard: a slot made in this pass is never re-made
  const r = render(j.role, j.text, j.lego, 'kai call F #360: sir/madam 642-655')
  const row = { ...j, exit: r.exit, source: r.body && r.body.source, audio_id: r.body && (r.body.audioId || r.body.audio_id || r.body.id), chars: r.body && r.body.charsSpent, code: r.body && r.body.code, error: r.body && !r.body.ok ? r.body.error : r.err }
  const i = done.findIndex(d => d.key === j.key); if (i >= 0) done[i] = row; else done.push(row)
  fs.writeFileSync(outF, JSON.stringify(done, null, 1))
  console.log(j.key, row.exit, row.source || row.code || row.error)
  if (r.exit === 2 && r.body && /CAP|NOT_IN_CHAIN|402/.test(String(r.body.code))) { console.log('REFUSED: stopping, a refusal is the answer'); break }
  if (r.exit === 3) { console.log('TRY LATER: Popty unavailable, stopping'); break }
}
const ops = done.filter(d => d.audio_id).map(d => d.target === 'lego'
  ? { op: 'audio.link', target: 'lego', lego_id: d.id, slot: d.slot, audio_id: d.audio_id }
  : { op: 'audio.link', target: 'phrase', phrase_id: d.id, slot: d.slot, audio_id: d.audio_id })
fs.writeFileSync(linkF, JSON.stringify({ ops }, null, 1))
console.log(`rendered/found ${ops.length} of ${jobs.length}; chars ${done.reduce((a, d) => a + (d.chars || 0), 0)}`)
