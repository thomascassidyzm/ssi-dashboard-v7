#!/usr/bin/env node
'use strict'
// node dump-band.cjs <from> <to>  — the authoring sheet: every Sinhala known-side row of a band, with its English.
// Line shapes:  S0345 | english | sinhala        (seed)
//               S0345L01 | english | sinhala     (LEGO; its debut phrase always follows the LEGO)
//               S0345L01B01 | english | sinhala  (phrase: C component, B build, U use)
const { seeds, shortId } = require('./snap.cjs')
const [from, to] = process.argv.slice(2).map(Number)
for (const s of seeds().filter((s) => s.seed_number >= from && s.seed_number <= to)) {
  console.log(`\n${s.seed_id} | ${s.target_text} | ${s.known_text}`)
  for (const l of s.legos) {
    console.log(`${l.lego_id} ${l.type}${l.is_new ? '' : ' (not new)'} | ${l.target_text} | ${l.known_text}`)
    for (const p of l.phrases) if (p.type !== 'lego_debut') console.log(`  ${l.lego_id}${shortId(p)} | ${p.target_text} | ${p.known_text}`)
  }
}
