#!/usr/bin/env node
'use strict'
// cs #399 step 3 planner: after the text changeset is applied, which target slots of the changed rows are silent, and how
// each gets a clip — FREE first, paid last. Reads files only (no DB, renders nothing, writes no pointer):
//   <after.json>   Popty GET /api/production/hye_for_eng/seeds?status=all, fetched AFTER the apply (live state)
//   fold/change-rows.jsonl (old text, new text, old clip ids per row)  +  the slot-text census json (what old clips say)
// Output (in <outDir>):
//   relink.json   link-clip request bodies, fill-only: a silent slot whose OLD clip already speaks the NEW text (#268·AL:
//                 a text edit nulls the link even when the words a clip says did not change) — POST /api/production/hye_for_eng/link-clip
//   seeds.tsv     seed slots still silent after relink: seed_number, role, text  (rendered with tools/audio/render.cjs + link-clip)
//   slots.json    LEGO and phrase slots still silent, in ops/silent-fill-694/fill.cjs's format, PRIORITY ORDER: new LEGOs first,
//                 then build/use phrases by seed number. Repeat (is_new=false) LEGO rows and component rows are never played
//                 (plan-first-render.cjs's rule) and are left out.
//   cost.json     characters per level if every listed slot rendered (an upper bound: the route is library-first)
// Usage: node slot-plan.cjs <after.json> <change-rows.jsonl> <slots-census.json> <outDir>
const fs = require('fs'); const path = require('path')
const [afterFile, rowsFile, censusFile, outDir] = process.argv.slice(2)
const { normalizeForDb } = require(path.join(__dirname, '../../services/shared/text-normalize.cjs'))
const doorSame = (a, b) => normalizeForDb(String(a || '')) === normalizeForDb(String(b || ''))
const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[։՞՜՛՝,.!?«»"“”:;()]/g, ' ').replace(/\s+/g, ' ').trim()
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8')).seeds
const live = new Map()
for (const s of after) {
  live.set(s.seed_id, { level: 'seed', seed: s.seed_number, row: s })
  for (const l of s.legos) {
    live.set(l.lego_id, { level: 'lego', seed: s.seed_number, row: l })
    for (const p of l.basket_phrases || []) live.set(p.id, { level: 'phrase', seed: s.seed_number, row: p })
  }
}
const census = new Map()
for (const it of JSON.parse(fs.readFileSync(censusFile, 'utf8')).items || []) census.set(it.key, it)
const rows = fs.readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const links = []; const seeds = []; const slots = []; const cost = { seed: 0, lego: 0, phrase: 0 }; const notLive = []
for (const r of rows) {
  const L = live.get(r.id)
  if (!L) { notLive.push(r.id); continue }
  const row = L.row
  if (norm(row.target_text) !== norm(r.new)) { notLive.push(r.id + ' (live text differs from plan: held as drift)'); continue }
  if (r.level === 'lego' && row.is_new === false) continue
  if (r.level === 'phrase' && row.phrase_role === 'component') continue
  for (const [role, col] of [['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']]) {
    if (row[col]) continue // already filled
    const oldId = r.clips && r.clips[role === 'target1' ? 't1' : 't2']
    const c = census.get(r.id)
    const oldSays = c ? (role === 'target1' ? c.t1_text : c.t2_text) ?? r.old : r.old
    const ref = r.level === 'seed' ? { seedNumber: L.seed } : r.level === 'lego' ? { legoId: r.id } : { phraseId: r.id }
    // the door's own comparison (link-clip.cjs): punctuation counts, so a clip lacking the new comma is NOT free
    if (oldId && doorSame(oldSays, row.target_text)) { links.push({ ...ref, role, audioId: oldId }); continue }
    cost[r.level] += String(row.target_text).length
    if (r.level === 'seed') seeds.push([L.seed, role, row.target_text].join('\t'))
    else slots.push({ course: 'hye_for_eng', phraseId: r.level === 'lego' ? row.id : r.id, row: r.id, lego: r.level === 'lego' ? r.id : row.lego_id, seed: L.seed,
      type: r.level === 'lego' ? 'lego_debut' : row.phrase_role, role, text: row.target_text, held_text_fix: [], lego_fix_pending: [] })
  }
}
slots.sort((a, b) => (a.type === 'lego_debut' ? 0 : 1) - (b.type === 'lego_debut' ? 0 : 1) || a.seed - b.seed || a.row.localeCompare(b.row) || a.role.localeCompare(b.role))
fs.mkdirSync(path.join(outDir, 'live'), { recursive: true })
const chunks = []; for (let i = 0; i < links.length; i += 400) chunks.push({ links: links.slice(i, i + 400) })
fs.writeFileSync(path.join(outDir, 'relink.json'), JSON.stringify(chunks))
fs.writeFileSync(path.join(outDir, 'seeds.tsv'), seeds.join('\n') + (seeds.length ? '\n' : ''))
fs.writeFileSync(path.join(outDir, 'live', 'slots.json'), JSON.stringify(slots, null, 0))
fs.writeFileSync(path.join(outDir, 'cost.json'), JSON.stringify({ cost, notLive }, null, 1))
console.log(JSON.stringify({ relink: links.length, seedSlots: seeds.length, legoPhraseSlots: slots.length, chars: cost, notLive: notLive.length }))
