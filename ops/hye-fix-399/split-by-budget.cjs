#!/usr/bin/env node
'use strict'
// cs #399: MAKE BEFORE BREAK across a character cap. A target_text edit nulls the row's target1/target2 links (#268·AL), so a
// phrase whose new text we cannot voice tonight would go SILENT for learners. This splits the folded changeset into
//   tonight  — every seed and LEGO op; component phrases and repeat rows (never played); phrases whose OLD clips already speak
//              the NEW text (free relink); then played phrases in seed order while the running render estimate stays under
//              the budget (2 voices x new text length; an upper bound, the render route is library-first)
//   held     — the remaining played-phrase ops: their text stays as it is, and keeps its clips, until a spend is approved.
// Files only: no DB, no render.  node split-by-budget.cjs <changeset> <change-rows.jsonl> <census.json> <budgetChars>
const fs = require('fs'); const path = require('path')
const cs = require(path.join(__dirname, '../../services/shared/changeset.cjs'))
// optional 5th/6th args name the two outputs (default tonight / held), so a later night can split the held file again
const [file, rowsFile, censusFile, budgetArg, outPart = 'hye-399-tonight', outRest = 'hye-399-held-phrases'] = process.argv.slice(2)
const budget = Number(budgetArg)
const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[։՞՜՛՝,.!?«»"“”:;()]/g, ' ').replace(/\s+/g, ' ').trim()
const { header, ops } = cs.read(file)
const rows = new Map(fs.readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return [r.id, r] }))
const census = new Map((JSON.parse(fs.readFileSync(censusFile, 'utf8')).items || []).map((it) => [it.key, it]))
const snapRole = new Map() // phrase id -> role, from the snapshot the fold read
// changeset.write re-stamps computed_from on derived files, so fall back to the fold's snapshot
const snapName = /^Popty API answer /.test(header.computed_from) ? header.computed_from.replace(/^Popty API answer /, '') : 'seeds-2026-12-01T1752Z.json'
const snap = JSON.parse(fs.readFileSync(path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/hye-fix-399/', snapName), 'utf8')).seeds
for (const s of snap) for (const l of s.legos) for (const p of l.basket_phrases || []) snapRole.set(p.id, p.phrase_role)
const cost = (r) => {
  let n = 0
  for (const k of ['t1', 't2']) {
    const c = census.get(r.id); const says = c ? (k === 't1' ? c.t1_text : c.t2_text) ?? r.old : r.old
    if (!(r.clips && r.clips[k] && norm(says) === norm(r.new))) n += String(r.new).length
  }
  return n
}
let spent = 0; const tonight = []; const held = []; const tally = { seed: 0, lego: 0, phrase_free: 0, phrase_unplayed: 0, phrase_paid: 0, phrase_held: 0 }
const phrases = []
for (const o of ops) {
  if (o.op !== 'phrase.update') { tonight.push(o); const r = rows.get(o.lego_id || `S${String(o.seed_number).padStart(4, '0')}`); spent += r && (o.op === 'seed.update' || r.level === 'lego') ? cost(r) : 0; tally[o.op.split('.')[0]]++; continue }
  phrases.push(o)
}
// LEGO cost counts only new (played) LEGOs: the planner skips repeats, so subtract repeat LEGO cost back out
// only when this changeset carries the LEGO ops (a phrase-only file never added them)
const legoOps = new Set(ops.filter((o) => o.op === 'lego.update').map((o) => o.lego_id))
for (const s of snap) for (const l of s.legos) if (l.is_new === false && legoOps.has(l.lego_id) && rows.has(l.lego_id)) spent -= cost(rows.get(l.lego_id))
const seedOf = (o) => Number(o.phrase_id.split(':S')[1].slice(0, 4))
phrases.sort((a, b) => seedOf(a) - seedOf(b) || a.phrase_id.localeCompare(b.phrase_id))
for (const o of phrases) {
  const r = rows.get(o.phrase_id)
  if (snapRole.get(o.phrase_id) === 'component') { tonight.push(o); tally.phrase_unplayed++; continue }
  const c = cost(r)
  if (c === 0) { tonight.push(o); tally.phrase_free++; continue }
  if (spent + c <= budget) { tonight.push(o); spent += c; tally.phrase_paid++; continue }
  held.push(o); tally.phrase_held++
}
// keep the door's order: phrases, then LEGOs, then seeds
const rank = (o) => (o.op === 'phrase.update' ? 0 : o.op === 'lego.update' ? 1 : 2)
tonight.sort((a, b) => rank(a) - rank(b))
const dir = path.dirname(file)
cs.write(path.join(dir, outPart + '.changeset.jsonl'), { ...header, id: header.id.replace(/-held$/, '') + '-' + outPart.replace(/^hye-399-/, ''), why: header.why + `; tonight's part: audio estimate ${spent} chars <= ${budget}` }, tonight)
cs.write(path.join(dir, outRest + '.changeset.jsonl'), { ...header, id: header.id.replace(/-held$/, '') + '-' + outRest.replace(/^hye-399-/, ''), why: header.why + '; HELD phrase ops: applied only once their audio spend is approved (make-before-break)' }, held)
console.log(JSON.stringify({ budget, estimate: spent, tally, heldChars: held.reduce((n, o) => n + cost(rows.get(o.phrase_id)), 0) }))
