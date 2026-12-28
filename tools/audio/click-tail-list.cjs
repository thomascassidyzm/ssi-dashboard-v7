#!/usr/bin/env node
'use strict'
// Read-only: every target clip a course's slots hold, as JSONL (cs #673, clicks at the end of French clips).
//   node tools/audio/click-tail-list.cjs --course fra_for_eng --kind lego|phrase|seed [--role target2] > clips.jsonl
// Set DATABASE_URL to read the nightly QA copy instead of live.
const { courseArg } = require('../../services/shared/current-course.cjs')
const db = require('../../services/shared/agent-db.cjs')

const KINDS = {
  lego: { table: 'course_legos', label: "s.lego_id", order: 's.seed_number, s.lego_index', where: '' },
  phrase: { table: 'course_practice_phrases', label: 's.id::text', order: 's.seed_number, s.lego_index', where: "AND s.phrase_role IS DISTINCT FROM 'component'" },
  seed: { table: 'course_seeds', label: "'S' || lpad(s.seed_number::text, 4, '0')", order: 's.seed_number', where: '' },
}

async function main (argv) {
  const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d }
  const course = courseArg(opt('--course')); const kind = KINDS[opt('--kind', 'lego')]
  const roles = opt('--role') ? [opt('--role')] : ['target2', 'target1']
  if (!course || !kind || roles.some(r => !/^target[12]$/.test(r))) throw new Error('use --course C --kind lego|phrase|seed [--role target1|target2]')
  const pg = await db.connect()
  try {
    for (const role of roles) {
      const { rows } = await pg.query(
        `SELECT ${kind.label} AS slot, s.seed_number, s.target_text, a.id AS audio_id, a.audio_revision, a.voice_id, a.duration_ms
           FROM ${kind.table} s JOIN course_audio a ON a.id = s.${role}_audio_id
          WHERE s.course_code = $1 ${kind.where} ORDER BY ${kind.order}`, [course])
      for (const r of rows) console.log(JSON.stringify({ kind: opt('--kind', 'lego'), role, ...r }))
    }
  } finally { await pg.end() }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1) })
module.exports = { KINDS }
