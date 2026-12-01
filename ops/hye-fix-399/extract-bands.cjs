#!/usr/bin/env node
// cs #399: cut the live hye_for_eng course (as Popty's GET /api/production/hye_for_eng/seeds?status=all
// returned it) into seed bands the retranslation workers read. No DB access: input is the saved
// API answer; output is ops/hye-fix-399/input/band-<a>-<b>.tsv, one compact TSV line per row (level id known target extra) built from:
//   {lvl:"seed", seed, known, target}
//   {lvl:"lego", id, seed, type, is_new, known, target, components}
//   {lvl:"phrase", id, seed, lego, role, known, target, tiles:[[legoId, tileTarget], ...]}
// plus "clip" (what the linked clip text says) where slot-text-census found it differs.
// Usage: node extract-bands.cjs <seeds.json> [slots.json] [bandSize=60]
const fs = require('fs')
const path = require('path')
const [seedsFile, slotsFile, bandArg] = process.argv.slice(2)
const band = Number(bandArg || 60)
const seeds = JSON.parse(fs.readFileSync(seedsFile, 'utf8')).seeds.filter(s => s.target_text)
const clip = new Map()
if (slotsFile && fs.existsSync(slotsFile)) {
  for (const it of JSON.parse(fs.readFileSync(slotsFile, 'utf8')).items || []) {
    const key = it.key || it.id; const t = it.t1_text || it.t2_text
    if (key && t) clip.set(key, t)
  }
}
const outDir = path.join(__dirname, 'input'); fs.mkdirSync(outDir, { recursive: true })
const out = new Map()
for (const s of seeds) {
  const b = Math.floor((s.seed_number - 1) / band)
  const name = `band-${String(b * band + 1).padStart(3, '0')}-${String((b + 1) * band).padStart(3, '0')}.tsv`
  if (!out.has(name)) out.set(name, [])
  const rows = out.get(name)
  // compact TSV (Armenian tokenises heavily; workers read every line): level, id, known, target, extra
  const add = (r) => rows.push([r.lvl[0].toUpperCase(), r.id || ('S' + String(r.seed).padStart(4, '0')), r.known, r.target,
    r.lvl === 'lego' ? `${r.type}${r.is_new ? '' : ' repeat'}${r.components ? ' comps=' + r.components.map(c => c.known + ':' + c.target).join(';') : ''}` :
    r.lvl === 'phrase' ? `${r.role === 'build' ? '' : r.role + ' '}tiles=${(r.tiles || []).map(t => String(t[0]).replace(/^S0*/, '') + ':' + String(t[1]).trim()).join('|')}` : '',
    r.clip ? 'CLIP=' + r.clip : ''].join('\t').replace(/\t+$/, ''))
  add({ lvl: 'seed', seed: s.seed_number, known: s.known_text, target: s.target_text, clip: clip.get(s.seed_id) })
  const legos = [...s.legos].sort((a, b) => a.lego_index - b.lego_index)
  for (const l of legos) {
    add({ lvl: 'lego', id: l.lego_id, seed: s.seed_number, type: l.type, is_new: l.is_new, known: l.known_text, target: l.target_text,
      components: l.components || undefined, clip: clip.get(l.lego_id) })
  }
  for (const l of legos) {
    for (const p of (l.basket_phrases || [])) {
      add({ lvl: 'phrase', id: p.id, seed: s.seed_number, lego: l.lego_id, role: p.phrase_role, known: p.known_text, target: p.target_text,
        tiles: (p.decomposition || []).map(t => [t.legoId, t.target]), clip: clip.get(p.id) })
    }
  }
}
for (const [name, rows] of out) fs.writeFileSync(path.join(outDir, name), rows.join('\n') + '\n')
console.log([...out].map(([n, r]) => `${n} ${r.length}`).join('\n'))
