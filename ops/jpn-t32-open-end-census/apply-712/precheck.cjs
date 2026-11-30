#!/usr/bin/env node
// cs #712: files-only live pre-check of the #696 rescan ops (seeds 451-668) against a LIVE read saved from Popty's
// GET http://localhost:3470/api/production/jpn_for_eng/seeds. No DB. Writes ops-<kind>.json (ready ops) + precheck.json.
//   node precheck.cjs <live.json>
// An op is HELD (never forced) when: the row is not live; its seed_number/lego_index/known_text/target_text differs from
// the 30 Nov `expect`; it is outside seeds 451-668; or (rewords/addend) its new English already exists verbatim elsewhere in
// the course with a different Japanese (a one-prompt-one-answer clash) on a row this job does not delete (deletes land first). Deletes are checked not to empty any LEGO.
// It also snapshots every touched row's audio slot ids (pre_audio) so the read-back can prove the Japanese slots survived.
'use strict'
const fs = require('fs'), path = require('path')
const SRC = path.join(__dirname, '..', 'rescan-451-668')
const live = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const P = new Map(), byLego = new Map(), knownTo = new Map()
for (const s of live.seeds) for (const l of s.legos) for (const p of l.basket_phrases) {
  P.set(p.id, p); const k = `${s.seed_number}:${l.lego_index}`; byLego.set(k, [...(byLego.get(k) || []), p.id])
  if (!knownTo.has(p.known_text)) knownTo.set(p.known_text, []); knownTo.get(p.known_text).push(p)
}
const out = { counts: {}, held: [], pre_audio: {}, lego_after_deletes: [] }
const all = {}
for (const kind of ['deletes', 'rewords', 'addend']) {
  const ops = JSON.parse(fs.readFileSync(path.join(SRC, `ops-${kind}.json`), 'utf8')); const ready = []
  for (const o of ops) {
    const p = P.get(o.phrase_id), e = o.expect, why = []
    if (e.seed_number < 451 || e.seed_number > 668) why.push('outside seeds 451-668')
    if (o.set && Object.keys(o.set).some((k) => k !== 'known_text')) why.push('op sets more than known_text')
    if (!p) why.push('row not live')
    else {
      for (const k of ['seed_number', 'lego_index', 'known_text', 'target_text']) if (p[k] !== e[k]) why.push(`live ${k} ${JSON.stringify(p[k])} ≠ expect ${JSON.stringify(e[k])}`)
      if (o.set) for (const q of knownTo.get(o.set.known_text) || []) if (q.id !== p.id && !(all.deletes || []).some((d) => d.phrase_id === q.id) && q.target_text !== p.target_text) why.push(`ZUT clash: "${o.set.known_text}" already prompts ${q.id} ${q.target_text}`)
      out.pre_audio[o.phrase_id] = { known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id }
    }
    if (why.length) out.held.push({ kind, phrase_id: o.phrase_id, english_expected: e.known_text, japanese_expected: e.target_text,
      live_now: p ? { known_text: p.known_text, target_text: p.target_text } : null, english_new: o.set ? o.set.known_text : null, reason: why.join('; ') })
    else ready.push(o)
  }
  all[kind] = ready
  out.counts[kind] = { in_rescan: ops.length, ready: ready.length, held: ops.length - ready.length }
  fs.writeFileSync(path.join(__dirname, `ops-${kind}.json`), JSON.stringify(ready, null, 1) + '\n')
}
const del = new Set(all.deletes.map((o) => o.phrase_id))
for (const [k, ids] of byLego) { const left = ids.filter((i) => !del.has(i)); if (left.length < ids.length) out.lego_after_deletes.push({ lego: k, before: ids.length, after: left.length }) }
out.legos_emptied = out.lego_after_deletes.filter((x) => x.after === 0).map((x) => x.lego)
fs.writeFileSync(path.join(__dirname, 'precheck.json'), JSON.stringify({ at: new Date().toISOString(), live: path.basename(process.argv[2]), ...out }, null, 1) + '\n')
console.log(JSON.stringify({ counts: out.counts, held: out.held.length, legos_emptied: out.legos_emptied }))
