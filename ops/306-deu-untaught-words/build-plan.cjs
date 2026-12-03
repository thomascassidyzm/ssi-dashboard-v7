#!/usr/bin/env node
'use strict'
// cs #306·AO: turn plan.data.cjs + a LIVE snapshot of Popty's GET /api/production/deu_for_eng/seeds (fetched over HTTP;
// no database code anywhere in this folder) into
//   plan.json            every planned row: action, live before-text and clip ids, after-text, why
//   batch-<n>-ops.json   edit-batch ops (<100 each): phrase.update / phrase.delete, each with expect = live before-text
//   batch-<n>-undo.json  the inverse ops (update back with the old text and clip ids; delete undone by re-insert)
//   after.dump.json      the live dump with the plan applied — the committed scanner (tools/nightly-course-scan/analyse.cjs)
//                        is re-run on it unchanged to prove no new text reaches for an untaught word
// A planned row missing from the snapshot is reported MISSING and left out (held).
//   node build-plan.cjs <seeds.json> <outdir>
const fs = require('fs')
const path = require('path')
const PLAN = require('./plan.data.cjs')
const [snapF, outDir] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const S = JSON.parse(fs.readFileSync(snapF, 'utf8'))
const COURSE = 'deu_for_eng'
const rows = new Map()
for (const s of S.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) rows.set(p.id.split(':')[1], { p, l, s })

const plan = []; const ops = []; const undo = []; const missing = []
for (const [id, it] of Object.entries(PLAN)) {
  if (id === 'NEW_LEGOS') continue
  const r = rows.get(id)
  if (!r) { missing.push(id); continue }
  const p = r.p
  const before = { known: p.known_text, target: p.target_text, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }
  const expect = { known_text: p.known_text, target_text: p.target_text }
  const e = { id, phrase_id: p.id, lego: r.l.lego_id, lego_target: r.l.target_text, role: p.phrase_role, action: it.a, why: it.why, before }
  if (it.a === 'R' || it.a === 'T') {
    const known = it.a === 'R' ? it.k : p.known_text
    const set = { known_text: known, target_text: it.t, target1_audio_id: null, target2_audio_id: null }
    if (known !== p.known_text) set.known_audio_id = null
    e.after = { known, target: it.t }
    e.clips_needed = ['target1', 'target2'].concat(known !== p.known_text ? ['known'] : [])
    ops.push({ op: 'phrase.update', phrase_id: p.id, set, expect })
    undo.push({ op: 'phrase.update', phrase_id: p.id, set: { known_text: p.known_text, target_text: p.target_text, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }, expect: { known_text: known, target_text: it.t } })
  } else if (it.a === 'D') {
    ops.push({ op: 'phrase.delete', phrase_id: p.id, expect })
    const row = { ...p }; for (const k of ['decomposition', 'display_tiling', 'connected_lego_ids']) delete row[k]
    undo.push({ op: 'phrase.insert', row })
  }
  plan.push(e)
}
// Kai 3 Dec 10:14Z: new LEGOs at the earliest seed carrying the word (L27) — insert, then its basket; clips come later
const legoOps = []; const legoUndo = []; const newLegos = []
for (const nl of PLAN.NEW_LEGOS || []) {
  const s = S.seeds.find((x) => x.seed_number === nl.seed)
  if (!s || (s.legos || []).some((l) => l.lego_index === nl.lego_index)) { missing.push(`S${nl.seed} lego_index ${nl.lego_index} taken or seed missing`); continue }
  const lid = `S${String(nl.seed).padStart(4, '0')}L${String(nl.lego_index).padStart(2, '0')}`
  legoOps.push({ op: 'lego.insert', row: { seed_number: nl.seed, lego_index: nl.lego_index, known_text: nl.known, target_text: nl.target, type: 'A', is_new: true, components: null, status: 'draft' } })
  const n = { B: 0, U: 0 }; const rowsOut = []
  for (const [role, known, target] of nl.rows) {
    const L = role === 'build' ? 'B' : 'U'; n[L]++
    const pos = role === 'build' ? n.B : 7 + n.U
    const rid = `${COURSE}:${lid}${L}${String(n[L]).padStart(2, '0')}`
    const row = { id: rid, course_code: COURSE, seed_number: nl.seed, lego_index: nl.lego_index, phrase_role: role, position: pos, known_text: known, target_text: target,
      introduce: true, status: 'draft', connected_lego_ids: [], lego_position: 'middle', word_count: target.length, lego_count: 1, metadata: { format: 'build_use', source: 'cs #306 L27 at earliest seed (Kai 3 Dec 10:14Z)' } }
    legoOps.push({ op: 'phrase.insert', row }); rowsOut.push({ id: rid, role, known, target, clips_needed: ['known', 'target1', 'target2'] })
    legoUndo.push({ op: 'phrase.delete', phrase_id: rid, expect: { known_text: known, target_text: target } })
  }
  legoUndo.push({ op: 'lego.delete', lego_id: lid })
  newLegos.push({ lego_id: lid, seed: nl.seed, known: nl.known, target: nl.target, intro: nl.intro, clips_needed: ['known', 'target1', 'target2', 'presentation'], rows: rowsOut })
}
const N = 90
const batches = []
for (let i = 0; i < ops.length; i += N) batches.push(ops.slice(i, i + N))
if (legoOps.length) batches.push(legoOps)
batches.forEach((b, i) => {
  fs.writeFileSync(path.join(outDir, `batch-${i + 1}-ops.json`), JSON.stringify(b, null, 1))
  const ids = new Set(b.map((o) => o.phrase_id))
  fs.writeFileSync(path.join(outDir, `batch-${i + 1}-undo.json`), JSON.stringify(b === legoOps ? legoUndo : undo.filter((o) => ids.has(o.phrase_id || o.row?.id)), null, 1))
})
fs.writeFileSync(path.join(outDir, 'plan.json'), JSON.stringify({ course: COURSE, snapshot: path.basename(snapF), built: new Date().toISOString(), missing, rows: plan, new_legos: newLegos }, null, 1))

// the scanner's dump shape, with the plan applied
const byId = new Map(plan.map((e) => [e.phrase_id, e]))
for (const s of S.seeds) for (const l of s.legos || []) {
  l.basket_phrases = (l.basket_phrases || []).filter((p) => byId.get(p.id)?.action !== 'D')
  for (const p of l.basket_phrases) { const e = byId.get(p.id); if (e?.after) { p.known_text = e.after.known; p.target_text = e.after.target } }
}
for (const nl of newLegos) {
  const s = S.seeds.find((x) => x.seed_number === nl.seed)
  s.legos.push({ lego_id: nl.lego_id, lego_index: +nl.lego_id.slice(6), is_new: true, type: 'A', known_text: nl.known, target_text: nl.target, components: null,
    basket_phrases: nl.rows.map((r, i) => ({ id: r.id, position: i + 1, phrase_role: r.role, known_text: r.known, target_text: r.target })) })
}
const tmp = path.join(outDir, 'after.seeds.json'); fs.writeFileSync(tmp, JSON.stringify(S))
require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'live-dump.cjs'), tmp, path.join(outDir, 'after.dump.json')], { stdio: 'inherit' })
fs.unlinkSync(tmp)
const c = (a) => plan.filter((e) => e.action === a).length
const chars = plan.reduce((n, e) => n + (e.after ? e.after.target.length * 2 + (e.clips_needed.includes('known') ? e.after.known.length : 0) : 0), 0)
console.log(`new LEGOs ${newLegos.map((l) => l.lego_id + ' ' + l.rows.length + ' rows').join(', ')} | plan: reword ${c('R')} target-only ${c('T')} delete ${c('D')} hold ${c('H')} missing ${missing.length} | ops ${ops.length} in ${batches.length} batch(es) | TTS upper bound ${chars} chars`)
