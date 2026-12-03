#!/usr/bin/env node
'use strict'
// cs #306·AO seed 83 — Kai 3 Dec 11:28Z REPLACES the 11:21Z plan (no standalone "with that | dem"; that version never wrote):
// S0083L01 zustimmen stays first with its human-authored intro word for word; a NEW LEGO S0083L03 "I agree with that |
// ich stimme dem zu" teaches the split with dem, its intro walking the learner through the split this first time.
// Clash checks (live, 3 Dec): nothing teaches "I agree with that" / "ich stimme dem zu"; "I agree" prompts "ich stimme zu"
// (S0083L01B01, a different prompt); S0384L02 "to agree with it | dem zustimmen" uses the same dem. Seed 84's rows are covered.
// (11:21Z notes kept below for the record.)
// Clash checks run on the live route before building (s83-checks.txt): no LEGO is "dem"; the only "with that" prompt in the
// course (component S0384L02C01) already says dem; "that" alone prompts dass (S0047L02), so the known text is "with that",
// never a bare "that". S0083L01 zustimmen and its human-authored intro are not touched (no op names them).
// The seed-sentence row S0083L02U11 moves under L03 (LEGO follows the seed). Kai's clause 4: under seed 83 phrases carry
// BOTH forms, split (stimme dem zu) and joined (dem zustimmen). Files only, no DB.
//   node s83-build.cjs <seeds-route.json> [s83-donors.dry.json] → s83-ops.json, s83-audio-plan.json, s83-apply-body.json, .work/s83/patched-seeds.json
const fs = require('fs'); const path = require('path')
const C = 'deu_for_eng'
const S = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const donors = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8').replace(/^[^{]*/, '')) : null
const SRC = 'cs #306 seed 83 split LEGO ich stimme dem zu (Kai 3 Dec 11:28Z)'
const INTRO = "Now you'll hear that word split into two pieces: the first piece stays near the start, and the small last piece jumps to the very end of the sentence. The German for: 'I agree with that', is: <break time=\"300ms\"/> <break time=\"10ms\"/>"
const MOVE = ['S0083L02U11', 'S0083L03U01']
const NEW_ROWS = [ // 5 of 10 rows carry the whole LEGO (B01, U01 seed row, U05, U06, U07)
  ['S0083L03B01', 'build', 'I agree with that', 'Ich stimme dem zu'],
  ['S0083L03B02', 'build', "I don't agree with that", 'Ich stimme dem nicht zu'],
  ['S0083L03B03', 'build', 'do you agree with that?', 'Stimmst du dem zu?'],
  ['S0083L03U02', 'use', 'he agrees with that', 'Er stimmt dem zu'],
  ['S0083L03U03', 'use', 'I want to agree with that', 'Ich will dem zustimmen'],
  ['S0083L03U04', 'use', 'I can agree with that', 'Ich kann dem zustimmen'],
  ['S0083L03U05', 'use', 'I agree with that, and I want to help you', 'Ich stimme dem zu, und ich will dir helfen'],
  ['S0083L03U06', 'use', 'I think I agree with that', 'Ich denke, ich stimme dem zu'],
  ['S0083L03U07', 'use', 'I agree with that, but not today', 'Ich stimme dem zu, aber nicht heute'],
]
const live = new Map(); const legos = new Map()
for (const s of S.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, l); for (const p of l.basket_phrases || []) live.set(p.id.split(':')[1], { p, l }) }
if (legos.has('S0083L03')) throw new Error('S0083L03 already exists')
let next = 0; const pos = () => { next += next === 3 ? 2 : 1; return next } // builds 1-3, the moved seed row 4, uses 5+
const ops = [{ op: 'lego.insert', row: { seed_number: 83, lego_index: 3, known_text: 'I agree with that', target_text: 'ich stimme dem zu', type: 'M', is_new: true, components: [{ known: 'I', target: 'ich' }, { known: 'agree', target: 'stimme zu' }, { known: 'with that', target: 'dem' }], status: 'draft' } }]
const D = live.get(MOVE[0]); if (!D) throw new Error(MOVE[0] + ' not live')
ops.push({ op: 'phrase.delete', phrase_id: `${C}:${MOVE[0]}`, expect: { known_text: D.p.known_text, target_text: D.p.target_text } })
if (donors) {
  const u = (donors.undo_ops || []).find((o) => o.op === 'phrase.insert' && o.row.id === `${C}:${MOVE[0]}`); if (!u) throw new Error('no donor row')
  ops.push({ op: 'phrase.insert', row: { ...u.row, id: `${C}:${MOVE[1]}`, lego_index: 3, lego_id: null, position: 4, last_edit_event_id: null, metadata: { ...(u.row.metadata || {}), moved_from: MOVE[0], moved_by: SRC } } })
}
const plan = []
for (const [id, role, k, t] of NEW_ROWS) {
  ops.push({ op: 'phrase.insert', row: { id: `${C}:${id}`, course_code: C, seed_number: 83, lego_index: 3, phrase_role: role, position: pos(), known_text: k, target_text: t, introduce: true, status: 'draft', connected_lego_ids: [], lego_position: 'middle', word_count: t.length, lego_count: 1, metadata: { format: 'build_use', source: SRC } } })
  plan.push({ id, phrase_id: `${C}:${id}`, action: 'R', after: { known: k, target: t }, clips_needed: ['known', 'target1', 'target2'] })
}
const W = (f, o) => fs.writeFileSync(path.join(__dirname, f), JSON.stringify(o, null, 1))
W('s83-ops.json', ops)
W('s83-audio-plan.json', { rows: plan, new_legos: [{ lego_id: 'S0083L03', known: 'I agree with that', target: 'ich stimme dem zu', intro: INTRO, clips_needed: ['known', 'target1', 'target2', 'presentation'], rows: [] }] })
W('s83-apply-body.json', { ops, apply: true, reason: 'cs #306·AO seed 83: new LEGO S0083L03 I agree with that | ich stimme dem zu (split with dem) + seed row moved under it (Kai 3 Dec 11:28Z)' })
// patched snapshot for the committed scanner
const s83 = S.seeds.find((s) => s.seed_number === 83)
const L3 = { lego_id: 'S0083L03', lego_index: 3, known_text: 'I agree with that', target_text: 'ich stimme dem zu', type: 'M', is_new: true, basket_phrases: [] }
s83.legos.push(L3); D.l.basket_phrases = D.l.basket_phrases.filter((p) => p !== D.p); L3.basket_phrases.push({ ...D.p, id: `${C}:${MOVE[1]}` })
for (const [id, role, k, t] of NEW_ROWS) L3.basket_phrases.push({ id: `${C}:${id}`, phrase_role: role, position: 99, known_text: k, target_text: t })
fs.mkdirSync(path.join(__dirname, '.work/s83'), { recursive: true }); fs.writeFileSync(path.join(__dirname, '.work/s83/patched-seeds.json'), JSON.stringify(S))
console.log('ops', ops.length, donors ? '(complete)' : '(move needs donor row)', 'est chars', plan.reduce((a, e) => a + e.after.known.length + 2 * e.after.target.length, 0) + INTRO.length + 17 + 2 * 17)
