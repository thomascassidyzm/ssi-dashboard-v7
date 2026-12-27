#!/usr/bin/env node
'use strict'
// Read-only: every clip a course plays that can hold target-language speech, one JSON line each (cs #673):
// LEGO / phrase / seed target slots, pod (dialogue) clips and LEGO introductions.
//   node tools/audio/click-tail-inventory.cjs --course fra_for_eng > inventory.jsonl
const db = require('../../services/shared/agent-db.cjs')

const CLIP = 'a.id AS audio_id, a.voice_id, a.origin, a.s3_key, a.duration_ms, a.audio_revision, a.text AS clip_text'
const slot = (kind, table, label, role, where = '') => `
  SELECT '${kind}' AS kind, '${role}' AS role, ${label.includes(' AS slot') ? label + ' AS lego' : label + ' AS slot'}, s.target_text, ${CLIP}
    FROM ${table} s JOIN course_audio a ON a.id = s.${role}_audio_id
   WHERE s.course_code = $1 ${where}`

function queries () {
  const out = []
  for (const role of ['target1', 'target2']) {
    out.push(slot('lego', 'course_legos', 's.lego_id', role))
    out.push(slot('phrase', 'course_practice_phrases', "s.id::text AS slot, 'S' || lpad(s.seed_number::text, 4, '0') || 'L' || lpad(s.lego_index::text, 2, '0')", role, "AND s.phrase_role IS DISTINCT FROM 'component'"))
    out.push(slot('seed', 'course_seeds', "'S' || lpad(s.seed_number::text, 4, '0')", role))
  }
  const pod = (kind, join) => `
    SELECT '${kind}' AS kind, a.role, s.id::text AS slot, s.pod_id, s.speaker, s.target_text, ${CLIP}
      FROM listening_pod_sentences s ${join}
     WHERE s.pod_id LIKE $1 || ':%'`
  out.push(pod('pod-turn', 'JOIN course_audio a ON a.id = s.target_audio_id'))
  out.push(pod('pod-sentence', 'JOIN course_audio a ON a.id = ANY(s.sentence_audio_ids)'))
  out.push(pod('pod-takeg', 'JOIN course_audio a ON a.id = ANY(s.takeg_audio_ids)'))
  out.push(`
    SELECT 'intro' AS kind, 'presentation' AS role, l.lego_id AS slot, l.target_text, l.known_text, a.spliced_from, ${CLIP}
      FROM course_legos l JOIN course_audio a ON a.id = l.presentation_audio_id::uuid
     WHERE l.course_code = $1`)
  return out
}

async function main (argv) {
  const course = argv[argv.indexOf('--course') + 1]
  if (!argv.includes('--course') || !course) throw new Error('use --course C')
  const pg = await db.connect()
  try {
    for (const sql of queries()) {
      try {
        for (const r of (await pg.query(sql, [course])).rows) console.log(JSON.stringify(r))
      } catch (e) { console.error(`${sql.match(/'([a-z-]+)' AS kind/)[1]}: ${e.message}`); process.exitCode = 1 }
    }
  } finally { await pg.end() }
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { queries }
