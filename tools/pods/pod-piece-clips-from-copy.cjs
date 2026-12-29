#!/usr/bin/env node
'use strict'
/**
 * READ-ONLY (cs #121): which small Pod 1 pieces already have a recording? Reads the NIGHTLY COPY only: copyLogin() refuses
 * any login that is not a local nightly copy, so this can never read the live database. It renders nothing and writes only
 * the JSON file it is given.
 *
 *   node tools/pods/pod-piece-clips-from-copy.cjs --words <words.json> --out <out.json>
 *     words.json  { voices: ["cartesia_…", …], texts: ["un buen día.", …] }   the planned pieces, both languages
 *
 * out.json
 *   casts   each core pod-1's speakers (who voices each side)
 *   lines   every core pod-1 base line: its words, speaker, and every clip its columns point at
 *   pod     every clip in a pod role (POD_ROLES) for those courses, whatever its date or voice
 *   same    every clip in ANY role and ANY course whose words are one of `texts` in one of `voices`
 *           (words as normalizeForAudio stores them; the caller decides how strictly to compare)
 * Old atom clips are stored as "[atom] <words>": the stored text is returned unchanged, so the caller must peel that.
 */
const fs = require('fs')
const { connect } = require('../../services/shared/agent-db.cjs')
const { copyLogin } = require('../lib/nightly-copy-client.cjs')
const { audioKeyCandidates } = require('../../services/shared/text-normalize.cjs')

const POD_ROLES = Object.freeze(['pod_atom', 'pod_fine_known', 'pod_take_g', 'pod_explainer'])
const CLIP = 'id::text AS id, course_code, role, language, voice_id, origin, text, s3_key, duration_ms, created_at, recorded_at, spliced_from IS NOT NULL AS spliced'

/** Pure. The stored spellings to look up, plus the "[atom] " spelling the first atom clips were filed under. */
const lookupKeys = (texts) => [...new Set((texts || []).flatMap((t) => [...audioKeyCandidates(t), ...audioKeyCandidates(`[atom] ${t}`)]))]

async function read(pg, { voices, texts }) {
  const casts = (await pg.query("SELECT id, course_code, visibility, speakers FROM listening_pods WHERE pod_type = 'core' AND slug = 'pod-1' ORDER BY course_code")).rows
  const lines = (await pg.query(`SELECT s.id, p.course_code, s.scene_number, s.speaker, s.target_text, s.known_text,
      s.target_audio_id::text AS target_audio_id, s.known_audio_id::text AS known_audio_id, s.sentence_audio_ids::text[] AS sentence_audio_ids,
      s.sentence_known_audio_ids::text[] AS sentence_known_audio_ids, s.takeg_audio_ids::text[] AS takeg_audio_ids
    FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
    WHERE p.id = ANY($1::text[]) AND s.variant_key IS NULL ORDER BY s.id`, [casts.map((p) => p.id)])).rows
  const pod = []
  for (const c of [...new Set(casts.map((p) => p.course_code))]) {
    pod.push(...(await pg.query(`SELECT ${CLIP} FROM course_audio WHERE course_code = $1 AND role = ANY($2::text[])`, [c, POD_ROLES])).rows)
  }
  const keys = lookupKeys(texts)
  const same = []
  for (let i = 0; i < keys.length; i += 500) {
    same.push(...(await pg.query(`SELECT ${CLIP} FROM course_audio WHERE text_normalized = ANY($1::text[]) AND voice_id = ANY($2::text[])`, [keys.slice(i, i + 500), voices])).rows)
  }
  return { casts, lines, pod, same }
}

async function main(argv = process.argv.slice(2)) {
  const flag = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null)
  if (!flag('--words') || !flag('--out')) throw new Error('usage: --words <words.json> --out <out.json>')
  const { url, db, at } = copyLogin()
  const pg = await connect({ url, app: 'agent:pod-piece-clips-from-copy' })
  try {
    await pg.query('SET default_transaction_read_only = on')
    const got = await read(pg, JSON.parse(fs.readFileSync(flag('--words'), 'utf8')))
    fs.writeFileSync(flag('--out'), JSON.stringify({ copy: db, takenAt: new Date(at).toISOString(), ...got }))
    console.log(`${db}: ${got.casts.length} pods, ${got.lines.length} lines, ${got.pod.length} pod clips, ${got.same.length} same-words clips`)
  } finally { await pg.end() }
}

module.exports = { lookupKeys, POD_ROLES }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
