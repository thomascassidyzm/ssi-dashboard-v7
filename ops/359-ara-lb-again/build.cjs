#!/usr/bin/env node
// cs #359·AQ: ara_lb_for_eng "again"/تاني plan (cs #314, d/0a5cf499; Kai YES 7 Dec 11:30Z, all 8 families as recommended,
// F8 option A = no أنا LEGO). Pure: reads plan.json + the live pre-check dump (argv[2], script-view rows) and writes
// batches/NN-<what>.json for Popty's signed edit-batch door. Every op carries expect = the plan's copy text, so a drifted
// row aborts its batch (it is then HELD, never forced). A row whose live text already differs from the plan is HELD here.
// One deviation from the plan, by F6's own rule ("deleted where the stripped form already exists"): S0168L02U05's
// planned reword "I'll come | رح أجي" is byte-identical to S0168L02B02 in the same basket, so it is DELETED.
const fs = require('fs'), path = require('path')
const C = 'ara_lb_for_eng', D = __dirname
const plan = require('./plan.json'), live = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).ph
const ROMAN = fs.existsSync(path.join(D, 'roman.json')) ? require('./roman.json') : {}
const DUP_TO_DELETE = new Set(['S0168L02U05'])
const held = [], batches = {}
const add = (k, op) => (batches[k] = batches[k] || []).push(op)
const SRC = 'cs #359·AQ ara_lb again/تاني plan (cs #314, Kai YES 7 Dec 11:30Z)'
for (const r of plan.rows) {
  const id = `${C}:${r.pid}`, p = live[id]
  if (!p || p.known_text !== r.known || p.target_text !== r.target) { held.push({ pid: r.pid, why: p ? 'live text differs from plan copy' : 'row missing live', live: p && [p.known_text, p.target_text] }); continue }
  const expect = { known_text: r.known, target_text: r.target }
  if (r.act.startsWith('REHOME')) continue // F1 batch below
  if (r.act === 'KEEP') continue
  if (r.act === 'DELETE' || DUP_TO_DELETE.has(r.pid)) { add(`del-${r.fam}`, { op: 'phrase.delete', phrase_id: id, expect }); continue }
  const set = {}
  if (r.nk && r.nk !== r.known) set.known_text = r.nk
  if (r.nt && r.nt !== r.target) set.target_text = r.nt
  // Romanisation follows the Arabic (ROMAN_STALE guard): roman.json = the row's old roman with the dropped words' roman removed
  // (token-aligned; taani -> taanye where تاني -> تانية, the course's own spelling at S0152L03); 5 punctuation rows by hand.
  if (set.target_text) { const rm = ROMAN[id]; if (!rm || rm.old_target !== r.target) { held.push({ pid: r.pid, why: 'no romanisation for new target' }); continue } set.target_text_roman = rm.new }
  if (!Object.keys(set).length) { held.push({ pid: r.pid, why: 'no change in plan row' }); continue }
  add(`upd-${r.fam}`, { op: 'phrase.update', phrase_id: id, set, expect })
}
// F1: new A-LEGO S0490L04 again | تاني, then the three seed-490 rows move under it (delete + insert, text and clips unchanged).
// Rows match the course's own shape (every ara_lb row and LEGO is status "draft"; read from a rolled-back dry run's undo rows).
// argv[3] (optional) = that dry-run answer: the rehomed phrases are copied from their full undo rows, only id/lego_index/position change.
const undoRows = {}
if (process.argv[3]) for (const u of JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).undo_ops || []) if (u.op === 'phrase.insert') undoRows[u.row.id] = u.row
const f1 = [{ op: 'lego.insert', row: { seed_number: 490, lego_index: 4, type: 'A', known_text: 'again', target_text: 'تاني', is_new: true, status: 'draft', components: [], target_text_roman: 'taani' } }]
const moves = [['S0490L01B03', 'S0490L04B01', 'build', 1], ['S0490L03B02', 'S0490L04B02', 'build', 2], ['S0490L03U01', 'S0490L04U01', 'use', 3]]
for (const [from, to, role, pos] of moves) {
  const p = live[`${C}:${from}`], r = plan.rows.find((x) => x.pid === from)
  if (!p || p.known_text !== r.known || p.target_text !== r.target) { held.push({ pid: from, why: 'F1 rehome source drifted' }); continue }
  f1.push({ op: 'phrase.delete', phrase_id: `${C}:${from}`, expect: { known_text: r.known, target_text: r.target } })
  const full = undoRows[`${C}:${from}`]
  if (full) { const row = { ...full, id: `${C}:${to}`, lego_index: 4, position: pos, lego_position: 'end' /* تاني ends all three */, metadata: { ...(full.metadata || {}), source: `${SRC}: rehomed from ${from}` } }
    for (const k of ['created_at', 'qa_checked', 'release_batch', 'hand_lock_overrides', 'display_tiling', 'display_tiling_version']) delete row[k]
    f1.push({ op: 'phrase.insert', row }); continue }
  f1.push({ op: 'phrase.insert', row: { id: `${C}:${to}`, course_code: C, seed_number: 490, lego_index: 4, position: pos,
    known_text: p.known_text, target_text: p.target_text, phrase_role: role, status: 'released', introduce: p.introduce !== false,
    metadata: { format: 'build_use', source: `${SRC}: rehomed from ${from}` }, connected_lego_ids: [], lego_position: 'middle',
    word_count: p.word_count, lego_count: p.lego_count,
    known_audio_id: p.known_audio_uuid, target1_audio_id: p.target1_audio_uuid, target2_audio_id: p.target2_audio_uuid } })
}
const out = path.join(D, 'batches'); fs.mkdirSync(out, { recursive: true })
let n = 0; const write = (name, ops) => { n++; fs.writeFileSync(path.join(out, `${String(n).padStart(2, '0')}-${name}.json`), JSON.stringify({ ops, previewTiles: true }, null, 1)) }
write('F1-lego-S0490L04', f1)
for (const k of Object.keys(batches).sort()) { const ops = batches[k]; for (let i = 0; i < ops.length; i += 100) write(`${k}-${i / 100 + 1}`, ops.slice(i, i + 100)) }
fs.writeFileSync(path.join(D, 'held-precheck.json'), JSON.stringify(held, null, 1))
console.log({ held: held.length, batches: Object.fromEntries(Object.entries(batches).map(([k, v]) => [k, v.length])), f1: f1.length })
