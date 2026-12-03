#!/usr/bin/env node
'use strict'
// cs #306·AO follow-up (Kai's assistant, 3 Dec, under Kai's standing rules "LEGO follows the seed sentence" + "untaught word ->
// LEGO at earliest seed"): the seed-sentence holds at seeds 98, 195, 657. Seed 525 is HELD: moving S0525L01U06 under L02
// would duplicate S0525L02U01 word for word (both are the seed sentence). Seed 83/84 (dem) is with Kai.
// Files only, no DB. Moves = phrase.delete + phrase.insert of the full donor row (Popty has no move op; pattern of
// ops/313-spa-eng-same-seed-moves), the full rows coming from the edit door's own delete dry run (fu-donors.dry.json).
//   node fu-build.cjs <live seeds-route.json> [fu-donors.dry.json]  → fu-ops.json, fu-plan.json, .work/seeds4/patched-seeds.json
const fs = require('fs'); const path = require('path')
const C = 'deu_for_eng'
const S = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const donors = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8').replace(/^[^{]*/, '')) : null
const BRK = ' <break time="300ms"/> <break time="10ms"/>'
const SRC = 'cs #306 seed-sentence follow-up (Kai rules 3 Dec: LEGO follows the seed; untaught word -> LEGO at earliest seed)'

const MOVES = [ // [from, to] — texts and clips unchanged
  ['S0098L02U11', 'S0098L03U01'],
  ['S0195L01U09', 'S0195L02U09'],
  ['S0657L02U01', 'S0657L03U01'],
]
const REWORDS = [ // [id, known, target] — the same-seed rows that used fühlt before S0657L03 teaches it
  ['S0657L01U01', 'do you all do it today?', 'macht ihr das heute?'],
  ['S0657L01B03', 'I also asked if you all try it', 'ich habe auch gefragt, ob ihr das versucht'],
]
const LEGO_UPDATES = [ // S0098L03 exists (built, clipped) but was never played (is_new=false, P25)
  { lego_id: 'S0098L03', expect: { target_text: 'etwas anderes' }, set: { is_new: true } },
]
const NEW_LEGOS = [{
  seed: 657, idx: 3, known: 'how do you all feel', target: 'wie fühlt ihr euch', type: 'M',
  components: [{ known: 'how', target: 'wie' }, { known: 'feel', target: 'fühlt' }, { known: 'you all', target: 'ihr' }, { known: 'yourselves', target: 'euch' }],
}]
const INTROS = { // presentation clips (rendered + linked by the audio pass)
  S0098L03: "The German for: 'something else', as in — 'I should consider playing something else', is:" + BRK,
  S0657L03: "The German for: 'how do you all feel', is:" + BRK,
}
const NEW_ROWS = [ // [id, role, known, target] — taught words only; S0657L03 rows 6/9 carry the whole LEGO
  ['S0098L03U02', 'use', 'I want to play something else', 'Ich will etwas anderes spielen'],
  ['S0098L03U03', 'use', 'we need something else today', 'Wir brauchen heute etwas anderes'],
  ['S0098L03U04', 'use', 'can you say something else?', 'Kannst du etwas anderes sagen?'],
  ['S0098L03U05', 'use', 'I want to do something else tomorrow', 'Ich will morgen etwas anderes machen'],
  ['S0657L03B01', 'build', 'how do you all feel', 'wie fühlt ihr euch'],
  ['S0657L03B02', 'build', 'how do you all feel today?', 'wie fühlt ihr euch heute?'],
  ['S0657L03B03', 'build', 'how do you all feel now?', 'wie fühlt ihr euch jetzt?'],
  ['S0657L03U02', 'use', 'I also asked how you all feel', 'ich habe auch gefragt, wie ihr euch fühlt'],
  ['S0657L03U03', 'use', 'she asked how you all feel today', 'sie hat gefragt, wie ihr euch heute fühlt'],
  ['S0657L03U04', 'use', 'how do you all feel after work?', 'wie fühlt ihr euch nach der Arbeit?'],
  ['S0657L03U05', 'use', 'he wants to know how you all feel', 'er will wissen, wie ihr euch fühlt'],
  ['S0657L03U06', 'use', 'how do you all feel at home?', 'wie fühlt ihr euch zu Hause?'],
]

const live = new Map(); const legos = new Map()
for (const s of S.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, { l, s }); for (const p of l.basket_phrases || []) live.set(p.id.split(':')[1], { p, l, s }) }
const ops = []; const plan = []
// positions: unique per (seed, lego_index, position) — every row placed here goes after the LEGO's current last position
const nextPos = new Map(); const pos = (id) => { const k = id.slice(0, 8); if (!nextPos.has(k)) { const L = legos.get(k); nextPos.set(k, Math.max(0, ...((L ? L.l.basket_phrases : []) || []).map((p) => p.position || 0))) } nextPos.set(k, nextPos.get(k) + 1); return nextPos.get(k) }
for (const u of LEGO_UPDATES) { ops.push({ op: 'lego.update', lego_id: u.lego_id, expect: u.expect, set: u.set }); plan.push({ kind: 'lego.update', ...u }) }
for (const n of NEW_LEGOS) {
  ops.push({ op: 'lego.insert', row: { seed_number: n.seed, lego_index: n.idx, known_text: n.known, target_text: n.target, type: n.type, is_new: true, components: n.components, status: 'draft' } })
  plan.push({ kind: 'lego.insert', lego_id: `S${String(n.seed).padStart(4, '0')}L${String(n.idx).padStart(2, '0')}`, known: n.known, target: n.target, clips_needed: ['known', 'target1', 'target2', 'presentation'] })
}
const pending = []
for (const [from, to] of MOVES) {
  const L = live.get(from); if (!L) throw new Error(from + ' not live')
  const expect = { known_text: L.p.known_text, target_text: L.p.target_text }
  ops.push({ op: 'phrase.delete', phrase_id: `${C}:${from}`, expect })
  if (donors) {
    const u = (donors.undo_ops || []).find((o) => o.op === 'phrase.insert' && o.row.id === `${C}:${from}`); if (!u) throw new Error('no donor row ' + from)
    const row = { ...u.row, id: `${C}:${to}`, lego_index: Number(to.slice(6, 8)), lego_id: null, position: pos(to), last_edit_event_id: null, metadata: { ...(u.row.metadata || {}), moved_from: from, moved_by: SRC } }
    if (to.includes('U')) row.phrase_role = 'use'
    ops.push({ op: 'phrase.insert', row })
  } else pending.push(to)
  plan.push({ kind: 'move', from, to, known: L.p.known_text, target: L.p.target_text })
}
for (const [id, k, t] of REWORDS) {
  const L = live.get(id); if (!L) throw new Error(id + ' not live')
  ops.push({ op: 'phrase.update', phrase_id: `${C}:${id}`, set: { known_text: k, target_text: t, known_audio_id: null, target1_audio_id: null, target2_audio_id: null }, expect: { known_text: L.p.known_text, target_text: L.p.target_text } })
  plan.push({ kind: 'reword', id, phrase_id: `${C}:${id}`, before: { known: L.p.known_text, target: L.p.target_text }, after: { known: k, target: t }, clips_needed: ['known', 'target1', 'target2'] })
}
for (const [id, role, k, t] of NEW_ROWS) {
  if (live.has(id)) throw new Error(id + ' already exists')
  const seed = Number(id.slice(1, 5)); const idx = Number(id.slice(6, 8))
  ops.push({ op: 'phrase.insert', row: { id: `${C}:${id}`, course_code: C, seed_number: seed, lego_index: idx, phrase_role: role, position: pos(id), known_text: k, target_text: t, introduce: true, status: 'draft', connected_lego_ids: [], lego_position: 'middle', word_count: t.length, lego_count: 1, metadata: { format: 'build_use', source: SRC } } })
  plan.push({ kind: 'insert', id, phrase_id: `${C}:${id}`, after: { known: k, target: t }, clips_needed: ['known', 'target1', 'target2'] })
}
const W = (f, o) => fs.writeFileSync(path.join(__dirname, f), JSON.stringify(o, null, 1))
W('fu-ops.json', ops); W('fu-plan.json', { rows: plan, intros: INTROS })
// patched snapshot for the committed scanner
for (const u of LEGO_UPDATES) Object.assign(legos.get(u.lego_id).l, u.set)
for (const n of NEW_LEGOS) { const s = S.seeds.find((x) => x.seed_number === n.seed); s.legos.push({ lego_id: `S${String(n.seed).padStart(4, '0')}L${String(n.idx).padStart(2, '0')}`, lego_index: n.idx, known_text: n.known, target_text: n.target, type: n.type, is_new: true, components: n.components, basket_phrases: [] }) }
const legoOf = (id) => S.seeds.flatMap((s) => s.legos || []).find((l) => l.lego_id === id.slice(0, 8))
for (const [from, to] of MOVES) { const L = live.get(from); L.l.basket_phrases = L.l.basket_phrases.filter((p) => p !== L.p); legoOf(to).basket_phrases.push({ ...L.p, id: `${C}:${to}`, phrase_role: to.includes('U') ? 'use' : L.p.phrase_role }) }
for (const [id, k, t] of REWORDS) Object.assign(live.get(id).p, { known_text: k, target_text: t })
for (const [id, role, k, t] of NEW_ROWS) legoOf(id).basket_phrases.push({ id: `${C}:${id}`, phrase_role: role, position: 99, known_text: k, target_text: t })
fs.mkdirSync(path.join(__dirname, '.work/seeds4'), { recursive: true })
fs.writeFileSync(path.join(__dirname, '.work/seeds4/patched-seeds.json'), JSON.stringify(S))
console.log('ops', ops.length, pending.length ? `(moves still need donor rows: ${pending.join(' ')})` : '(complete)', 'est chars',
  plan.reduce((a, e) => a + (e.clips_needed || []).filter((c) => c !== 'presentation').reduce((b, c) => b + (c === 'known' ? (e.after || e).known : (e.after || e).target).length, 0), 0) + Object.values(INTROS).reduce((a, s) => a + s.length, 0))
// the audio/readback shape apply.cjs reads (PLAN_FILE=fu-audio-plan.json PFX=fu-): rows with after + clips_needed, LEGOs with intro
W('fu-audio-plan.json', {
  rows: plan.filter((e) => e.after).map((e) => ({ id: e.id, phrase_id: e.phrase_id, action: 'R', after: e.after, clips_needed: e.clips_needed })),
  new_legos: [
    { lego_id: 'S0657L03', known: NEW_LEGOS[0].known, target: NEW_LEGOS[0].target, intro: INTROS.S0657L03, clips_needed: ['known', 'target1', 'target2', 'presentation'], rows: [] },
    { lego_id: 'S0098L03', known: 'something else', target: 'etwas anderes', intro: INTROS.S0098L03, clips_needed: ['presentation'], rows: [] },
  ],
})
W('fu-apply-body.json', { ops, apply: true, reason: 'cs #306·AO seed-sentence follow-up: S0098L03 played, S0195/S0657 moves, S0657L03 new LEGO (Kai standing rules 3 Dec)' })
