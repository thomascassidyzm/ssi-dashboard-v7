#!/usr/bin/env node
'use strict'
// node render-band.cjs <band>.plan.json [--dry-run] [--only known|presentation]
// Asks Popty's ONE audio door (POST /api/audio/render) for every clip text the plan needs: library first (free),
// else ONE render in Azure si-LK-SameeraNeural (the course's known voice; the cast gate refuses Thilini for new
// audio, so intros are Sameera too). Presentation renders name their LEGO, so the door binds the intro itself.
// Results go to <band>.clips.json (resumable: a text already answered is not asked again).
// A refusal is the answer: it is recorded and the run STOPS at the first spend refusal (402 / DAILY_TOTAL_CAP / REPEAT).
const fs = require('fs')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470'
const VOICE = 'azure_si-LK-SameeraNeural'
const planFile = process.argv[2], dry = process.argv.includes('--dry-run')
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'))
const outFile = planFile.replace(/\.plan\.json$/, dry ? '.clips.dry.json' : '.clips.json')
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {}
const key = (c, slot) => c.role === 'presentation' ? `presentation\u0000${slot.lego_id}` : `known\u0000${c.text}`
;(async () => {
  let spent = 0, lib = 0, rendered = 0, would = 0
  for (const c of plan.clips) {
    if (only && c.role !== only) continue
    const targets = c.role === 'presentation' ? c.slots : [c.slots[0]]
    for (const slot of targets) {
      const k = key(c, slot)
      if (done[k] && done[k].ok) continue
      const body = { courseCode: 'eng_for_sin', role: c.role, text: c.text, voiceId: VOICE, purpose: `cs #198 eng_for_sin Sinhala known-side rebuild (${plan.band})`, job: '#198', dryRun: dry }
      if (c.role === 'presentation') body.legoId = slot.lego_id
      const r = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-id': 'kai-cs198' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }))
      done[k] = { ok: !!j.ok, role: c.role, text: c.text, lego_id: slot.lego_id || null, source: j.source, audioId: j.audioId || null, chars: j.charsSpent || 0, would: j.wouldSpendChars || 0, code: j.code || null, error: j.ok ? undefined : j.error }
      fs.writeFileSync(outFile, JSON.stringify(done, null, 1))
      if (!j.ok) { console.log(`REFUSED ${c.role} "${c.text}": ${j.code || ''} ${j.error || ''}`); if (r.status === 402 || /CAP|REPEAT|NOT_IN_CHAIN|STOP/.test(j.code || '')) { console.log('stopping: a refusal is the answer'); process.exit(2) } continue }
      if (j.source === 'library') lib++; else if (j.source === 'rendered') rendered++; else would++
      spent += j.charsSpent || 0
      if (dry) would += 0
    }
  }
  const vals = Object.values(done)
  console.log(JSON.stringify({ file: outFile, answered: vals.length, library: vals.filter((v) => v.source === 'library').length, rendered: vals.filter((v) => v.source === 'rendered').length, wouldRender: vals.filter((v) => v.source === 'would-render').length, charsSpent: vals.reduce((a, v) => a + v.chars, 0), wouldSpend: vals.reduce((a, v) => a + v.would, 0), refused: vals.filter((v) => !v.ok).length }))
})()
