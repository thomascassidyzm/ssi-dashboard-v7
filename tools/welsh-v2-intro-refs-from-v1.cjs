#!/usr/bin/env node
'use strict'
/**
 * Welsh v2 intro narration ← v1's EXISTING clips, references only (cs #68·AU, Tom's go 11 Dec).
 *
 * Telemetry (#62·AU): ~11,800 intro_audio_missing events, almost all cym_sv2_for_eng, tier "silent":
 * v2 LEGOs carry neither presentation_audio_id nor known_audio_id, so the intro's narrator line is
 * silent. Tom's parity rule (memory ssi-welsh-v2-parity-rule): v2 = v1 except seeds/LEGOs/phrases;
 * any other difference is a defect, copy exactly. So a v2 LEGO whose known_text AND target_text are
 * identical to a v1 LEGO takes v1's clip id for each of those two columns that is NULL in v2.
 *
 * Never renders, never overwrites: a column already set in v2 is left alone (keep-everything), and a
 * v1 id is used only if that clip exists in course_audio with an s3_key. Reads the nightly copy
 * (agent-db; the worker guard points it there), writes one changeset per v2 course for
 * tools/changeset/apply-changeset.cjs. Each op carries expect = NULL, so a row filled since the copy
 * is set aside as drift, never overwritten.
 *
 *   node tools/welsh-v2-intro-refs-from-v1.cjs --out <dir> [--job '#68·AU']
 */
const path = require('path')

const PAIRS = [
  { v2: 'cym_sv2_for_eng', v1: 'cym_s_for_eng' },
  { v2: 'cym_nv2_for_eng', v1: 'cym_n_for_eng' },
]
const COLS = ['presentation_audio_id', 'known_audio_id']
const key = (l) => `${l.known_text}\u0000${l.target_text}`

/**
 * Pure planner. v2Legos/v1Legos: rows {id, lego_id, known_text, target_text, presentation_audio_id, known_audio_id}.
 * liveClip(id) → true when the clip exists and has bytes. Returns { ops, fixed, noMatch, unfixed, ambiguous }.
 */
function plan({ v2Legos, v1Legos, liveClip }) {
  const byText = new Map()
  for (const l of v1Legos) {
    const k = key(l)
    if (!byText.has(k)) byText.set(k, [])
    byText.get(k).push(l)
  }
  const ops = [], fixed = [], noMatch = [], unfixed = [], ambiguous = []
  for (const l of v2Legos) {
    const holes = COLS.filter((c) => !l[c])
    if (!holes.length) continue
    const matches = byText.get(key(l)) || []
    if (!matches.length) { noMatch.push({ lego_id: l.lego_id, holes }); continue }
    const set = {}, expect = {}, left = []
    for (const c of holes) {
      const ids = [...new Set(matches.map((m) => m[c]).filter((v) => v && liveClip(v)))]
      if (ids.length > 1) ambiguous.push({ lego_id: l.lego_id, column: c, candidates: ids })
      // Several v1 rows with the same text: take the one on the lowest v1 lego_id (deterministic).
      const pick = ids.length ? matches.filter((m) => ids.includes(m[c])).sort((a, b) => a.lego_id.localeCompare(b.lego_id))[0][c] : null
      if (pick) { set[c] = String(pick); expect[c] = null } else left.push(c)
    }
    if (Object.keys(set).length) {
      ops.push({ op: 'lego.update', id: l.id, lego_id: l.lego_id, set, expect })
      fixed.push(l.lego_id)
    }
    if (left.length) unfixed.push({ lego_id: l.lego_id, columns: left })
  }
  return { ops, fixed, noMatch, unfixed, ambiguous }
}

async function main() {
  const args = process.argv.slice(2)
  const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
  const out = arg('--out')
  if (!out) throw new Error('usage: welsh-v2-intro-refs-from-v1.cjs --out <dir> [--job <label>]')
  const job = arg('--job', '#68·AU')
  const db = require('../services/shared/agent-db.cjs')
  const cs = require('../services/shared/changeset.cjs')
  const fs = require('fs')
  const pg = await db.connect()
  const report = {}
  try {
    const legos = async (course) => (await pg.query(
      `SELECT id::text AS id, lego_id, known_text, target_text,
              presentation_audio_id::text AS presentation_audio_id, known_audio_id::text AS known_audio_id
         FROM course_legos WHERE course_code = $1`, [course])).rows
    for (const { v2, v1 } of PAIRS) {
      const [v2Legos, v1Legos] = [await legos(v2), await legos(v1)]
      const ids = [...new Set(v1Legos.flatMap((l) => COLS.map((c) => l[c])).filter(Boolean))]
      const clips = await db.clipsById(pg, ids)
      const live = new Set(clips.filter((c) => c.s3_key).map((c) => String(c.id)))
      const p = plan({ v2Legos, v1Legos, liveClip: (id) => live.has(String(id)) })
      const file = path.join(out, `${v2}.changeset.jsonl`)
      cs.write(file, { course: v2, job, id: `${v2}-intro-refs-from-${v1}`, tom_go: 'Tom 11 Dec: point v2 missing intro narration at v1 recordings, references only',
        why: `fill NULL presentation/known audio refs on v2 LEGOs from the identical-text ${v1} LEGO (parity rule)` }, p.ops)
      report[v2] = { from: v1, v2Legos: v2Legos.length, withHoles: v2Legos.filter((l) => COLS.some((c) => !l[c])).length,
        fixed: p.fixed.length, noMatch: p.noMatch, unfixed: p.unfixed, ambiguous: p.ambiguous, changeset: file }
    }
  } finally { await pg.end() }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  for (const [c, r] of Object.entries(report)) console.log(`${c}: ${r.v2Legos} LEGOs, ${r.withHoles} with holes, ${r.fixed} fixable, ${r.noMatch.length} no v1 match, ${r.unfixed.length} left unfixed, ${r.ambiguous.length} ambiguous`)
}

module.exports = { plan, PAIRS }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
