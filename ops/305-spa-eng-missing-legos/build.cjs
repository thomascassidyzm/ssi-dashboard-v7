#!/usr/bin/env node
'use strict'
// cs #305·AO: turn plan.json into Popty edit-batch bodies. PURE: no network, no database.
//   node build.cjs needs; node build.cjs rows -> rows.batch.json (LEGO + phrase rows, plus links to EXISTING clips only; nothing rendered yet)
//   node build.cjs needs           -> needs.json        (clips to link from existing rows, and texts to render)
//   node build.cjs links <renders.json> -> links.batch.json (audio.link for the freshly rendered clips: rows existed first)
const fs = require('fs'), path = require('path')
const D = __dirname, P = JSON.parse(fs.readFileSync(path.join(D, 'plan.json'), 'utf8'))
const IDX = JSON.parse(fs.readFileSync(path.join(D, 'clip-index.json'), 'utf8')) // "known | target" -> [[id,k,t1,t2]] read from Popty script-view
const C = P.course
const pad = (n) => String(n).padStart(2, '0')
const rowsOf = (l) => { let b = 0, u = 0; return l.rows.map(([r, k, t, tag], i) => ({ id: `${C}:${l.lego_id}${r}${pad(r === 'B' ? ++b : ++u)}`, role: r === 'B' ? 'build' : 'use', known: k, target: t, bare: tag === 'lego', position: i + 1 })) }
const legoClipIds = (l) => {
  if (l.lego_clips.startsWith('link:')) return l.lego_clips.slice(5).split(',')
  const hit = IDX[`${l.known} | ${l.target}`] || []
  const deb = hit.find((h) => h[0] === `${l.lego_clips}:lego_debut`)
  if (!deb) throw new Error(`no debut clips for ${l.lego_clips}`)
  return deb.slice(1)
}
const cmd = process.argv[2]
if (cmd === 'rows') {
  // One batch per LEGO (the edit door takes <= 100 ops): the LEGO op, its rows, and every link to an EXISTING clip
  // for that LEGO and its rows (0 chars), so an activated LEGO never debuts on stale clips. Nothing is rendered yet.
  const N = JSON.parse(fs.readFileSync(path.join(D, 'needs.json'), 'utf8'))
  for (const l of P.legos) {
    const ops = []
    if (l.mode === 'insert') ops.push({ op: 'lego.insert', row: { seed_number: l.seed, lego_index: l.idx, known_text: l.known, target_text: l.target, type: l.type, is_new: true, components: l.components || null, status: 'released' } })
    else ops.push({ op: 'lego.update', lego_id: l.lego_id, expect: l.expect, set: { known_text: l.known, target_text: l.target, type: l.type, components: l.components || null, is_new: true, status: 'released' } })
    const mine = rowsOf(l)
    for (const r of mine) ops.push({ op: 'phrase.insert', row: { id: r.id, course_code: C, seed_number: l.seed, lego_index: l.idx, position: r.position, known_text: r.known, target_text: r.target, phrase_role: r.role, status: 'released', introduce: true, metadata: { format: 'build_use', source: 'cs #305·AO L27 missing LEGO (Kai YES 3 Dec 10:04Z)', ...(r.bare ? { buildup: 'lego' } : {}) }, connected_lego_ids: [], lego_position: 'middle', word_count: r.target.length, lego_count: 1 } })
    const ids = new Set(mine.map((r) => r.id))
    for (const o of N.links) if ((o.target === 'lego' && o.lego_id === l.lego_id) || (o.target === 'phrase' && ids.has(o.phrase_id)))
      for (const s of ['known', 'target1', 'target2', 'presentation']) if (o[s]) ops.push({ op: 'audio.link', target: o.target, ...(o.target === 'lego' ? { lego_id: o.lego_id } : { phrase_id: o.phrase_id }), slot: s, audio_id: o[s], allow_text_mismatch: true })
    fs.writeFileSync(path.join(D, `rows-${l.lego_id}.batch.json`), JSON.stringify({ ops, reason: `cs #305·AO spa_for_eng card 2 (Kai YES 3 Dec 10:04Z): L27 missing LEGO ${l.lego_id} ${l.known} | ${l.target}` }, null, 1))
    console.log(`rows-${l.lego_id}.batch.json: ${ops.length} ops`)
  }
} else if (cmd === 'needs') {
  const links = [], renders = []
  for (const l of P.legos) {
    const [k, t1, t2] = legoClipIds(l)
    links.push({ target: 'lego', lego_id: l.lego_id, known: k, target1: t1, target2: t2 })
    if (l.intro.keep) { /* the draft LEGO already links this intro */ } else if (l.intro.link) links.push({ target: 'lego', lego_id: l.lego_id, presentation: l.intro.link })
    else renders.push({ key: `${l.lego_id}|presentation`, role: 'presentation', text: l.intro.render, lego: l.lego_id })
    for (const r of rowsOf(l)) {
      const hit = r.bare ? [[null, k, t1, t2]] : (IDX[`${r.known} | ${r.target}`] || [])
      if (hit.length && hit[0][1] && hit[0][2] && hit[0][3]) { links.push({ target: 'phrase', phrase_id: r.id, known: hit[0][1], target1: hit[0][2], target2: hit[0][3], from: hit[0][0] }); continue }
      renders.push({ key: `${r.id}|known`, role: 'known', text: r.known, phrase_id: r.id })
      renders.push({ key: `${r.id}|target1`, role: 'target1', text: r.target, knownText: r.known, phrase_id: r.id })
      renders.push({ key: `${r.id}|target2`, role: 'target2', text: r.target, knownText: r.known, phrase_id: r.id })
    }
  }
  fs.writeFileSync(path.join(D, 'needs.json'), JSON.stringify({ links, renders }, null, 1))
  console.log(`needs.json: ${links.length} link sets, ${renders.length} renders, ${renders.reduce((a, r) => a + r.text.length, 0)} chars before library hits`)
} else if (cmd === 'links') {
  const N = JSON.parse(fs.readFileSync(path.join(D, 'needs.json'), 'utf8'))
  const R = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) // key -> audio id
  const ops = [], missing = []
  const add = (o, slot, a) => ops.push({ op: 'audio.link', target: o.target, ...(o.target === 'lego' ? { lego_id: o.lego_id } : { phrase_id: o.phrase_id }), slot, audio_id: a, ...(o.target === 'lego' ? { allow_text_mismatch: true } : {}) })
  // (links to existing clips went in rows.batch.json)
  for (const r of N.renders) { const a = R[r.key]; if (!a) { missing.push(r.key); continue } add(r.lego ? { target: 'lego', lego_id: r.lego } : { target: 'phrase', phrase_id: r.phrase_id }, r.role, a) }
  fs.writeFileSync(path.join(D, 'links.batch.json'), JSON.stringify({ ops, reason: 'cs #305·AO: link clips for the 5 new spa_for_eng LEGOs and their rows' }, null, 1))
  console.log(`links.batch.json: ${ops.length} ops; missing ${missing.length}: ${missing.join(' ')}`)
} else { console.error('usage: build.cjs rows|needs|links <renders.json>'); process.exit(1) }
