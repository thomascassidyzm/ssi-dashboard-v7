#!/usr/bin/env node
'use strict'
// cs #306·AO successor: Kai 3 Dec 10:20Z (reword over delete). The 9 rows batch 1 deleted come back as REWORDS (re-inserted from
// batch-1-undo.json with the new text, clip slots empty for the render pass); batch 2's 2 deletes (pulled before it ran) and the
// 11 rows the replan wrongly credited as taught (same spelling as a word in an earlier seed sentence, different word: plain
// "lernt" vs kennenlernen, preposition "aus" vs ausmachen, "kennen" vs kennenlernen) are reworded in place. Files only, no DB.
//   node replan2.cjs <live seeds-route.json>  → replan2-ops.json, replan2-undo.json, replan2-plan.json, .work/replan/patched-seeds.json
const fs = require('fs'); const path = require('path')
const S = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const undo1 = JSON.parse(fs.readFileSync(path.join(__dirname, 'batch-1-undo.json'), 'utf8'))
const rows = fs.readFileSync(path.join(__dirname, 'replan2.tsv'), 'utf8').trim().split('\n').map((l) => { const [id, kind, k, t] = l.split('\t'); return { id, kind, k, t } })
const live = new Map(); for (const s of S.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id, { p, l })
const ops = []; const undo = []; const plan = []
for (const r of rows) {
  const pid = 'deu_for_eng:' + r.id
  if (r.kind === 'restore') {
    if (live.has(pid)) throw new Error(pid + ' is live, expected deleted')
    const u = undo1.find((o) => o.op === 'phrase.insert' && o.row.id === pid); if (!u) throw new Error('no undo row ' + pid)
    const row = { ...u.row, known_text: r.k, target_text: r.t, known_audio_id: null, target1_audio_id: null, target2_audio_id: null, target1_duration_ms: null, target2_duration_ms: null, word_count: r.t.length, last_edit_event_id: null }
    ops.push({ op: 'phrase.insert', row }); undo.push({ op: 'phrase.delete', phrase_id: pid, expect: { known_text: r.k, target_text: r.t } })
    plan.push({ id: r.id, phrase_id: pid, action: 'R', restored: true, before: { known: u.row.known_text, target: u.row.target_text }, after: { known: r.k, target: r.t }, clips_needed: ['target1', 'target2', 'known'] })
    // patch the snapshot: put the row back in its basket
    for (const s of S.seeds) for (const l of s.legos || []) if (l.lego_id === r.id.slice(0, 8)) l.basket_phrases.push({ ...row, phrase_role: row.phrase_role })
  } else {
    const L = live.get(pid); if (!L) throw new Error(pid + ' not live'); const p = L.p
    const set = { known_text: r.k, target_text: r.t, target1_audio_id: null, target2_audio_id: null }
    if (r.k !== p.known_text) set.known_audio_id = null
    ops.push({ op: 'phrase.update', phrase_id: pid, set, expect: { known_text: p.known_text, target_text: p.target_text } })
    undo.push({ op: 'phrase.update', phrase_id: pid, set: { known_text: p.known_text, target_text: p.target_text, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }, expect: { known_text: r.k, target_text: r.t } })
    plan.push({ id: r.id, phrase_id: pid, action: 'R', before: { known: p.known_text, target: p.target_text, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }, after: { known: r.k, target: r.t }, clips_needed: ['target1', 'target2'].concat(r.k !== p.known_text ? ['known'] : []) })
    Object.assign(p, { known_text: r.k, target_text: r.t })
  }
}
const W = (f, o) => fs.writeFileSync(path.join(__dirname, f), JSON.stringify(o, null, 1))
W('replan2-ops.json', ops); W('replan2-undo.json', undo); W('replan2-plan.json', plan)
fs.writeFileSync(path.join(__dirname, '.work/replan/patched-seeds.json'), JSON.stringify(S))
console.log('ops', ops.length, 'inserts', ops.filter((o) => o.op === 'phrase.insert').length, 'updates', ops.filter((o) => o.op === 'phrase.update').length, 'est chars', plan.reduce((a, e) => a + e.clips_needed.reduce((b, c) => b + (c === 'known' ? e.after.known : e.after.target).length, 0), 0))
