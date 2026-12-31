'use strict'
/**
 * recut-english.cjs: `splice-sentence-clips.cjs <course> --pod=<held copy> --orders=… --held-only --recut-english`
 *
 * WHY (cs #149, #528's yes of 2026-12-31). The splice keeps a line's English sentence clips whenever their number is
 * right. After a re-recording those can still be the OLD English voice, under a line whose whole English recording and
 * whose target pieces are new. This cuts them again from the line's own new whole English recording.
 *
 * It writes ONE field, sentence_known_audio_ids, all pieces of a line in one update. The target clips and their ids are
 * only checked, never written. A line is refused, and listed, unless
 *   - its whole English recording is in the voice its speaker is cast in and says exactly the line's English;
 *   - its English has as many sentences as the line has target pieces (counted from the clips, so Thai counts too);
 *   - every cut passes the splice's own gates.
 * A sentence already filed in that voice is used as it is: the database holds one clip per sentence and voice, so two
 * lines that both say "Yes." share it. #528's terms for sharing (2026-12-31): the line's own cast voice, exactly the
 * same words AND punctuation, real audio, no open flag, and the dry run names the clip. The database's key ignores end
 * punctuation, so "Hello!" cannot be filed beside "Hello.": such a line is refused, naming the clip in the way.
 * There is no per-clip "approved" mark in the database, so none is checked.
 * A second run finds every line already right and writes nothing. Undo: the splice.rollback-… file, by undo-clips.
 */
const fs = require('fs')
const path = require('path')

/**
 * PURE. What to do with one line. `clips` = Map(id -> {id, text, voice_id, s3_key}) of its English clips, whole and pieces.
 * @returns {{ state: 'not_applicable'|'already_right'|'refused'|'recut', reason: string }}
 */
function englishState ({ row, kSents, castVoice, clips, wrongVoice, sameWords }) {
  const target = row.sentence_audio_ids || []
  const now = row.sentence_known_audio_ids || []
  const refused = (reason) => ({ state: 'refused', reason })
  if (target.some((id) => !id)) return refused('a target piece is missing')
  if (target.length < 2) {
    return now.filter(Boolean).length
      ? refused('English is in pieces but the target plays whole')
      : { state: 'not_applicable', reason: 'the target plays whole, so there are no English pieces to cut' }
  }
  if (kSents.length !== target.length) return refused(`${kSents.length} English sentence(s) for ${target.length} target pieces`)
  const whole = clips.get(row.known_audio_id)
  const wrong = wrongVoice(whole, castVoice)
  if (wrong) return refused(`whole English recording: ${wrong.reason}${wrong.clip_voice ? ` (${wrong.clip_voice}, cast ${castVoice})` : ''}`)
  if (!sameWords(whole.text, row.known_text)) return refused('the whole English recording says other words than the line')
  const faults = []
  if (now.length !== kSents.length) faults.push(`${now.length} English pieces for ${kSents.length} sentences`)
  else {
    now.forEach((id, i) => {
      const c = clips.get(id)
      if (!c) faults.push(`piece ${i + 1} is missing`)
      else if (wrongVoice(c, castVoice)) faults.push(`piece ${i + 1} is in ${c.voice_id || 'no voice'}`)
      else if (!sameWords(c.text, kSents[i])) faults.push(`piece ${i + 1} says other words`)
      else if (!c.s3_key || String(c.s3_key).startsWith('pending/')) faults.push(`piece ${i + 1} has no audio`)
    })
  }
  return faults.length
    ? { state: 'recut', reason: faults.join('; ') }
    : { state: 'already_right', reason: `${now.length} pieces, all in ${castVoice}` }
}

/** PURE. The one update for a line: English pieces only; everything it was decided from must still be as read. */
function englishUpdate (row, knownIds) {
  const expect = {}
  for (const k of ['speaker', 'target_text', 'known_text', 'target_audio_id', 'known_audio_id', 'sentence_audio_ids']) expect[k] = row[k]
  return { id: row.id, expect, before: { sentence_known_audio_ids: row.sentence_known_audio_ids }, after: { sentence_known_audio_ids: knownIds } }
}

/**
 * PURE. Where one sentence's clip comes from. `refuse` set = the whole line is refused.
 * @param exactId clip with exactly this text, in this voice, with audio, or null
 * @param filed   {id} the clip the database would call the same words (end punctuation ignored), or null
 * @param planned {text, order, piece} a piece this run already means to cut under the same database key, or null
 * @param flag    why the exact clip is flagged, or null
 */
function pieceSource ({ text, exactId, filed, planned, flag }) {
  if (exactId) return { how: `shared ${exactId}`, ...(flag ? { refuse: `shared clip ${exactId} is flagged: ${flag}` } : {}) }
  if (planned) {
    const from = `piece ${planned.piece} of S${planned.order}`
    return { how: `shared with ${from}`, ...(planned.text !== text ? { refuse: `"${text}" and "${planned.text}" (${from}) are one clip to the database but differ in punctuation or case` } : {}) }
  }
  if (filed) return { how: `shared ${filed.id}`, refuse: `"${text}" is already filed as clip ${filed.id} with other punctuation or case, or without audio` }
  return { how: 'cut' }
}

/** PURE. Map(clip id -> why) of the clips with an open flag. A clip-queue flag lapses once the clip's sound is replaced. */
function openFlagsOf ({ flags = [], queue = [], revisions = new Map() }) {
  const out = new Map()
  for (const f of flags) if (f.status !== 'resolved') out.set(String(f.audio_uuid).toLowerCase(), f.reason || f.status || 'flagged')
  for (const f of queue) {
    if (!f.resolution && !(revisions.get(f.audio_id) > f.audio_revision)) out.set(f.audio_id, f.reason || f.severity || 'flagged')
  }
  return out
}

/** The run. `d` is what the splice already has: its clients, gates, clip filing and guards. Returns the exit code. */
async function run (d) {
  const {
    course, podId, apply, orders, pod, sents, splitKnown, supabase, p8, heldRun, between, mustBeHeld,
    cut, download, publishPiece, filedClip, keyOf, wrongVoice, sameWords, runFile, scratch, evidencePath,
  } = d
  if (!orders.size) throw new Error('--recut-english needs --orders')
  const rows = sents.filter((s) => orders.has(Number(s.global_order)))
  const missing = [...orders].filter((o) => !rows.some((r) => Number(r.global_order) === o))
  if (missing.length) throw new Error(`no such line in ${podId}: ${missing.join(', ')}`)

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const undoFile = runFile(`splice.rollback-${stamp}.json`)
  const undo = { podId, jobLabel: 'recut-english undo', rollbackOf: 'recut-english', rows: [] }
  const result = { done: [], alreadyDone: [], notDone: rows.map((r) => r.id), stopped: null }
  const lines = []
  const planned = new Map() // `${voice}|${database key}` -> the piece of this run that files it, so a dry run agrees with the real one
  let recorded = false
  const settle = (row, state, reason, extra = {}) => {
    lines.push({ id: row.id, order: row.global_order, state, reason, ...extra })
    result.notDone = result.notDone.filter((id) => id !== row.id)
    console.log(`S${row.global_order}: ${state.replace(/_/g, ' ').toUpperCase()}: ${reason}`)
  }

  async function link (row, knownIds) {
    const u = englishUpdate(row, knownIds)
    undo.rows.push({ id: row.id, before: u.after, after: u.before })
    fs.writeFileSync(undoFile, JSON.stringify(undo, null, 1)) // on disk before the write, every time
    const { Client } = require('pg')
    const pg = new Client({ connectionString: process.env.DATABASE_URL })
    await pg.connect()
    try {
      const store = heldRun.pgStore(pg, podId, { fields: [...Object.keys(u.expect), ...Object.keys(u.after)], castOf: () => '::uuid[]' })
      const r = await heldRun.runBatches({ rows: [u], store, between })
      if (r.stopped) throw new Error(r.stopped)
    } finally { await pg.end() }
  }

  async function readFlags (ids) {
    if (!ids.length) return new Map()
    const read = async (q) => { const { data, error } = await q; if (error) throw new Error(`flags: ${error.message}`); return data || [] }
    // Any course's flag counts: it is the same sound.
    const flags = await read(supabase.from('audio_flags').select('audio_uuid, status, reason').in('audio_uuid', ids.flatMap((id) => [id, id.toUpperCase()])))
    const queue = await read(supabase.from('audio_clip_flags').select('audio_id, audio_revision, severity, reason, resolution').in('audio_id', ids).is('resolution', null))
    const now = await read(supabase.from('course_audio').select('id, audio_revision').in('id', ids))
    return openFlagsOf({ flags, queue, revisions: new Map(now.map((c) => [c.id, c.audio_revision])) })
  }

  async function one (row) {
    await between(1)
    const known = p8.resolvePodSpeakerVoice(pod.speakers, row.speaker, 'known')
    const castVoice = known && p8.canonicalClipVoiceId(known.voice_id, known.provider)
    const ids = [...new Set([row.known_audio_id, ...(row.sentence_known_audio_ids || [])].filter(Boolean))]
    const { data, error } = ids.length
      ? await supabase.from('course_audio').select('id, text, voice_id, language, origin, s3_key').in('id', ids)
      : { data: [] }
    if (error) throw new Error(error.message)
    const clips = new Map(data.map((c) => [c.id, c]))
    const kSents = splitKnown(row)
    const { state, reason } = englishState({ row, kSents, castVoice, clips, wrongVoice, sameWords })
    if (state === 'already_right') result.alreadyDone.push(row.id)
    if (state !== 'recut') return settle(row, state, reason)

    const whole = clips.get(row.known_audio_id)
    const n = kSents.length
    const have = []
    for (const t of kSents) have.push(await p8.findExistingAudio(course, t, whole.language, whole.voice_id))
    const flagged = await readFlags([...new Set(have.filter(Boolean))])
    const mine = new Map() // joins `planned` only once this line is known to be cut
    const plan = []
    for (let i = 0; i < n; i++) {
      const key = `${whole.voice_id}|${keyOf(kSents[i])}`
      const filed = have[i] ? null : await filedClip({ text: kSents[i], language: whole.language, role: 'known', voiceId: whole.voice_id })
      const from = pieceSource({ text: kSents[i], exactId: have[i], filed, planned: planned.get(key) || mine.get(key), flag: flagged.get(have[i]) })
      if (from.how === 'cut') mine.set(key, { text: kSents[i], order: row.global_order, piece: i + 1 })
      plan.push(from)
    }
    const bad = plan.filter((x) => x.refuse).map((x) => x.refuse)
    if (bad.length) return settle(row, 'refused', `${reason}; ${bad.join('; ')}`, { shared: have })
    let pieces = { files: [], measure: null }
    if (have.some((id) => !id)) {
      const src = path.join(scratch, `${row.id.replace(/[^A-Za-z0-9_-]/g, '_')}_known.mp3`)
      await download(row.known_audio_id, src)
      pieces = await cut(src, n, src.replace(/\.mp3$/, ''))
      if (!pieces.ok) return settle(row, 'refused', `${reason}; cannot be cut: ${pieces.reason}`, { measure: pieces.measure })
    }
    for (const [k, v] of mine) planned.set(k, v)
    const how = plan.map((x, i) => `${i + 1} ${x.how}`).join(', ')
    const before = row.sentence_known_audio_ids
    if (!apply) return settle(row, 'would_recut', `${reason} (${how})`, { before, shared: have, measure: pieces.measure })
    if (!recorded) {
      // This row landing also proves the login may write, so no piece is uploaded that could not then be filed.
      fs.writeFileSync(runFile(`splice.before-${stamp}.json`), JSON.stringify(rows, null, 1))
      await heldRun.recordRun(supabase, {
        tool: 'splice-sentence-clips', operation: 'pod-splice', podId, scope: { rows: rows.length }, detail: { mode: 'recut-english', undoFile },
      })
      recorded = true
    }
    await between(n)
    await mustBeHeld()
    const knownIds = []
    for (let i = 0; i < n; i++) {
      knownIds.push(have[i] || await publishPiece(pieces.files[i], {
        text: kSents[i], language: whole.language, role: 'known', voiceId: whole.voice_id, origin: whole.origin || 'tts',
      }))
    }
    await link(row, knownIds)
    result.done.push(row.id)
    settle(row, 'recut', `${reason} (${how})`, { before, after: knownIds, measure: pieces.measure })
  }

  for (const row of rows) {
    try { await one(row) } catch (e) { result.stopped = `S${row.global_order}: ${e.message}`; break }
  }

  const log = { course, pod: podId, mode: 'recut-english', apply, at: new Date().toISOString(), stopped: result.stopped, notDone: result.notDone, lines }
  const logPath = evidencePath(`docs/pods/${course}-recut-english-${stamp}-${apply ? 'applied' : 'dryrun'}-log.json`)
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2))
  const by = lines.reduce((m, l) => { (m[l.state] = m[l.state] || []).push(l.order); return m }, {})
  console.log(`\n${apply ? '[APPLIED]' : '[DRY]'} English pieces of ${podId}: ${rows.length} lines`)
  for (const [state, os] of Object.entries(by)) console.log(`   ${state.replace(/_/g, ' ')} ${os.length}: ${os.join(',')}`)
  if (result.stopped) console.log(`   STOPPED: ${result.stopped}\n   not done: ${result.notDone.join(' ')}`)
  if (undo.rows.length) console.log(`   undo file: ${path.basename(undoFile)}`)
  console.log(`   log: ${logPath}`)
  return result.stopped ? 2 : 0
}

module.exports = { englishState, englishUpdate, pieceSource, openFlagsOf, run }
