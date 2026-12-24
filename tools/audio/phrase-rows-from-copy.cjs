'use strict'
/**
 * Practice phrases and the English clips that already exist for them, read from the NIGHTLY COPY, never the live
 * database (cs #639). Used by aran-clone-english-fill.cjs `plan --phrases --from-copy`. SELECTs only.
 * A clip counts when chooseClip (services/shared/phrase-prompt-cover.cjs) would attach it: Aran's own take, else his PRO clone.
 */
const { recordingTextKeys, foldTypography } = require('../../services/shared/text-normalize.cjs')
const { usableClips } = require('../../services/shared/clip-library.cjs')
const { chooseClip } = require('../../services/shared/phrase-prompt-cover.cjs')
const agentDb = require('../../services/shared/agent-db.cjs')

function assertCopy() {
  const db = process.env.QA_COPY_DB
  const m = /^[a-z]+:\/\/[^/]*\/([^?#]+)/i.exec(process.env.DATABASE_URL || '')
  if (!db || !m || decodeURIComponent(m[1]) !== db) throw new Error('refused: load the nightly copy first (set -a; . ~/ssi-restore/qa-copy.env; set +a)')
}

// Both apostrophes: a clip stored under a curly one answers a line typed with a straight one.
const keysOf = (text) => [...new Set([text, text.replace(/[\u2018\u2019]/g, "'"), text.replace(/'/g, '\u2019')].flatMap((x) => recordingTextKeys(x)))]
const legoIdOf = (p) => `S${String(p.seed_number).padStart(4, '0')}L${String(p.lego_index).padStart(2, '0')}`

async function phraseRowsFromCopy(courses) {
  assertCopy()
  const pg = await agentDb.connect({ url: process.env.DATABASE_URL, app: 'agent:aran-clone-english-fill' })
  try {
    const phraseRows = (await pg.query(`SELECT course_code, id, seed_number, lego_index, phrase_role, known_text, known_audio_id, target1_audio_id, target2_audio_id
      FROM course_practice_phrases WHERE course_code = ANY($1::text[])`, [courses])).rows.map((p) => ({ ...p, lego_id: legoIdOf(p) }))
    const empty = phraseRows.filter((p) => !p.known_audio_id && p.phrase_role !== 'component' && String(p.known_text || '').trim())
    const keys = [...new Set(empty.flatMap((p) => keysOf(p.known_text.trim())))]
    const clips = new Map()
    for (let i = 0; i < keys.length; i += 500) {
      const { rows } = await pg.query(`SELECT id, course_code, text, text_normalized, language, voice_id, role, s3_key, origin, veracity_pass
        FROM course_audio WHERE text_normalized = ANY($1::text[])`, [keys.slice(i, i + 500)])
      for (const c of rows) {
        if (!clips.has(c.text_normalized)) clips.set(c.text_normalized, [])
        clips.get(c.text_normalized).push({ ...c, text: foldTypography(c.text) })
      }
    }
    const existing = []
    for (const p of empty) {
      const text = p.known_text.trim()
      const rows = keysOf(text).flatMap((k) => clips.get(k) || [])
      const clip = chooseClip(usableClips(rows, { language: 'eng', text: foldTypography(text), courseCode: p.course_code }), { text, courseCode: p.course_code })
      if (clip) existing.push({ courseCode: p.course_code, phraseId: p.id, audioId: clip.id, voiceId: clip.voice_id, text, legoId: p.lego_id, playsNow: !!(p.target1_audio_id && p.target2_audio_id) })
    }
    return { phraseRows, existing }
  } finally { await pg.end() }
}

module.exports = { phraseRowsFromCopy }
