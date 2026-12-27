/**
 * Point a seed, LEGO or practice-phrase audio slot at a clip that ALREADY EXISTS in course_audio.
 * Job #388 (2026-10-14): courses change only through Popty, so the scripted "link this clip to that
 * slot" step agents used to do over SQL or a borrowed service key (Aran's Welsh v2 sandboxes, #321,
 * #333) needs a Popty door. Route: POST /api/production/:courseCode/link-clip (production-api).
 *
 * Rules, each one a refusal rather than a warning:
 *   - The clip must exist, and its words must be the slot's words: known → known_text,
 *     target1/target2 → target_text (normalizeForDb on both sides). presentation is exempt — an intro
 *     clip carries its own framing words, not the LEGO's.
 *   - FILL-ONLY by default. A filled slot is replaced only with replace:true AND expectCurrent equal to
 *     the clip the slot holds now, so a caller can never overwrite a link it has not looked at.
 *   - The write is conditional on the slot still holding what was read (is null / = current); a
 *     concurrent change comes back as RACE and nothing is written.
 *   - No clip is ever deleted here. The new clip already exists, so make-before-break holds by
 *     construction; retiring the old clip is a separate, approved act.
 *   - One courses.content_version patch bump per request that moved a pointer — a repoint is invisible
 *     to a phone holding the cached bundle otherwise.
 */
const { normalizeForDb, foldTypography, sameRecordedWords } = require('./text-normalize.cjs')
const { bumpCourseVersion } = require('./course-version.cjs')
const { podSentencesOf, wordsOnly } = require('./pod-sentence-split.cjs')
const { triggerApprovalFor, approverOf } = require('./human-take-guard.cjs')
const resolveVoiceLib = require('./resolve-voice.cjs')
const { isPodOnlyClip } = require('./pod-audio.cjs')
const { slotVoiceException, namedVoiceGrant } = require('./slot-voice-exceptions.cjs')
const spokenWords = require('./clip-spoken-words.cjs')

/**
 * VOICE, not just words (Tom, 2026-10-31; 9 Oct: Alessandra's female clips linked into Lorenzo's male Italian slots, ~3,400 slots).
 * The slot's voice is resolveVoice's answer (the course cast); the clip's voice must be that voice. A mismatch, or an unreadable
 * cast, REFUSES — there is no skip and no fallback to another voice. Slots resolveVoice has no ruling for pass (checkPointer's rule).
 * Injectable (`checkVoice`) so tests can run without a database.
 */
async function defaultCheckVoice(db, courseCode, role, clip) {
  try {
    return resolveVoiceLib.checkPointer({ course: await resolveVoiceLib.loadCourse(db, courseCode), role, clip }, await resolveVoiceLib.loadCast(db))
  } catch (e) {
    return { ok: false, reason: 'unreadable', message: `cannot check the voice (${e.message}) — not knowing is not permission` }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LEGO_ID = /^S(\d{4})L(\d{2})$/
const ROLES = ['known', 'target1', 'target2', 'presentation']
// A POD SENTENCE is a slot too (job #391): { podSentenceId, role: 'target'|'known' } names
// listening_pod_sentences.target_audio_id / known_audio_id; the sentence must belong to a pod of
// this course, and a line whose target text is still a DRAFT refuses a target clip unless
// allowDraft:true — pod audio is never attached to text nobody has read (A-109).
const POD_ROLES = ['target', 'known', 'segment', 'takeg', 'knownsegment']
// A pod line's per-sentence clips are ORDERED ARRAYS, not slots (the player plays them when present: learning app
// podSentenceSplit.ts): sentence_audio_ids ('segment') and takeg_audio_ids ('takeg'). Job #864 (por_for_eng Pod 1 re-voice):
// an array element is only ever REPLACED, never filled — the link names the element it replaces (replace:true + expectCurrent),
// and the new clip must say exactly the words of the clip it replaces (a segment's words are one sentence of the line, so the
// line's text cannot be the check). Every position holding expectCurrent moves; the write is conditional on the whole array.
// 'knownsegment' (job #357, English pod-1 re-voice): the KNOWN-side twin of 'segment' (sentence_known_audio_ids), same replace-only rules.
const POD_ARRAY_COL = { segment: 'sentence_audio_ids', takeg: 'takeg_audio_ids', knownsegment: 'sentence_known_audio_ids' }
const TABLE = { seed: 'course_seeds', lego: 'course_legos', phrase: 'course_practice_phrases', pod_sentence: 'listening_pod_sentences' }
// course_seeds has no presentation slot; a pod sentence has one target and one known slot.
const HAS_ROLE = (kind, role) => kind === 'pod_sentence'
  ? POD_ROLES.includes(role)
  : ROLES.includes(role) && !(kind === 'seed' && role === 'presentation')
const ROLES_FOR = (kind) => (kind === 'pod_sentence' ? POD_ROLES : ROLES.filter((r) => HAS_ROLE(kind, r)))
// Seeds and phrases carry last_edit_event_id (the seed and phrase edit routes stamp it).
const STAMPS_EVENT = { seed: true, lego: false, phrase: true, pod_sentence: false }

function slotOf(link) {
  if (link.podSentenceId) return { kind: 'pod_sentence', label: String(link.podSentenceId) }
  if (link.phraseId) return { kind: 'phrase', label: String(link.phraseId) }
  if (link.legoId) {
    const m = LEGO_ID.exec(String(link.legoId))
    if (!m) return { error: `legoId must look like S0012L03, got ${link.legoId}` }
    return { kind: 'lego', label: link.legoId, seedNumber: Number(m[1]), legoIndex: Number(m[2]) }
  }
  if (link.seedNumber != null && Number.isInteger(Number(link.seedNumber))) return { kind: 'seed', label: `S${String(link.seedNumber).padStart(4, '0')}`, seedNumber: Number(link.seedNumber) }
  return { error: 'name the slot with exactly one of seedNumber, legoId, phraseId or podSentenceId' }
}

const CLIP_COLUMNS = 'id, text, voice_id, language, origin, role, audio_revision'

/**
 * A batch's phrase rows, clips and spoken-words verdicts in three reads a hundred links, not three a link (cs #639: each read
 * queues for seconds behind the load governor, so 50 links took minutes). An id not found here is read singly by linkOne, as
 * before, and a failed preload means no preload. Reading early is safe: the write carries the empty slot and its words as conditions.
 */
async function preloadPhrases(db, courseCode, links) {
  const plain = links.filter((l) => l && l.phraseId && !l.podSentenceId && ['known', 'target1', 'target2'].includes(l.role) && UUID.test(String(l.audioId || '')))
  if (plain.length < 2) return null
  const pre = { rows: new Map(), clips: new Map(), verdicts: new Map() }
  try {
    for (let i = 0; i < plain.length; i += 100) {
      const some = plain.slice(i, i + 100)
      const p = await db.from(TABLE.phrase).select('id, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id')
        .eq('course_code', courseCode).in('id', [...new Set(some.map((l) => String(l.phraseId)))])
      const ids = [...new Set(some.map((l) => String(l.audioId)))]
      const c = await db.from('course_audio').select(CLIP_COLUMNS).in('id', ids)
      if (p.error || c.error) return null
      for (const r of p.data || []) pre.rows.set(String(r.id), r)
      for (const r of c.data || []) pre.clips.set(String(r.id), r)
      for (const [k, v] of await spokenWords.readVerdicts(db, ids)) pre.verdicts.set(k, v)
    }
  } catch { return null }
  return pre
}

async function linkOne(db, courseCode, link, { dryRun, checkVoice = defaultCheckVoice, pre = null }) {
  const slot = slotOf(link)
  const base = { slot: slot.label, role: link.role, audioId: link.audioId }
  if (slot.error) return { ...base, ok: false, code: 'BAD_SLOT', error: slot.error }
  if (!HAS_ROLE(slot.kind, link.role)) return { ...base, ok: false, code: 'BAD_ROLE', error: `role must be one of ${ROLES_FOR(slot.kind).join(', ')} for a ${slot.kind}` }
  if (!UUID.test(String(link.audioId || ''))) return { ...base, ok: false, code: 'BAD_AUDIO_ID', error: 'audioId must be a course_audio uuid' }

  const table = TABLE[slot.kind]
  const arrayCol = slot.kind === 'pod_sentence' ? POD_ARRAY_COL[link.role] : null
  const col = arrayCol || `${link.role}_audio_id`
  let q = slot.kind === 'pod_sentence'
    ? db.from(table).select(`id, pod_id, known_text, target_text, target_text_draft, ${col}`)
    : db.from(table).select(`id, known_text, target_text, ${col}`).eq('course_code', courseCode)
  if (slot.kind === 'pod_sentence') q = q.eq('id', slot.label)
  else if (slot.kind === 'phrase') q = q.eq('id', slot.label)
  else if (slot.kind === 'lego') q = q.eq('seed_number', slot.seedNumber).eq('lego_index', slot.legoIndex)
  else q = q.eq('seed_number', slot.seedNumber)
  const preRow = pre && slot.kind === 'phrase' && link.role !== 'presentation' ? pre.rows.get(slot.label) : null
  const { data: row, error: rowErr } = preRow ? { data: preRow } : await q.maybeSingle()
  if (rowErr) return { ...base, ok: false, code: 'READ_FAILED', error: rowErr.message }
  if (!row) return { ...base, ok: false, code: 'NO_SLOT', error: `${courseCode} has no ${slot.kind} ${slot.label}` }
  if (slot.kind === 'pod_sentence') {
    const { data: pod, error: podErr } = await db.from('listening_pods').select('id, course_code').eq('id', row.pod_id).maybeSingle()
    if (podErr) return { ...base, ok: false, code: 'READ_FAILED', error: podErr.message }
    if (!pod || pod.course_code !== courseCode) return { ...base, ok: false, code: 'NO_SLOT', error: `${courseCode} has no pod sentence ${slot.label}` }
    if (link.role !== 'known' && link.role !== 'knownsegment' && row.target_text_draft && link.allowDraft !== true) {
      return { ...base, ok: false, code: 'DRAFT_TEXT', error: `${slot.label} is still a draft; approve its text first, or send allowDraft:true` }
    }
  }

  const preClip = pre ? pre.clips.get(String(link.audioId)) : null
  const { data: clip, error: clipErr } = preClip ? { data: preClip } : await db.from('course_audio').select(CLIP_COLUMNS).eq('id', link.audioId).maybeSingle()
  if (clipErr) return { ...base, ok: false, code: 'READ_FAILED', error: clipErr.message }
  if (!clip) return { ...base, ok: false, code: 'NO_CLIP', error: `no course_audio row ${link.audioId}` }
  // POD-ONLY (job #628, shared/pod-audio.cjs): a Pod Drill piece or Talk Bollocks line is never a seed, LEGO or phrase slot's clip.
  if (slot.kind !== 'pod_sentence' && isPodOnlyClip(clip)) return { ...base, ok: false, code: 'POD_ONLY_CLIP', error: `${link.audioId} is a pod-only clip (${clip.role}) — pod pieces are never linked into course slots` }
  if (arrayCol) return arrayLink(db, link, row, arrayCol, clip, base, { dryRun, table })
  if (link.role !== 'presentation') {
    const want = link.role === 'known' ? row.known_text : row.target_text
    // The words the clip SAYS, not only its label (cs #160·AI): an in-place female-form re-record is filed under the male
    // text, so its stored text passes the check below while the learner would hear "sicura" for "sicuro". Refused.
    let verdicts
    try { verdicts = preClip ? pre.verdicts : await spokenWords.readVerdicts(db, [clip.id]) } catch (e) { return { ...base, ok: false, code: 'READ_FAILED', error: e.message } }
    const said = spokenWords.attachVerdicts([clip], verdicts)[0]
    if (spokenWords.saysOtherWords(said, want)) {
      return { ...base, ok: false, code: 'SPOKEN_WORDS_MISMATCH', error: `clip ${clip.id} is filed as "${clip.text}" but says "${said.spoken_text}" (clip_spoken_text); slot says "${want}"` }
    }
    // A pod line's words and its clip's words are compared with the pod pause cue folded (job #813): "A. … B." is the
    // recording of "A. B.", so moving a line onto the one shared take of its words is never a TEXT_MISMATCH.
    const sameWords = slot.kind === 'pod_sentence'
      ? sameRecordedWords(clip.text || '', want || '')
      // An English prompt's curly and straight apostrophes are one spelling (cs #639: 26 true matches were refused). Known side only.
      : link.role === 'known'
        ? normalizeForDb(foldTypography(String(clip.text || ''))) === normalizeForDb(foldTypography(String(want || '')))
        : normalizeForDb(String(clip.text || '')) === normalizeForDb(String(want || ''))
    if (!sameWords) {
      // A pod line's clip is often rendered from a paced form of its words ("Boa tarde. … O que vai ser?" for "Boa tarde. O que
      // vai ser?", por_for_eng Pod 1, job #864). Re-voicing that clip is legal when the new clip says exactly what the clip it
      // replaces says: replace:true + expectCurrent naming the clip the line holds now.
      const revoice = slot.kind === 'pod_sentence' && link.replace === true && link.expectCurrent != null && String(link.expectCurrent) === String(row[col])
      const { data: was } = revoice ? await db.from('course_audio').select('id, text').eq('id', String(link.expectCurrent)).maybeSingle() : { data: null }
      if (!was || !sameRecordedWords(was.text || '', clip.text || '')) {
        return { ...base, ok: false, code: 'TEXT_MISMATCH', error: `clip says "${clip.text}", slot says "${want}"` }
      }
    }
  }

  // ONE-SLOT EXCEPTION (./slot-voice-exceptions.cjs): a LEGO slot listed there by a person's ruling may hold its listed
  // voice (Kai 2026-11-11: swe_for_eng S0059L02 presentation → Tom-006). Anything else, or any other voice, is checked.
  const slotException = slot.kind === 'lego' ? slotVoiceException({ courseCode, legoId: slot.label, role: link.role, voiceId: clip.voice_id }) : null
  if (slot.kind !== 'pod_sentence' && !slotException) {
    const v = await checkVoice(db, courseCode, link.role, clip)
    if (!v.ok && !(v.reason === 'disagrees' && await namedVoiceGrant({ courseCode, role: link.role, voiceId: clip.voice_id, linking: true }))) {
      return { ...base, ok: false, code: 'VOICE_MISMATCH', voiceId: clip.voice_id,
        expectedVoice: (v.resolution && v.resolution.voiceId) || null,
        error: `${base.slot} ${link.role}: expected voice ${(v.resolution && v.resolution.voiceId) || '(none resolvable)'}, clip ${link.audioId} is voice ${clip.voice_id} — ${v.message}` }
    }
  }

  const current = row[col] == null ? null : String(row[col])
  const out = { ...base, before: current, voiceId: clip.voice_id }
  if (current === String(link.audioId)) return { ...out, ok: true, changed: false }
  if (current && !(link.replace === true && link.expectCurrent === current)) {
    return { ...out, ok: false, code: 'SLOT_FILLED', error: `slot holds ${current}; send replace:true with expectCurrent:"${current}" to replace it` }
  }
  if (dryRun) return { ...out, ok: true, changed: true, dryRun: true }
  // The words the clip was checked against (and a pod line's draft state) ride into the write as
  // conditions: an edit between read and write comes back as RACE instead of a clip on changed words
  // (lanes review of fbd3a7e). presentation is exempt from the text check, so carries none.
  const guards = []
  if (link.role !== 'presentation') { const c = link.role === 'known' ? 'known_text' : 'target_text'; guards.push([c, row[c] ?? null]) }
  if (slot.kind === 'pod_sentence' && link.role === 'target') guards.push(['target_text_draft', row.target_text_draft ?? null])
  return { ...out, ok: true, changed: true, rowId: row.id, table, col, kind: slot.kind, guards }
}

async function arrayLink(db, link, row, arrayCol, clip, base, { dryRun, table }) {
  // an array may hold empty positions (null): they stay null — String(null) is "null", which is no uuid (por_for_eng take-G)
  const arr = Array.isArray(row[arrayCol]) ? row[arrayCol].map((x) => (x == null ? null : String(x))) : []
  const old = link.expectCurrent == null ? null : String(link.expectCurrent)
  const out = { ...base, before: old, voiceId: clip.voice_id }
  if (link.replace !== true || !old) return { ...out, ok: false, code: 'REPLACE_ONLY', error: `${link.role} clips are replaced, never filled: send replace:true with expectCurrent (the clip being replaced)` }
  if (!arr.includes(old)) {
    if (arr.includes(String(link.audioId))) return { ...out, ok: true, changed: false }
    return { ...out, ok: false, code: 'NOT_HELD', error: `${base.slot} ${arrayCol} does not hold ${old}` }
  }
  const { data: was, error: wasErr } = await db.from('course_audio').select('id, text').eq('id', old).maybeSingle()
  if (wasErr) return { ...out, ok: false, code: 'READ_FAILED', error: wasErr.message }
  // A KNOWN sentence clip may also be replaced by a clip saying ITS OWN sentence of the line, when the clip it replaces
  // says something else (job #570: North Pod 1 SC01-S004's third English clip said "Goodbye." for "See you later.").
  // The line's sentences are the player's (pod-sentence-split.cjs), and they must number exactly the array's clips, so a
  // position always means one sentence; the line's English then rides into the write as a guard.
  // A TARGET segment gets the same rule (2026-11-09, North Pod 1 SC05-S001): after a word swap ("Sarah" → "Siân") the
  // old split slice still says the old words, so only a clip of the line's OWN sentence at that position may replace it;
  // target_text already rides into the write as a guard.
  const sentences = link.role === 'knownsegment' ? podSentencesOf(row.known_text) : link.role === 'segment' ? podSentencesOf(row.target_text) : []
  const ownSentence = sentences.length === arr.length ? sentences[arr.indexOf(old)] : null
  const saysOwnSentence = ownSentence != null && sameRecordedWords(ownSentence, clip.text || '')
  // A line the sentence boundary cannot split (Armenian '։', Chinese/Japanese '。': one "sentence", five clips) has no
  // sentence-by-position, and when the clip being replaced is deleted there are no old words either (cs #542·AJ:
  // hye_for_eng and zho_for_jpn Pod 1 SC06-S013). The player's own proof then decides (podSentenceSplit.ts
  // clipsCoverTurn): the array with the new clip in that position must spell the whole line, word for word.
  let coversLine = false
  if (!saysOwnSentence && !was && ownSentence == null) {
    const next = arr.map((id) => (id === old ? String(link.audioId) : id))
    const others = [...new Set(next.filter((id) => id !== String(link.audioId)))]
    const { data: rest, error: restErr } = others.length ? await db.from('course_audio').select('id, text').in('id', others) : { data: [] }
    if (restErr) return { ...out, ok: false, code: 'READ_FAILED', error: restErr.message }
    const textOf = new Map([[String(link.audioId), clip.text || ''], ...(rest || []).map((r) => [String(r.id), r.text || ''])])
    const lineWords = wordsOnly(link.role === 'knownsegment' ? row.known_text : row.target_text)
    coversLine = lineWords !== '' && next.every((id) => textOf.has(id)) && next.map((id) => wordsOnly(textOf.get(id))).join('') === lineWords
  }
  // "[pause]" in an old xAI clip's text is a delivery cue, not a word (cs #673: 22 dialogue re-records were refused).
  if (!saysOwnSentence && !coversLine && (!was || !sameRecordedWords(String(was.text || '').replace(/\s*\[pause\]/g, ''), clip.text || ''))) {
    return { ...out, ok: false, code: 'TEXT_MISMATCH', error: `clip says "${clip.text}", the clip it replaces says "${was ? was.text : '(missing)'}"` }
  }
  if (dryRun) return { ...out, ok: true, changed: true, dryRun: true }
  const guards = [['target_text', row.target_text ?? null], ['target_text_draft', row.target_text_draft ?? null]]
  if (link.role === 'knownsegment') guards.push(['known_text', row.known_text ?? null])
  return { ...out, ok: true, changed: true, rowId: row.id, table, col: arrayCol, kind: 'pod_sentence', guards, arrayBefore: arr }
}

const pgArray = (a) => `{${a.map((x) => (x == null ? 'NULL' : x)).join(',')}}`

/**
 * links: [{ seedNumber | legoId | phraseId, role, audioId, replace?, expectCurrent? }]
 * recordEdit: ({ scope, detail }) => eventId — the content-edit gate's req.contentEdit.record.
 */
async function linkClips({ db, courseCode, links, dryRun = false, recordEdit = null, bump = bumpCourseVersion, approval = null, connect = null, checkVoice = defaultCheckVoice }) {
  // `approval` (kai:/tom:YYYY-MM-DD:<reason>) lifts the DB human-take lock for this request only. The trigger reads a transaction-local
  // setting, which a REST (supabase-js) write cannot carry, so an approved request writes through ONE pg transaction (`connect`).
  let trigApproval = null
  try { trigApproval = triggerApprovalFor(approval) } catch (e) { return { ok: false, code: 'BAD_APPROVAL', error: e.message } }
  if (trigApproval && !connect) return { ok: false, code: 'NO_APPROVAL_PATH', error: 'approval needs a database connection for its transaction' }
  if (!Array.isArray(links) || !links.length) return { ok: false, code: 'NO_LINKS', error: 'links must be a non-empty array' }
  if (links.length > 500) return { ok: false, code: 'TOO_MANY', error: 'at most 500 links per request' }
  const results = []
  const pre = await preloadPhrases(db, courseCode, links)
  for (const link of links) results.push(await linkOne(db, courseCode, link || {}, { dryRun, checkVoice, pre }))
  const toWrite = results.filter((r) => r.ok && r.changed && !r.dryRun)
  if (!toWrite.length) return { ok: results.every((r) => r.ok), dryRun, results: results.map(strip), linked: 0 }

  const eventId = recordEdit ? await recordEdit({
    scope: {
      seed_numbers: [...new Set(toWrite.filter((r) => r.kind === 'seed').map((r) => Number(r.slot.slice(1))))],
      lego_ids: toWrite.filter((r) => r.kind === 'lego').map((r) => r.slot),
      phrase_ids: toWrite.filter((r) => r.kind === 'phrase').map((r) => r.slot),
      pod_sentence_ids: toWrite.filter((r) => r.kind === 'pod_sentence').map((r) => r.slot),
      rows: toWrite.length,
    },
    detail: { links: toWrite.map((r) => ({ slot: r.slot, role: r.role, before: r.before, after: r.audioId })) },
  }) : null

  let linked = 0
  const tx = trigApproval && !dryRun ? await beginApproved(connect, trigApproval) : null
  if (tx) console.log(`[human-take] approval by ${approverOf(approval)} on link-clip ${courseCode}: ${approval}`)
  try {
  const arrays = new Map() // `${rowId}|${col}` -> the array as this request last wrote it, so two links on one line compose
  for (const r of toWrite) {
    let u
    if (r.arrayBefore) {
      const from = arrays.get(`${r.rowId}|${r.col}`) || r.arrayBefore
      if (!from.includes(r.before)) { Object.assign(r, { ok: false, code: 'NOT_HELD', error: `${r.slot} ${r.col} no longer holds ${r.before}` }); continue }
      r.arrayFrom = from
      r.arrayNext = from.map((x) => (x === r.before ? String(r.audioId) : x))
      u = db.from(r.table).update({ [r.col]: r.arrayNext }).eq('id', r.rowId).filter(r.col, 'eq', pgArray(from))
    } else {
      const set = { [r.col]: r.audioId }
      if (eventId && STAMPS_EVENT[r.kind]) set.last_edit_event_id = eventId
      u = db.from(r.table).update(set).eq('id', r.rowId)
      u = r.before == null ? u.is(r.col, null) : u.eq(r.col, r.before)
    }
    for (const [c, v] of r.guards || []) u = v == null ? u.is(c, null) : u.eq(c, v)
    const { data, error } = tx ? await txUpdate(tx, r, eventId) : await u.select('id')
    if (error) Object.assign(r, { ok: false, code: 'WRITE_FAILED', error: error.message })
    else if (!data || !data.length) Object.assign(r, { ok: false, code: 'RACE', error: 'the slot or its words changed between read and write; nothing written' })
    else { linked++; if (r.arrayNext) arrays.set(`${r.rowId}|${r.col}`, r.arrayNext) }
  }
  if (tx) await tx.query('COMMIT')
  } catch (e) { if (tx) await tx.query('ROLLBACK').catch(() => {}); throw e } finally { if (tx && tx.end) await tx.end().catch(() => {}) }
  const contentVersion = linked ? await bump(db, courseCode, 'patch') : null
  return { ok: results.every((r) => r.ok), dryRun, eventId, contentVersion, linked, results: results.map(strip) }
}

/** Open the approved request's transaction: the grant is transaction-local (is_local=true), so it ends with COMMIT/ROLLBACK and cannot leak to another connection. */
async function beginApproved(connect, trigApproval) {
  const client = await connect()
  await client.query('BEGIN')
  await client.query(`SELECT set_config('popty.tom_human_take_approval', $1, true)`, [trigApproval])
  return client
}

const qi = (n) => `"${String(n).replace(/"/g, '""')}"`
/** The same conditional write the REST path makes, inside the approved transaction; a SAVEPOINT keeps one trigger refusal from sinking the rest. */
async function txUpdate(client, r, eventId) {
  const params = []
  const P = (v) => { params.push(v); return `$${params.length}` }
  const sets = r.arrayNext ? [`${qi(r.col)} = ${P(r.arrayNext)}::uuid[]`] : [`${qi(r.col)} = ${P(r.audioId)}`]
  if (!r.arrayNext && eventId && STAMPS_EVENT[r.kind]) sets.push(`last_edit_event_id = ${P(eventId)}`)
  const conds = [`id = ${P(r.rowId)}`]
  if (r.arrayNext) conds.push(`${qi(r.col)} = ${P(r.arrayFrom)}::uuid[]`)
  else conds.push(r.before == null ? `${qi(r.col)} IS NULL` : `${qi(r.col)} = ${P(r.before)}`)
  for (const [c, v] of r.guards || []) conds.push(v == null ? `${qi(c)} IS NULL` : `${qi(c)} = ${P(v)}`)
  await client.query('SAVEPOINT lnk')
  try {
    const { rows } = await client.query(`UPDATE ${qi(r.table)} SET ${sets.join(', ')} WHERE ${conds.join(' AND ')} RETURNING id`, params)
    await client.query('RELEASE SAVEPOINT lnk')
    return { data: rows, error: null }
  } catch (e) {
    await client.query('ROLLBACK TO SAVEPOINT lnk')
    return { data: null, error: { message: e.message } }
  }
}

const strip =({ rowId, table, col, kind, guards, arrayBefore, arrayNext, ...r }) => r

module.exports = { linkClips, slotOf }
