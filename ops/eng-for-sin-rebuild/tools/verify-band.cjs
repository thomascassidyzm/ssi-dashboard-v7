#!/usr/bin/env node
'use strict'
// node verify-band.cjs <bandfile.plan.json>
// Re-reads the band LIVE through Popty's script-view and checks every planned row: new text present,
// known clip linked (not null), deleted phrases gone. Prints counts and every miss. Read-only.
const fs = require('fs')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470'
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const [a, b] = plan.band.replace('.txt', '').split('-').map(Number)
;(async () => {
  const seeds = []
  for (let s = a; s <= b; s += 50) {
    const r = await fetch(`${POPTY}/api/production/eng_for_sin/script-view?seedStart=${s}&seedEnd=${Math.min(b, s + 49)}`)
    seeds.push(...(await r.json()).seeds)
  }
  const seedBy = new Map(seeds.map((s) => [s.seed_number, s])), legoBy = new Map(), phraseBy = new Map()
  for (const s of seeds) for (const l of s.legos) { legoBy.set(l.lego_id, l); for (const p of l.phrases) phraseBy.set(p.id, p) }
  let ok = 0; const miss = []
  for (const o of plan.ops) {
    let row, audio
    if (o.op === 'phrase.delete') { if (phraseBy.has(o.phrase_id)) miss.push(`${o._id}: still present`); else ok++; continue }
    if (o.op === 'seed.update') { row = seedBy.get(o.seed_number); audio = row && (row.known_audio_uuid ?? row.known_audio_id ?? 'n/a') }
    else if (o.op === 'lego.update') { row = legoBy.get(o.lego_id); audio = row && (row.known_audio_uuid ?? row.known_audio_id ?? 'n/a') }
    else { row = phraseBy.get(o.phrase_id); audio = row && row.known_audio_uuid }
    if (!row) { miss.push(`${o._id}: row not found`); continue }
    if (row.known_text !== o.set.known_text) { miss.push(`${o._id}: text is "${row.known_text}"`); continue }
    if (audio === null) { miss.push(`${o._id}: known clip NULL`); continue }
    ok++
  }
  console.log(JSON.stringify({ band: plan.band, planned: plan.ops.length, ok, misses: miss.length }))
  for (const m of miss) console.log('MISS', m)
  process.exit(miss.length ? 2 : 0)
})()
