#!/usr/bin/env node
'use strict'
// cs #306·AO seed 83 (Kai 3 Dec 11:21Z YES, if no clash): separate LEGO S0083L03 "with that | dem", covering seed 84's rows.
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
const SRC = 'cs #306 seed 83 dem LEGO (Kai 3 Dec 11:21Z)'
const INTRO = "The German for: 'with that', as in — 'I agree with what you said about your friend', is: <break time=\"300ms\"/> <break time=\"10ms\"/>"
const MOVE = ['S0083L02U11', 'S0083L03U01']
const NEW_ROWS = [
  ['S0083L03B01', 'build', 'with that', 'dem'],
  ['S0083L03B02', 'build', 'I agree with that', 'Ich stimme dem zu'],
  ['S0083L03B03', 'build', "I don't agree with that", 'Ich stimme dem nicht zu'],
  ['S0083L03U02', 'use', 'I want to agree with that', 'Ich will dem zustimmen'],
  ['S0083L03U03', 'use', 'do you agree with that?', 'Stimmst du dem zu?'],
  ['S0083L03U04', 'use', 'he agrees with that', 'Er stimmt dem zu'],
  ['S0083L03U05', 'use', 'I can agree with that', 'Ich kann dem zustimmen'],
]
const live = new Map(); const legos = new Map()
for (const s of S.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, l); for (const p of l.basket_phrases || []) live.set(p.id.split(':')[1], { p, l }) }
if (legos.has('S0083L03')) throw new Error('S0083L03 already exists')
let next = 0; const pos = () => { next += next === 3 ? 2 : 1; return next } // builds 1-3, the moved seed row 4, uses 5+
const ops = [{ op: 'lego.insert', row: { seed_number: 83, lego_index: 3, known_text: 'with that', target_text: 'dem', type: 'A', is_new: true, components: null, status: 'draft' } }]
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
W('s83-audio-plan.json', { rows: plan, new_legos: [{ lego_id: 'S0083L03', known: 'with that', target: 'dem', intro: INTRO, clips_needed: ['known', 'target1', 'target2', 'presentation'], rows: [] }] })
W('s83-apply-body.json', { ops, apply: true, reason: 'cs #306·AO seed 83: new LEGO S0083L03 with that | dem + seed row moved under it (Kai 3 Dec 11:21Z)' })
// patched snapshot for the committed scanner
const s83 = S.seeds.find((s) => s.seed_number === 83)
const L3 = { lego_id: 'S0083L03', lego_index: 3, known_text: 'with that', target_text: 'dem', type: 'A', is_new: true, basket_phrases: [] }
s83.legos.push(L3); D.l.basket_phrases = D.l.basket_phrases.filter((p) => p !== D.p); L3.basket_phrases.push({ ...D.p, id: `${C}:${MOVE[1]}` })
for (const [id, role, k, t] of NEW_ROWS) L3.basket_phrases.push({ id: `${C}:${id}`, phrase_role: role, position: 99, known_text: k, target_text: t })
fs.mkdirSync(path.join(__dirname, '.work/s83'), { recursive: true }); fs.writeFileSync(path.join(__dirname, '.work/s83/patched-seeds.json'), JSON.stringify(S))
console.log('ops', ops.length, donors ? '(complete)' : '(move needs donor row)', 'est chars', plan.reduce((a, e) => a + e.after.known.length + 2 * e.after.target.length, 0) + INTRO.length + 9 + 6)
