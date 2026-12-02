#!/usr/bin/env node
'use strict'
// cs #852 — turn a Popty GET /api/production/<course>/seeds answer into the nightly scan's dump shape
// (the shape ops/paid-cleanup-scan-447/copy-read.cjs `dump` writes from the QA copy), so the scan's own detectors
// and the #455 P9 kit can run on the course AS IT IS NOW (after families A/B), not on the 30 Nov copy. No database code.
//   live2dump.cjs <seeds.json> <out.dump.json>
const fs = require('fs')
const [inF, outF] = process.argv.slice(2)
if (!outF) { console.error('usage: live2dump.cjs <seeds.json> <out.dump.json>'); process.exit(64) }
const api = JSON.parse(fs.readFileSync(inF, 'utf8'))
const lid = (n, i) => `S${String(n).padStart(4, '0')}L${String(i).padStart(2, '0')}`
const seeds = api.seeds.filter((s) => (s.legos || []).some((l) => (l.basket_phrases || []).length)).sort((a, b) => a.seed_number - b.seed_number).map((s) => ({
  n: s.seed_number, known: s.known_text, target: s.target_text, status: s.status,
  legos: (s.legos || []).filter((l) => (l.basket_phrases || []).length).sort((a, b) => a.lego_index - b.lego_index).map((l) => {
    const ph = (l.basket_phrases || []).map((p) => ({ id: p.id, pos: p.position, type: p.phrase_role || 'build', known: p.known_text, target: p.target_text,
      ka: p.known_audio_id || null, t1: p.target1_audio_id || null, t2: p.target2_audio_id || null }))
    if (l.known_audio_id || l.target1_audio_id || l.target2_audio_id) ph.unshift({ id: l.id, pos: 0, type: 'lego_debut', known: l.known_text, target: l.target_text, ka: l.known_audio_id || null, t1: l.target1_audio_id || null, t2: l.target2_audio_id || null })
    ph.sort((a, b) => a.pos - b.pos)
    return { id: lid(s.seed_number, l.lego_index), idx: l.lego_index, type: l.type || null, is_new: l.is_new ?? null, known: l.known_text, target: l.target_text, phrases: ph }
  }),
}))
fs.writeFileSync(outF, JSON.stringify({ course: api.courseCode, dumped: new Date().toISOString(), source: `popty-live ${inF}`, seeds }))
console.log(api.courseCode, 'seeds', seeds.length, 'legos', seeds.reduce((a, s) => a + s.legos.length, 0))
