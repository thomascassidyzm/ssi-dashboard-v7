#!/usr/bin/env node
/**
 * cs #658·AR — turns this job's applied rows (cym_nv2_for_eng.plan.json, written by that.cjs) into the input files of
 * tools/audio/aran-clone-english-fill.cjs, which is then run UNCHANGED with ARAN_FILL_DIR pointing at this job's evidence dir.
 * Why: that tool's own phrase `plan` reads the whole running order and is refused by the bulk-read guard for a worker
 * (BULK_READ_ON_LIVE, r-2026-11-05); the rows this job emptied are already known from Popty's seeds route.
 * Pure file transform — no database, no network.
 *   plan.json      phrase + seed rows, one entry per exact English text (tool's planEntries shape)
 *   only-legos.json  entryKeys of the changed LEGO texts, for `render --legos --only` on the tool's own lego-plan.json
 */
const fs = require('fs'), path = require('path'), os = require('os')
const DIR = process.env.ARAN_FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/658-that-bo-fod-1208')
const COURSE = 'cym_nv2_for_eng'
const { rows } = JSON.parse(fs.readFileSync(path.join(__dirname, `${COURSE}.plan.json`), 'utf8'))
const key = (t) => `${COURSE}\u0000${t}`
const entries = new Map()
for (const r of rows) {
  if (r.kind === 'lego') continue
  const text = String(r.newKnown).trim()
  if (!entries.has(text)) entries.set(text, { courseCode: COURSE, text, chars: text.length, order: [r.seed_number || 0, 0, 0], slots: [] })
  entries.get(text).slots.push(r.kind === 'seed' ? { target: 'seed', seedNumber: r.seed_number } : { target: 'phrase', phraseId: r.id })
}
const plan = { entries: [...entries.values()].sort((a, b) => a.order[0] - b.order[0]), skipped: {}, source: 'cs #658·AR fill-plan.cjs' }
fs.mkdirSync(DIR, { recursive: true })
fs.writeFileSync(path.join(DIR, 'plan.json'), JSON.stringify(plan))
const legoKeys = [...new Set(rows.filter((r) => r.kind === 'lego').map((r) => key(String(r.newKnown).trim())))]
fs.writeFileSync(path.join(DIR, 'only-legos.json'), JSON.stringify(legoKeys))
console.log(JSON.stringify({ dir: DIR, entries: plan.entries.length, slots: plan.entries.reduce((n, e) => n + e.slots.length, 0), chars: plan.entries.reduce((n, e) => n + e.chars, 0), legoTexts: legoKeys.length }))
