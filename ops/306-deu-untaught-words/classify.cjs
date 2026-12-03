#!/usr/bin/env node
'use strict'
// cs #306·AO: split the scanner's untaught_target hits (a hits.json from tools/nightly-course-scan/analyse.cjs, no DB) into
// EXCLUDED — every untaught word is a form of a separable verb already taught at/before the row (Kai's 21 Sept 2026 ruling,
//   services/course-builder/lib/separable-verbs.cjs: split or joined freely from seed 92; seeds 83/84 drill zustimmen both ways)
// and REAL — everything else, which the plan must reword, delete or hold.
//   node classify.cjs <hits.json> [--json]
const fs = require('fs')
;(function main(){
const H = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
// separable verb -> pieces that may appear for it, and the seed whose LEGO teaches it (checked against the live LEGO list by hand)
const SEP = [
  { verb: 'zustimmen', from: 83, pieces: ['stimme', 'stimmst', 'stimmt'] },
  { verb: 'anfangen', from: 92, pieces: ['fängt', 'fange', 'fangen', 'fängst', 'anfängst', 'anfängt'] },
  { verb: 'ausmachen', from: 155, pieces: ['aus', 'ausmachen'], needs: /macht .*aus|ausmach/i },
  { verb: 'kennenlernen', from: 133, pieces: ['lernt', 'kennen', 'lerne'], needs: /lern\w* .*kennen/i },
  { verb: 'fernsehen', from: 220, pieces: ['fern'] },
  { verb: 'vorhaben', from: 496, pieces: ['vorhat', 'vorhabe'] },
  { verb: 'anfühlen', from: 618, pieces: ['fühlt'], needs: /fühlt .* an\b/i },
  { verb: 'einschlagen', from: 446, pieces: ['einzuschlagen'] },
  { verb: 'zurückkommen', from: 92, pieces: ['zurückgekommen'] },
]
const word = (w) => w.split('@')[0]
// K29 (all languages, Aran/Tom 13 Oct) + Kai 3 Dec 10:14Z: a word in an EARLIER seed sentence counts as taught. Pass the live
// route snapshot as a 3rd argument to apply it (the scanner itself only credits LEGO text).
const snapF = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null
const seedWords = []
if (snapF) for (const s of JSON.parse(fs.readFileSync(snapF, 'utf8')).seeds) seedWords.push([s.seed_number, new Set(String(s.target_text || '').toLowerCase().replace(/[.,!?;:"„“]/g, ' ').split(/\s+/).filter(Boolean))])
const inEarlierSeed = (w, n) => seedWords.some(([sn, set]) => sn < n && set.has(w))
const out = { excluded: [], real: [] }
for (const h of H.hits.untaught_target) {
  const ws = h.words.map(word)
  const covered = (w) => SEP.some((v) => h.seed >= v.from && v.pieces.includes(w) && (!v.needs || v.needs.test(h.target)))
  const left = ws.filter((w) => !covered(w) && !inEarlierSeed(w, h.seed))
  // a kennenlernen row may also carry a plain "lernt" (… wenn man zusammen lernt): count "lernt" twice only if it appears twice
  const plainLernt = (h.target.match(/\blernt\b/gi) || []).length > (h.target.match(/\blern\w*\b[^,]*\bkennen\b/gi) || []).length
  if (plainLernt && !left.includes('lernt') && !inEarlierSeed('lernt', h.seed)) left.push('lernt')
  const rec = { ...h, left }
  if (left.length) out.real.push(rec); else out.excluded.push(rec)
}
if (process.argv.includes("--json")) { fs.writeFileSync(1, JSON.stringify(out, null, 1)); return }
console.log('excluded', out.excluded.length, 'real', out.real.length)
for (const r of out.real) console.log([r.id, r.left.join(','), r.known, r.target].join(' | '))
})()
