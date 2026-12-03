#!/usr/bin/env node
'use strict'
// cs #306·AO: turn Popty's live route GET /api/production/<course>/seeds (fetched over HTTP, no DB code) into the
// nightly scanner's dump shape (ops/paid-cleanup-scan-447/copy-read.cjs `dump`), so the committed
// tools/nightly-course-scan/analyse.cjs runs UNCHANGED on live text.
//   curl -s http://localhost:3470/api/production/deu_for_eng/seeds > seeds.json
//   node live-dump.cjs seeds.json out.dump.json
const fs = require('fs')
const [inF, outF] = process.argv.slice(2)
const R = JSON.parse(fs.readFileSync(inF, 'utf8'))
const seeds = R.seeds.slice().sort((a, b) => a.seed_number - b.seed_number).map((s) => ({
  n: s.seed_number, known: s.known_text, target: s.target_text, status: s.status,
  legos: (s.legos || []).slice().sort((a, b) => a.lego_index - b.lego_index).map((l) => {
    const ph = (l.basket_phrases || []).map((p) => ({ id: p.id, pos: p.position, type: p.phrase_role || 'build', known: p.known_text, target: p.target_text,
      ka: p.known_audio_id || null, t1: p.target1_audio_id || null, t2: p.target2_audio_id || null }))
    if (l.known_audio_id || l.target1_audio_id || l.target2_audio_id) ph.unshift({ id: l.id, pos: 0, type: 'lego_debut', known: l.known_text, target: l.target_text,
      ka: l.known_audio_id || null, t1: l.target1_audio_id || null, t2: l.target2_audio_id || null })
    ph.sort((a, b) => a.pos - b.pos)
    return { id: l.lego_id, idx: l.lego_index, type: l.type || null, is_new: l.is_new ?? null, known: l.known_text, target: l.target_text, components: l.components || null, phrases: ph }
  }),
}))
fs.writeFileSync(outF, JSON.stringify({ course: R.courseCode, dumped: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), source: 'popty-route-live', copy_db: 'live-via-popty', copy_built: null, seeds }))
console.log(R.courseCode, 'seeds', seeds.length, 'legos', seeds.reduce((a, s) => a + s.legos.length, 0), 'rows', seeds.reduce((a, s) => a + s.legos.reduce((b, l) => b + l.phrases.length, 0), 0))
