#!/usr/bin/env node
'use strict'
// cs #399 phase 2 input: once the seed+LEGO plan (plan/seeds-legos-*.tsv) is settled, write one phrase
// worksheet per 30-seed band for the phrase workers: input/phrases-<a>-<b>.tsv, one line per phrase:
//   id  known  current_target  NEED=<new target of each tile LEGO, | separated>  CAND=<mechanical candidate>  [CLIP=…]
// CAND = the current target with each tile's OLD LEGO text swapped for its NEW one (only where the old text is
// present); a hint, not an answer. NEED is binding: a corrected phrase must contain each NEED text verbatim.
// Component rows are left out: fold.cjs derives them from the LEGO's #comps line.
// Usage: node prep-phrases.cjs <seeds.json>
const fs = require('fs'); const path = require('path')
const HERE = __dirname
const seeds = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).seeds.filter((s) => s.target_text)
const plan = new Map()
for (const f of fs.readdirSync(path.join(HERE, 'plan')).filter((f) => /^(seeds-legos-|zz-).*\.tsv$/.test(f)).sort()) {
  for (const line of fs.readFileSync(path.join(HERE, 'plan', f), 'utf8').split('\n')) {
    const [id, text] = line.split('\t'); if (id && text && !id.endsWith('#comps') && !/^id$/.test(id)) plan.set(id.trim(), text.trim())
  }
}
const lego = new Map()
for (const s of seeds) for (const l of s.legos) lego.set(l.lego_id, { old: l.target_text, now: plan.get(l.lego_id) ?? l.target_text })
const strip = (s) => String(s).replace(/[։?՞.!]+\s*$/, '').trim()
const clip = new Map()
for (const it of JSON.parse(fs.readFileSync(path.join(path.dirname(process.argv[2]), 'slots-2026-12-01.json'), 'utf8')).items || []) if (it.key) clip.set(it.key, it.t1_text || it.t2_text)
const bands = new Map()
for (const s of seeds) {
  const b = Math.floor((s.seed_number - 1) / 30)
  const name = `phrases-${String(b * 30 + 1).padStart(3, '0')}-${String((b + 1) * 30).padStart(3, '0')}.tsv`
  if (!bands.has(name)) bands.set(name, [])
  const rows = bands.get(name)
  rows.push(`#SEED\tS${String(s.seed_number).padStart(4, '0')}\t${s.known_text}\tNEW=${plan.get(s.seed_id) ?? s.target_text}`)
  for (const l of [...s.legos].sort((a, b) => a.lego_index - b.lego_index)) {
    for (const p of l.basket_phrases || []) {
      if (p.phrase_role === 'component') continue
      const tiles = (p.decomposition || []).map((t) => t.legoId).filter((id) => id && lego.has(id))
      let cand = p.target_text
      for (const id of tiles) { const { old, now } = lego.get(id); if (strip(old) && strip(old) !== strip(now) && cand.includes(strip(old))) cand = cand.split(strip(old)).join(strip(now)) }
      const need = [...new Set(tiles.map((id) => strip(lego.get(id).now)))].join('|')
      rows.push([p.id, p.known_text, p.target_text, 'NEED=' + need, cand !== p.target_text ? 'CAND=' + cand : '', clip.get(p.id) ? 'CLIP=' + clip.get(p.id) : ''].join('\t').replace(/\t+$/, ''))
    }
  }
}
for (const [n, r] of bands) fs.writeFileSync(path.join(HERE, 'input', n), r.join('\n') + '\n')
console.log([...bands].map(([n, r]) => `${n} ${r.length}`).join('\n'))
