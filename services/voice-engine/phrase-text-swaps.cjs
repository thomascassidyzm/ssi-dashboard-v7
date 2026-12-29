// services/voice-engine/phrase-text-swaps.cjs
//
// MAKE-BEFORE-BREAK WORD CHANGES ON PRACTICE PHRASES (cs #42, Aran 2026-12-29: South "sgrifennu" -> "sgwennu").
//
// A practice phrase is heard in TWO voices, and editing its words nulls both slots. So a phrase listed here keeps its
// old words and old clips for learners while the booth shows both readers the NEW words; when both have a take of
// them, the words, the block tiles and both clips change in ONE transaction (course-edit-ops runPlans). There is one
// row throughout, never an old and a new copy side by side.
//   - `overlay(row)`: the row as the booth must see it (new words, empty target slots, pendingSwap) while the live row
//     still says the old words exactly. Any other wording = the swap is over (done, or edited since).
//   - a `pendingSwap` copy is never linked by the ordinary fill-empty linkers: a new-word clip may not sit on old words.
//   - `applyPhraseTextSwaps`: called after every booth take (recordist-queue fillSameWordsSlots); does nothing until
//     both voices have a take. Dry run, then apply; any drift refuses the lot and the old phrase stays as it was.
// To UNDO an applied swap, first remove its line from the JSON (else the next take of those words re-applies it), then
// POST the undo file to edit-batch.

const SGWENNU = require('./phrase-text-swaps-sgwennu.json')
const { spokenWordsKey } = require('../shared/spoken-words.cjs')
const { audioKeyCandidates } = require('../shared/text-normalize.cjs')

const TARGET_ROLES = ['target1', 'target2']

const PHRASE_TEXT_SWAPS = Object.freeze([SGWENNU].flatMap((set) => set.phrases.map(([phraseId, from, to]) =>
  Object.freeze({ phraseId, courseCode: set.course, from, to, word: set.word, voices: set.voices }))))
const BY_ID = new Map(PHRASE_TEXT_SWAPS.map((s) => [s.phraseId, s]))

/** The swap still waiting on this live row ({id, target_text}), or null. */
function pendingSwapFor(row) {
  const s = row && BY_ID.get(row.id)
  return s && String(row.target_text || '').trim() === s.from ? s : null
}

/** Is this phrase on the swap list at all (whatever its live words)? */
function isSwapPhrase(phraseId) { return BY_ID.has(phraseId) }

/** The row as the booth sees it. A COPY: the caller's row (cached raw reads) is never changed. */
function overlay(row) {
  const s = pendingSwapFor(row)
  return s ? { ...row, target_text: s.to, target1_audio_id: null, target2_audio_id: null, pendingSwap: true } : row
}

/** The phrase's blocks with the one word changed, as the LEGO that teaches the new word. No blocks stay no blocks. */
function swapTiles(tiles, word) {
  if (!Array.isArray(tiles)) return tiles ?? null
  return tiles.map((t) => (t && typeof t.target === 'string' && t.target.includes(word.from)
    ? { ...t, target: t.target.replace(word.from, word.to), known: word.known, legoId: word.legoId, isGhost: false }
    : t))
}

/** One swap as edit-door ops. `row` is the live row just read; `takes` = {target1, target2} clip ids. */
function swapOps(swap, row, takes) {
  const set = { target_text: swap.to }
  if (Array.isArray(row.decomposition)) set.decomposition = swapTiles(row.decomposition, swap.word)
  return [
    // Text FIRST: its trigger empties both slots, which the two links then fill (checkLink proves each clip's words).
    { op: 'phrase.update', phrase_id: swap.phraseId, set,
      expect: { target_text: row.target_text, target1_audio_id: row.target1_audio_id ?? null, target2_audio_id: row.target2_audio_id ?? null } },
    ...TARGET_ROLES.map((slot) => ({ op: 'audio.link', target: 'phrase', phrase_id: swap.phraseId, slot, audio_id: takes[slot] })),
  ]
}

/** Both readers' new lines, for 'Record these first' (booth-wanted-phrases PINNED_PHRASE_LINES). */
const SWAP_PINS = PHRASE_TEXT_SWAPS.flatMap((s) => TARGET_ROLES.map((role) => Object.freeze({
  phraseId: s.phraseId, role, voiceId: s.voices[role], text: s.to,
  pinReason: `Now ${s.word.to}, not ${s.word.from}`, pinnedAt: '2026-12-29' })))

async function defaultConnect() {
  const { Client } = require('pg')
  const client = new Client({ connectionString: require('../shared/round-index-refresh.cjs').databaseUrl(), application_name: 'popty:phrase-text-swaps' })
  await client.connect()
  return client
}

/** Each voice's newest human take of the new words; null where there is none, or that take is itself flagged. */
async function takesFor(db, swap) {
  const { data, error } = await db.from('course_audio').select('id, voice_id, created_at, rerecord_wanted')
    .eq('origin', 'human').in('voice_id', Object.values(swap.voices)).in('text_normalized', audioKeyCandidates(swap.to))
    .order('created_at', { ascending: false }).limit(50)
  if (error) throw new Error(`take lookup: ${error.message}`)
  const out = {}
  for (const role of TARGET_ROLES) {
    const newest = (data || []).find((c) => c.voice_id === swap.voices[role])
    out[role] = newest && !newest.rerecord_wanted ? newest.id : null
  }
  return out
}

/** Where one swap stands and, with `apply`, the switch itself. Throws on a failed read or a refused transaction. */
async function runSwap(db, swap, { apply, by, connect, logger }) {
  const { data: row, error } = await db.from('course_practice_phrases')
    .select('id, course_code, seed_number, target_text, target1_audio_id, target2_audio_id, decomposition').eq('id', swap.phraseId).maybeSingle()
  if (error) throw new Error(`phrase read: ${error.message}`)
  const entry = { phraseId: swap.phraseId, from: swap.from, to: swap.to, liveText: row ? row.target_text : null, takes: null, applied: false,
    state: !row ? 'missing' : pendingSwapFor(row) ? 'pending' : String(row.target_text || '').trim() === swap.to ? 'done' : 'changed' }
  if (entry.state !== 'pending') return entry
  entry.takes = await takesFor(db, swap)
  entry.ready = TARGET_ROLES.every((r) => entry.takes[r])
  if (!entry.ready || !apply) return entry

  const courseEditOps = require('../shared/course-edit-ops.cjs')
  const { recordContentEdit } = require('../shared/content-edit-log.cjs')
  const { serviceIdentity } = require('../shared/editor-identity.cjs')
  const plans = () => courseEditOps.planOps(swapOps(swap, row, entry.takes), swap.courseCode)
  await courseEditOps.runPlans({ connect, courseCode: swap.courseCode, plans: plans(), apply: false })
  const identity = serviceIdentity('booth:phrase-text-swaps')
  let eventId = null
  const out = await courseEditOps.runPlans({
    connect, courseCode: swap.courseCode, plans: plans(), apply: true,
    eventId: async () => {
      eventId = await recordContentEdit(db, {
        identity, courseCode: swap.courseCode, operation: 'update',
        surface: 'booth takes -> phrase text swap (cs #42: words and both takes change together)',
        scope: { seed_numbers: [row.seed_number], phrase_ids: [swap.phraseId], rows: 3 },
        detail: { by, old_text: swap.from, new_text: swap.to, old_clips: [row.target1_audio_id, row.target2_audio_id], new_clips: entry.takes },
      })
      return eventId
    },
  })
  if (!out.applied) throw new Error('the transaction did not commit')
  entry.applied = true
  entry.state = 'done'
  entry.eventId = eventId
  try {
    entry.undoFile = require('../shared/course-edit-undo.cjs').writeUndoFile({ courseCode: swap.courseCode, eventId, actor: identity.id, undoOps: out.undo_ops })
  } catch (e) {
    // The change is committed; its undo must not be lost with the file.
    logger.error(`[PhraseSwap] ${swap.phraseId}: undo file NOT written (${e.message}); undo ops: ${JSON.stringify(out.undo_ops)}`)
  }
  try { await require('../shared/course-version.cjs').bumpCourseVersion(db, swap.courseCode, 'patch') } catch (e) { logger.warn(`[PhraseSwap] content_version bump failed: ${e.message}`) }
  const { data: rb } = await db.from('course_practice_phrases').select('target_text, target1_audio_id, target2_audio_id').eq('id', swap.phraseId).maybeSingle()
  entry.liveText = rb ? rb.target_text : null
  entry.readbackOk = !!rb && rb.target_text === swap.to && TARGET_ROLES.every((r) => rb[`${r}_audio_id`] === entry.takes[r])
  logger[entry.readbackOk ? 'log' : 'error'](`[PhraseSwap] ${swap.phraseId}: ${entry.readbackOk ? 'switched' : 'SWITCHED BUT READBACK DIFFERS'} "${swap.from}" -> "${swap.to}" (event ${eventId}, undo ${entry.undoFile || 'in log'}; old clips kept)`)
  return entry
}

// One run at a time: two readers finishing the same phrase together would otherwise race to the same switch.
let chain = Promise.resolve()
function runSwaps(db, swaps, opts) {
  const run = chain.then(async () => {
    const out = []
    for (const swap of swaps) {
      try { out.push(await runSwap(db, swap, opts)) } catch (err) {
        opts.logger.error(`[PhraseSwap] ${swap.phraseId} NOT switched (${err.code || 'ERROR'}): ${err.message}. Takes are kept.`)
        out.push({ phraseId: swap.phraseId, applied: false, error: err.message })
      }
    }
    return out
  })
  chain = run.then(() => {}, () => {})
  return run
}

/** After a take of `text`: switch each waiting phrase of exactly those words that now has both takes. Never rejects. */
function applyPhraseTextSwaps({ db, text, by, connect = defaultConnect, logger = console }) {
  const key = spokenWordsKey(text)
  const mine = key ? PHRASE_TEXT_SWAPS.filter((s) => spokenWordsKey(s.to) === key) : []
  return mine.length ? runSwaps(db, mine, { apply: true, by, connect, logger }) : Promise.resolve([])
}

/** Every swap's state; with `apply`, also switches any whose two takes already exist (the fallback route). */
function phraseTextSwapReport(db, { apply = false, by = 'admin', connect = defaultConnect, logger = console } = {}) {
  return runSwaps(db, PHRASE_TEXT_SWAPS, { apply, by, connect, logger })
}

module.exports = { PHRASE_TEXT_SWAPS, SWAP_PINS, pendingSwapFor, isSwapPhrase, overlay, swapTiles, swapOps, applyPhraseTextSwaps, phraseTextSwapReport }
