#!/usr/bin/env node
/**
 * slot-text-census — does each target voice say the row's own target text?
 *
 * WHY (cs #290, 2026-12-01). Tom heard fra_for_eng "I'm learning French at the
 * moment" said two ways: one target voice "j'apprends le français en ce moment",
 * the other without "le". SSi teaches one form per intention (ZUT), so two
 * voices of one row saying two texts is a defect. No tool compared the text a
 * slot's clip carries with the text of the row that points at it: voice-audit
 * checks the VOICE of a slot, audio-script-departure-scan checks a clip against
 * its own Azure word boundaries. This checks the pointer itself.
 *
 * READ-ONLY. Run it against the nightly QA copy, never live:
 *   set -a; . ~/ssi-restore/qa-copy.env; set +a
 *   node tools/audio/slot-text-census.cjs [--course C] [--json out.json]
 *   node tools/audio/slot-text-census.cjs --course C --key <row id>   one row, both clips, even when clean
 *
 * WHAT IT READS. For every course_seeds / course_legos / course_practice_phrases
 * row, target_text against the course_audio.text of target1_audio_id and
 * target2_audio_id. It never reads audio. It CANNOT see a clip whose stored text
 * is right but whose audio says something else (a TTS-input rewrite or a
 * hallucination): only an ear, or Azure word boundaries for Azure clips, finds
 * that, and the word_boundaries text is carried into the JSON where present.
 *
 * CLASSES, per clip against its row (and target1 against target2):
 *   same     identical once case, edge whitespace and apostrophe shape fold
 *   punct    differ only in punctuation (a "?" difference is a question take:
 *            Kai moved question slots onto question takes on purpose)
 *   gender   same words except agreement endings (sûr/sûre, cansado/cansada):
 *            the designed female-voice form; leave alone
 *   word     one side is the other plus whole words (an article, a pronoun)
 *   other    anything else; read it
 */

const { courseArg } = require('../../services/shared/current-course.cjs')
const PUNCT = /[\p{P}\p{S}]/gu

function fold (s) {
  return String(s ?? '').normalize('NFC').replace(/[’ʼ`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()
}
const loose = (s) => fold(s).replace(/'/g, "' ").replace(PUNCT, ' ').replace(/\s+/g, ' ').trim()
const toks = (s) => (loose(s) ? loose(s).split(' ') : [])

/** Two words that differ only in an agreement ending after a shared stem. */
function agreementPair (a, b) {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (i < 2) return false
  const ta = a.slice(i); const tb = b.slice(i)
  return ta.length <= 4 && tb.length <= 4
}

/** Words of `long` left over once `short` is matched as a subsequence, or null. */
function extraWords (long, short) {
  const extra = []; let j = 0
  for (const w of long) { if (j < short.length && w === short[j]) j++; else extra.push(w) }
  return j === short.length ? extra : null
}

function classify (a, b) {
  if (fold(a) === fold(b)) return { cls: 'same' }
  const A = toks(a); const B = toks(b)
  if (A.join(' ') === B.join(' ')) return { cls: 'punct' }
  if (A.length === B.length) {
    const diffs = A.map((w, i) => [w, B[i]]).filter(([x, y]) => x !== y)
    if (diffs.every(([x, y]) => agreementPair(x, y))) return { cls: 'gender', words: diffs.map((d) => d.join('/')) }
  }
  if (A.length !== B.length) {
    const [L, S] = A.length > B.length ? [A, B] : [B, A]
    const extra = extraWords(L, S)
    if (extra && extra.length <= 3) return { cls: 'word', words: extra, longer: A.length > B.length ? 'a' : 'b' }
  }
  return { cls: 'other' }
}

const RANK = { same: 0, punct: 1, gender: 2, word: 3, other: 4 }
const worst = (...c) => c.filter(Boolean).sort((x, y) => RANK[y] - RANK[x])[0] || 'same'

/** One row: each clip against the row, and the two clips against each other. */
function judgeRow (r) {
  const t1 = r.t1_text != null ? classify(r.t1_text, r.target_text) : null
  const t2 = r.t2_text != null ? classify(r.t2_text, r.target_text) : null
  const pair = r.t1_text != null && r.t2_text != null ? classify(r.t1_text, r.t2_text) : null
  return { t1, t2, pair, cls: worst(t1?.cls, t2?.cls, pair?.cls) }
}

const TABLES = ['course_seeds', 'course_legos', 'course_practice_phrases']

async function read (pg, course) {
  const rows = []
  for (const tbl of TABLES) {
    const idCol = tbl === 'course_seeds' ? 'x.seed_id' : tbl === 'course_legos' ? 'x.lego_id' : 'x.id'
    const { rows: got } = await pg.query(`
      select '${tbl}' tbl, x.course_code, ${idCol}::text key, x.seed_number, x.known_text, x.target_text,
             a1.id::text t1_id, a1.text t1_text, a1.voice_id t1_voice, a1.created_at t1_at,
             a2.id::text t2_id, a2.text t2_text, a2.voice_id t2_voice, a2.created_at t2_at,
             (select string_agg(w->>'text', ' ') from jsonb_array_elements(case when jsonb_typeof(a1.word_boundaries::jsonb) = 'array' then a1.word_boundaries::jsonb else '[]'::jsonb end) w where jsonb_typeof(w) = 'object') t1_spoken,
             (select string_agg(w->>'text', ' ') from jsonb_array_elements(case when jsonb_typeof(a2.word_boundaries::jsonb) = 'array' then a2.word_boundaries::jsonb else '[]'::jsonb end) w where jsonb_typeof(w) = 'object') t2_spoken
      from ${tbl} x
      left join course_audio a1 on a1.id = x.target1_audio_id
      left join course_audio a2 on a2.id = x.target2_audio_id
      where (x.target1_audio_id is not null or x.target2_audio_id is not null)
        and ($1::text is null or x.course_code = $1)`, [course])
    for (const r of got) rows.push(r)
  }
  return rows
}

function summarise (rows) {
  const byCourse = {}
  const items = []
  for (const r of rows) {
    const j = judgeRow(r)
    const c = (byCourse[r.course_code] ||= { rows: 0, same: 0, punct: 0, gender: 0, word: 0, other: 0 })
    c.rows++; c[j.cls]++
    if (j.cls !== 'same') items.push({ ...r, judge: j })
  }
  return { byCourse, items }
}

async function main (argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null }
  const course = courseArg(arg('--course')); const out = arg('--json'); const key = arg('--key')
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL not set (source ~/ssi-restore/qa-copy.env)'); process.exit(2) }
  const { Client } = require('pg')
  const pg = new Client({ connectionString: process.env.DATABASE_URL }); await pg.connect()
  try {
    await pg.query('set default_transaction_read_only = on')
    const rows = await read(pg, course)
    if (key) { for (const r of rows.filter((x) => x.key === key)) console.log(JSON.stringify({ ...r, judge: judgeRow(r) }, null, 1)); return }
    const { byCourse, items } = summarise(rows)
    console.log('course\trows\tsame\tpunct\tgender\tword\tother')
    for (const [k, v] of Object.entries(byCourse).sort()) console.log([k, v.rows, v.same, v.punct, v.gender, v.word, v.other].join('\t'))
    if (out) require('fs').writeFileSync(out, JSON.stringify({ byCourse, items }, null, 1))
  } finally { await pg.end() }
}

module.exports = { fold, classify, judgeRow, summarise, extraWords }
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
