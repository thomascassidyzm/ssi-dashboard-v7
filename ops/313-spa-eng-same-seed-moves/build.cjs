#!/usr/bin/env node
'use strict'
// cs #313: build the move batches. PURE: no network, no database.
// Input: donors.dry.json = the edit door's dry run of phrase.delete for every donor row (its undo_ops carry the full live row).
// Output: moves-S<seed>.batch.json per seed: phrase.delete (expect = the texts recorded by #305·AO) then phrase.insert of the
// same row (texts, role, audio ids, metadata, decomposition, frame mask) under the destination LEGO's new id. 0 chars.
const fs = require('fs'), path = require('path')
const D = __dirname, M = JSON.parse(fs.readFileSync(path.join(D, 'moves.json'), 'utf8'))
const dry = JSON.parse(fs.readFileSync(path.join(D, 'donors.dry.json'), 'utf8'))
const C = M.course
const full = Object.fromEntries(dry.undo_ops.map((o) => [o.row.id, o.row]))
const bySeed = {}
for (const [from, to, pos] of M.moves) {
  const r = full[`${C}:${from}`]; if (!r) throw new Error(`no live row for ${from}`)
  const m = to.match(/^S(\d{4})L(\d{2})([BU])\d{2}$/); const seed = +m[1], idx = +m[2]
  if (seed !== r.seed_number) throw new Error(`${from} -> ${to}: seed differs`)
  if ((m[3] === 'B') !== (r.phrase_role === 'build')) throw new Error(`${from} -> ${to}: role differs`)
  const row = { ...r, id: `${C}:${to}`, lego_index: idx, position: pos,
    metadata: { ...(r.metadata || {}), moved_from: from, moved_by: 'cs #313 same-seed move (Kai YES card 2, 3 Dec)' } }
  delete row.created_at
  const ops = (bySeed[seed] ||= [])
  ops.push({ op: 'phrase.delete', phrase_id: r.id, expect: { known_text: r.known_text, target_text: r.target_text, lego_index: r.lego_index } })
  ops.push({ op: 'phrase.insert', row })
}
for (const [seed, ops] of Object.entries(bySeed)) {
  const f = `moves-S${String(seed).padStart(4, '0')}.batch.json`
  fs.writeFileSync(path.join(D, f), JSON.stringify({ ops, reason: `${M.why}: seed ${seed}` }, null, 1))
  console.log(`${f}: ${ops.length} ops`)
}
