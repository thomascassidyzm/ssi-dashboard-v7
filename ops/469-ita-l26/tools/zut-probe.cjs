#!/usr/bin/env node
// cs #474 (brief "469-ita-l26"): course-wide ZUT probe for proposed LEGO English re-cuts.
// Reads ONLY a saved copy of Popty's GET /api/production/ita_for_eng/seeds (live), never the DB.
// usage: zut-probe.cjs <seeds-live.json> <proposals.json>   proposals: {"S0018L02":"to meet", ...}
const fs = require('fs')
const [, , seedsFile, propFile] = process.argv
const live = JSON.parse(fs.readFileSync(seedsFile, 'utf8'))
const props = JSON.parse(fs.readFileSync(propFile, 'utf8'))
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[?!.,;:¿¡"]/g, '').replace(/\s+/g, ' ').trim()
const idx = new Map() // known -> [{id, target, kind}]
const add = (k, t, id, kind) => { const n = norm(k); if (!n) return; if (!idx.has(n)) idx.set(n, []); idx.get(n).push({ id, t: norm(t), kind }) }
const legoById = {}
for (const s of live.seeds) for (const l of s.legos) {
  legoById[l.lego_id] = l
  add(l.known_text, l.target_text, l.lego_id, 'LEGO')
  for (const c of l.components || []) add(c.known, c.target, l.lego_id + ':comp', 'component')
  for (const p of l.basket_phrases || []) add(p.known_text, p.target_text, p.id || p.phrase_id, p.phrase_role || 'phrase')
}
const out = {}
for (const [id, eng] of Object.entries(props)) {
  const l = legoById[id]; const t = norm(l.target_text)
  const hits = (idx.get(norm(eng)) || []).filter((h) => h.t !== t && !String(h.id).replace(/^[a-z_]+:/, '').startsWith(id))
  out[id] = { new_known: eng, target: l.target_text, clashes: hits }
  console.log(`${id} "${eng}" | ${l.target_text}: ${hits.length ? 'CLASH ' + hits.slice(0, 4).map((h) => `${h.id}(${h.kind})=${h.t}`).join('; ') : 'clear'}`)
}
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(out, null, 1))
