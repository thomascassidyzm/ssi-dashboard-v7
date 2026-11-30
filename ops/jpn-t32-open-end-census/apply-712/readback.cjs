#!/usr/bin/env node
// cs #712 (copy of apply-346, plus Japanese-slot check): final readback of this job's applied ops against a LIVE read (GET /api/production/jpn_for_eng/seeds saved
// to a file). Files only. A delete must be gone; an update must show the new English, the census Japanese, and a
// non-null known_audio_id. Held ops (precheck.json) must still read as the census saw them (untouched).
'use strict'
const fs = require('fs'), path = require('path')
const live = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const P = new Map()
for (const s of live.seeds) for (const l of s.legos) for (const p of l.basket_phrases) P.set(p.id, p)
const pre = JSON.parse(fs.readFileSync(path.join(__dirname, 'precheck.json'), 'utf8')).pre_audio
const out = {}
for (const k of ['deletes', 'rewords', 'addend']) {
  const ops = JSON.parse(fs.readFileSync(path.join(__dirname, `ops-${k}.json`), 'utf8')); const bad = []; let ok = 0, silent = 0; const slots = []
  for (const o of ops) {
    const p = P.get(o.phrase_id)
    if (o.op === 'phrase.delete') { p ? bad.push(`${o.phrase_id} still live`) : ok++; continue }
    if (!p) { bad.push(`${o.phrase_id} gone`); continue }
    if (p.known_text !== o.set.known_text) bad.push(`${o.phrase_id} English "${p.known_text}"`)
    else if (p.target_text !== o.expect.target_text) bad.push(`${o.phrase_id} Japanese "${p.target_text}"`)
    else {
      ok++; const b = pre[o.phrase_id] || {}
      slots.push({ id: o.phrase_id, known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id, known_before: b.known })
      if (!p.known_audio_id) { silent++; bad.push(`${o.phrase_id} known audio null`) }
      else if (p.known_audio_id === b.known) bad.push(`${o.phrase_id} known audio still the OLD clip`)
      for (const r of ['target1', 'target2']) {
        if (!p[`${r}_audio_id`]) { silent++; bad.push(`${o.phrase_id} ${r} audio null`) }
        else if (p[`${r}_audio_id`] !== b[r]) bad.push(`${o.phrase_id} ${r} audio changed ${b[r]} → ${p[`${r}_audio_id`]}`)
      }
    }
  }
  out[k] = { ops: ops.length, verified: ok, silent_slots: silent, problems: bad, slots }
}
const held = JSON.parse(fs.readFileSync(path.join(__dirname, 'precheck.json'), 'utf8')).held
out.held_untouched = held.map((h) => { const p = P.get(h.phrase_id); return { id: h.phrase_id, untouched: !!p && p.known_text === h.english_expected && p.target_text === h.japanese_expected, voiced: !!(p && p.known_audio_id) } })
console.log(JSON.stringify(out, null, 1))
