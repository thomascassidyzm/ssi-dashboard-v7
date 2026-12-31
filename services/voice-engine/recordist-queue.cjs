/**
 * recordist-queue.cjs — the ONE recording queue, derived BY LANGUAGE.
 *
 * Tom, 2026-08-14: "we only need the PODS recorded by language, not by course
 * from now on". Human recording exists for the languages we decide we have no
 * TTS voice for; which languages those are, and who reads them, lives in ONE
 * place — the `language_recording_policy` table (ops/sql/20260814-language-
 * recording-policy.sql). There is deliberately no per-course and no per-pod
 * toggle anywhere in this file.
 *
 * WHAT A RECORDIST'S QUEUE IS
 *
 *   1. voiceId → (language, gender, dialect) from language_recording_policy.voices.
 *   2. every pod sentence in EVERY course whose canonicalLanguage(target_lang)
 *      is that language — cym_n_for_eng and cym_s_for_eng are one Welsh queue,
 *      not two.
 *   3. kept when the sentence's speaker maps, through that course's own
 *      voice_config.podCast, to the recordist's GENDER, AND the course's own
 *      dialect is the recordist's dialect. Gender is not the voice id: a course
 *      cast naming human_aran_cym_s and a policy naming human_aran_cym_n are the
 *      same man reading Welsh.
 *
 *      DIALECT IS THE SECOND FILTER (Tom, 2026-08-19). Rule 2 is what makes one
 *      Welsh queue out of two Welsh courses, and until this filter existed that
 *      was the whole story: 197 SOUTHERN pod lines sat in the two NORTHERN
 *      speakers' lists, waiting to be read in the wrong accent, and nothing
 *      flagged it because the queue was working exactly as built
 *      (docs/welsh-south-pulled-from-northern-queues-2026-08-19.md). The fix is
 *      not to split the queue by course — cym_n and cym_s still share one, and
 *      still collapse a shared line into one recording. It is that a line's
 *      DIALECT, a durable fact of the course's content (`courses.dialect`), must
 *      equal the reading voice's own dialect tag.
 *
 *      Dialect is NOT keyed on the casting. Reading it off "who is cast" is what
 *      re-encodes the course fact indirectly, and that indirection is the
 *      original bug: cym_s_for_eng was cast to Aran and Catrin, so by that logic
 *      it WAS Northern. The course says what it is; the cast does not.
 *
 *      Every language but Welsh has one dialect and every one of its courses and
 *      voices carries the same default tag, so the match is trivially true and
 *      this changes nothing for them — a no-op by construction, not by a special
 *      case (services/shared/dialect.cjs).
 *   4. COLLAPSED BY CLIP IDENTITY. A clip's identity is
 *      (language, text_normalized, voice_id) — services/shared/clip-identity.cjs
 *      — and course_code is not in it here BY DESIGN: the same sentence in three
 *      courses is ONE recording. That collapse is the entire point of the
 *      canonical identity work; without it a recordist reads the same line
 *      three times.
 *   5. recorded = a course_audio row exists under (language, text_normalized,
 *      voice) for ANY spelling of that voice. Aran's 111 Welsh takes are split
 *      across human_aran_cym_n and human_aran_cym_n_2; a lookup that asks for
 *      one spelling would ask him to record 42 clips he has already given us.
 *      Reads widen, writes narrow (services/shared/clip-identity-lookup.cjs).
 *   6. A WANT IS A MARK, NEVER A REASON TO SERVE A RECORDED LINE AGAIN (Tom,
 *      2026-09-11, after Aran was served ~150 lines he had already read). From
 *      2026-08-16 to 2026-09-11 a want made a recorded line outstanding; that
 *      was the third state, and it is gone: `recorded` is decided by
 *      take-selection.cjs from the slots and the stored takes alone. A want is
 *      still carried on the wire (unmasked for Tom's coverage page, masked on
 *      the artist's) so nothing about it is destroyed — it just moves no line.
 *      Two places carry a want, and both are still read:
 *        - listening_pod_sentences.rerecord_wanted — {kind: voiceId}, the pod
 *          line's own flag, shared with the per-course studio (pods-plan.cjs)
 *          so the two surfaces cannot disagree about what is outstanding;
 *        - course_audio.rerecord_wanted — the clip's flag, which is the only
 *          one that can reach content types that are not pod dialogue.
 *
 *   7. SEED SENTENCES — the third source (2026-09-02). A seed sentence
 *      (course_seeds) is a real audio unit: the row carries its own
 *      known_audio_id / target1_audio_id / target2_audio_id and the player walks
 *      the table directly. Welsh North is at 2.8% on that column — 649 of 668
 *      seeds have no target1 take — because it cannot fall back on TTS. Seeds
 *      ride source (2)'s precedent rather than a bespoke path.
 *
 *      CAST, NEVER GUESSED. A pod line knows who reads it because the pod has a
 *      SPEAKER and voice_config.podCast maps that speaker to a gender. A seed
 *      sentence has no speaker. So it is cast from the course's own
 *      voice_config.voices.target1/.target2 — the same slots the rest of the
 *      pipeline reads — and a course that casts no human voice for a role puts
 *      its seeds in NOBODY's queue and counts as `uncast`. That is the rule this
 *      file already applies to a pod speaker with no cast entry, and it matters:
 *      cym_n_for_eng currently casts neither target slot, and inventing a rule
 *      ("the man takes target1") would hand 649 lines to somebody nobody chose.
 *
 * TARGET SIDE ONLY — WITH ONE EXCEPTION, AND IT STOPS AT THE TEST FIXTURE.
 * The known side of every one of these courses is English, 'eng' is not
 * human_only, and so it never enters a queue. known_text rides along on each
 * line as the recordist's crib, never as something to record.
 *
 * Tom, 2026-09-02: "just so I can record the English and perhaps also record the
 * X." So on a TEST FIXTURE course — and only there, checked by
 * isTestFixtureCourse() below, server-side, because the booth is a no-login
 * surface — a seed's KNOWN side also enters the queue, as a role:'known' line
 * that links course_seeds.known_audio_id. No live language gains a known-side
 * queue: not Welsh, not any other. The exception exists so the process can be
 * driven end to end by one person on a course with no learners.
 *
 * A speaker with no podCast gender entry is NOT guessed at and NOT silently
 * dropped: it lands in neither queue and is counted as `uncast` on the coverage
 * endpoint, where a human can see it and cast it.
 */

'use strict'

const { withoutRetired } = require('../shared/policy-voice-patch.cjs')
const { canonicalLanguage, canonicalVoiceId, tryCanonicalVoiceId } = require('../shared/clip-identity.cjs')
const { writeOrSwapClip } = require('../shared/audio-revision-swap.cjs')
const { voiceSpellings } = require('../shared/clip-identity-lookup.cjs')
const { normalizeForDb, normalizeForAudio, audioKeyCandidates } = require('../shared/text-normalize.cjs')
const { canonicalSpeakerName } = require('./pods-registration.cjs')
const { declaredCastEntry } = require('./pod-declared-cast.cjs')
const { canonicalDialect, courseDialect, bucketKey } = require('../shared/dialect.cjs')
const { isLineRecorded, wordKeys } = require('./take-selection.cjs')
const { spokenWordsKey, sameSpokenWords } = require('../shared/spoken-words.cjs')
const { soloReaders, isSoloReaderPod } = require('../shared/pod-solo-readers.cjs')
const { buildLegoQuarry, DEFAULT_MAX_SEED } = require('./lego-quarry.cjs')
const phraseQueue = require('./phrase-queue.cjs')
const { isReplaceableStandIn, isCloneStandInCourse, isReplaceablePodStandIn } = require('../shared/aran-clone-standin.cjs')
const introPieces = require('./intro-piece-lines.cjs')
const englishLegos = require('./english-lego-lines.cjs')
const videoVoiceovers = require('./video-voiceover-lines.cjs')
// The Health card's scenes (cs #851, health-card.cjs): Scene 1's intros and Welsh pieces, read by the pod line's own reader.
const healthCard = require('./health-card.cjs')
const podEnglish = require('./pod-english-lines.cjs')
const podSplitCuts = require('./pod-english-split-cuts.cjs')
const { linkClips } = require('../shared/link-clip.cjs')
const { isHumanClip } = require('../shared/human-take-guard.cjs')
const { recordContentEdit } = require('../shared/content-edit-log.cjs')
const { seedTextGrant, seedTextGrantApplies } = require('./seed-text-grant.cjs')
const { serviceIdentity } = require('../shared/editor-identity.cjs')
const podTextSwaps = require('./pod-text-swaps.cjs')
const phraseTextSwaps = require('./phrase-text-swaps.cjs')
const wantedPhrases = require('./booth-wanted-phrases.cjs')
const introSentences = require('./intro-sentence-lines.cjs')
const encouragementLines = require('./encouragement-lines.cjs')
const { primaryPhraseCourse, phraseTrackKey } = require('./booth-home.cjs')
const langService = require('../language-code-service.cjs')
// List building only: a path that links or replaces a clip calls the plain reader and gets the live row (cs #450).
const { clipFactsById, clipFactsThroughTake, clipFactsLookAgain } = require('./clip-facts.cjs')

/**
 * THE QUEUE'S OWN CACHE — one in-process read of `buildLanguageLines` per
 * language, held for a short safety window (recordist-queue-cache.cjs) rather
 * than re-earned on every request.
 *
 * `buildLanguageLines` re-reads every pod sentence, seed and clip pointer of a
 * language on EVERY call — deliberate, because "never serve a row older than
 * the last write" was the whole point. But that made every queue load a cold
 * 2-10s full-language read, and a recordist opening the booth during that
 * window got a 502. So: cache the RESULT, keyed by (language, quarryMaxSeed),
 * and invalidate it EXPLICITLY at every write path that can change what this
 * read returns — a pod sentence edit, a take landing, a re-record want
 * clearing, a cast change. A write this process makes is never stale for more
 * than the time it takes to invalidate; a write some OTHER process makes
 * (a tool script, Camberley) is caught by the 60s safety TTL. The guarantee
 * that must hold: no in-process write is ever served stale.
 *
 * Split into its own module (rather than living here) because pods-
 * registration.cjs — a writer this file itself requires for
 * canonicalSpeakerName — needs to invalidate it too, and requiring back into
 * this file would be a cycle.
 */
const { invalidateLanguageQueueCache, cachedLanguageLines: cachedRead, inHumanRequest } = require('./recordist-queue-cache.cjs')

function cachedLanguageLines(db, language, { quarryMaxSeed, cache } = {}) {
  return cachedRead(db, language, quarryMaxSeed, () => buildLanguageLines(db, language, { quarryMaxSeed, cache }))
}

/**
 * Is this course a TEST FIXTURE rather than something a learner is being served?
 *
 * Tom's standing ruling on the zzz courses: "it is a TEST course so it can have
 * any rules we like." That relaxation is for CONTENT and PEDAGOGY rules only —
 * consent and data safety bind everywhere — and the one thing hanging off it
 * here is inline text editing from the recording booth (2026-09-02). Editing a
 * LIVE pod line in place is forbidden by the content-change migration protocol
 * (docs/pods/pod-migration-protocol.md): progress is filed under a sentence's
 * slot, so an in-place edit silently credits a learner with a sentence they
 * never heard. A test fixture has no learners, so on a test fixture that
 * objection does not exist.
 *
 * The `zzz_` prefix IS the estate's test-course convention, and it is checked
 * SERVER-SIDE on every write: the booth is a no-login surface, so a client-side
 * flag would be a suggestion, not a gate.
 */
function isTestFixtureCourse(courseCode) {
  return /^zzz_/.test(String(courseCode || ''))
}

/** Display name for a canonical database_code, falling back to the code itself. */
function languageName(language) {
  try {
    return langService.getName(language) || language
  } catch {
    return language
  }
}

/**
 * ONE READ PER REQUEST, not one read per caller.
 *
 * `courses` and `language_recording_policy` are small reference tables that this
 * module re-reads from scratch every time any of its helpers needs them. In a
 * single /api/recording/coverage build that came to EIGHT reads of `courses`
 * and EIGHT of `language_recording_policy` — 16 of the request's 47 database
 * round-trips fetching bytes it already had, at ~100-200ms of Supabase latency
 * each. Nothing in that request could have changed either table.
 *
 * The cache is created by the top-level builder and lives exactly as long as
 * one call, so it can never serve a stale row to a later request: pass no cache
 * and every read happens exactly as it did before. The PROMISE is what is
 * stored, not the result, so two callers that ask at the same moment join one
 * read rather than racing two.
 */
function memoRead(cache, key, read) {
  if (!cache) return read()
  if (!cache.has(key)) cache.set(key, read())
  return cache.get(key)
}

/**
 * Every course whose TARGET language canonicalises to `language`.
 * Canonicalisation is JS-side (clip-identity.cjs owns it), so this reads the
 * course list once and filters in memory rather than guessing in SQL.
 */
async function coursesForLanguage(db, language, { cache } = {}) {
  const { data, error } = await memoRead(cache, 'courses:list', () => db
    .from('courses')
    // `dialect` rides along on every read of this list: it is a property of the
    // course's content, and every consumer here routes on it.
    .select('course_code, target_lang, known_lang, voice_config, dialect'))
  if (error) throw new Error(`course list failed: ${error.message}`)
  // IN COURSE-CODE ORDER, never the order the rows come back in (job #823). A sentence shared by
  // two courses is read once and sits on the card of the first course this list names, so an
  // unordered read moved 304 of Aran's North sentences between cards when a course row was
  // updated and the queue rebuilt (15 Oct, after the 15:49 UTC restart). Which card a line sits
  // on is display only: whether it is recorded is decided over every copy, whatever the order.
  return (data || []).filter((c) => {
    try {
      return canonicalLanguage(c.target_lang) === language
    } catch {
      return false
    }
  }).sort((a, b) => (a.course_code < b.course_code ? -1 : a.course_code > b.course_code ? 1 : 0))
}

/**
 * Merge every course's voice_config.podCastAliases into one
 * canonical voice id → [older spellings] map.
 *
 * cym_n_for_eng carries {"human_aran_cym_n": ["human_aran_cym_n_2",
 * "human_aranv3_cym_n"], ...}. The map is estate-wide because a recordist's
 * link is estate-wide: Aran's old per-course link must keep resolving to him.
 */
async function loadAliasMap(db, { cache } = {}) {
  const { data, error } = await memoRead(cache, 'courses:voiceConfig',
    () => db.from('courses').select('course_code, voice_config'))
  if (error) throw new Error(`alias map load failed: ${error.message}`)
  const map = new Map()
  for (const row of data || []) {
    const aliases = row.voice_config && row.voice_config.podCastAliases
    if (!aliases || typeof aliases !== 'object') continue
    for (const [canonical, list] of Object.entries(aliases)) {
      const set = map.get(canonical) || new Set()
      for (const a of Array.isArray(list) ? list : []) set.add(a)
      map.set(canonical, set)
    }
  }
  return map
}

/** All policy rows, newest schema shape: {language, human_only, voices, notes}. */
// A RETIRED SLOT (voices[slot].active === false, job #410) is invisible to every
// reader of this function — queue, link, email login, coverage — so a retired
// recordist cannot be handed a line. Only the admin policy list asks for
// `includeRetired`, so it can show the slot and round-trip it. Takes are never touched.
async function loadPolicies(db, { humanOnlyOnly = false, cache, includeRetired = false } = {}) {
  const { data, error } = await memoRead(cache, `policies:${humanOnlyOnly}`, () => {
    let q = db.from('language_recording_policy').select('*').order('language')
    if (humanOnlyOnly) q = q.eq('human_only', true)
    return q
  })
  if (error) throw new Error(`language_recording_policy read failed: ${error.message}`)
  if (includeRetired) return data || []
  return (data || []).map((row) => (row && row.voices ? { ...row, voices: withoutRetired(row.voices) } : row))
}

/**
 * Resolve a link's :voiceId to the person behind it.
 *
 * LINK IS IDENTITY: there is no login here. The voice id in the URL IS the
 * claim, and it is checked against language_recording_policy — the only place
 * that says who reads a language. Alias spellings resolve to their canonical
 * voice so a link handed out weeks ago still opens the right queue.
 *
 * @returns {Promise<null | {voiceId, displayName, email, gender, language, languageName, spellings: string[]}>}
 */
async function resolveRecordist(db, voiceIdParam, { cache, course } = {}) {
  const asked = String(voiceIdParam || '').trim()
  if (!asked) return null

  const [policies, aliasMap] = await Promise.all([loadPolicies(db, { cache }), loadAliasMap(db, { cache })])

  // An alias in the URL → the canonical voice it stands for.
  let canonical = asked
  for (const [canon, aliases] of aliasMap.entries()) {
    if (aliases.has(asked)) { canonical = canon; break }
  }

  for (const policy of policies) {
    const voices = policy.voices || {}
    // The key is a SLOT, not the gender. It was the gender when a language could
    // hold one voice per gender; a two-dialect language holds four, so the slot
    // is spelt 'm' / 'f' for the single-dialect default and 'm:south' / 'f:south'
    // when it has to be distinguished. The authoritative gender and dialect are
    // the entry's own fields — `gender` falls back to the slot's leading token
    // precisely so every row written before this change keeps meaning what it
    // meant, including Finnish's free-form 'test' slot.
    for (const slot of Object.keys(voices)) {
      const entry = voices[slot] || {}
      if (!entry.voiceId) continue
      const gender = String(entry.gender || slot.split(':')[0] || '').toLowerCase()
      const dialect = canonicalDialect(entry.dialect)
      // The policy row's own `aliases` are the FIRST source of truth — the
      // per-language decision lives in one table, so the older spellings of a
      // recordist's voice belong beside the voice, not scattered per course.
      // voice_config.podCastAliases is still merged in, because links handed
      // out before the policy existed must keep opening the right queue.
      const declared = new Set(Array.isArray(entry.aliases) ? entry.aliases : [])
      const matches = entry.voiceId === canonical || entry.voiceId === asked ||
        declared.has(asked) || (aliasMap.get(entry.voiceId) || new Set()).has(asked)
      if (!matches) continue
      // The policy's declared aliases, unioned with the course-derived ones, for
      // THIS voice only. Built as a fresh one-entry map rather than written back
      // into aliasMap: under `cache` that map is shared with the next voice
      // resolved in the same request, and a shared map that each caller edits is
      // how one recordist's aliases end up widening another's clip lookup. The
      // union is identical to what the write-back produced, and it was never
      // read again within a call.
      const merged = new Map([[entry.voiceId,
        new Set([...(aliasMap.get(entry.voiceId) || []), ...declared])]])
      return {
        voiceId: entry.voiceId,
        displayName: entry.name || entry.voiceId,
        email: entry.email || null,
        gender,
        dialect,
        slot,
        language: policy.language,
        languageName: languageName(policy.language),
        humanOnly: !!policy.human_only,
        spellings: recordedSpellings(entry.voiceId, merged),
        // A CAST-ON-ONLY reader is confined to the courses its castOn names, at
        // every door that already confines a cast-only voice (castCourses):
        // the queue's course list, the booth arrival, the re-record take.
        ...(entry.onlyCastOn === true
          ? { castCourses: [...new Set([...castOnEntries(entry.castOn).map((c) => c.courseCode), ...podEnglish.podEnglishOnEntries(entry.podEnglishOn)])] }
          : {}),
      }
    }
  }
  return resolveCastOnlyRecordist(db, asked, canonical, aliasMap, { cache, course })
}

/**
 * A COMMUNITY VOICE: cast on a course by its editor (voice_config.podCast) and
 * named by NO language_recording_policy row - the normal case for a brand-new
 * community language, which has no policy row at all. Job #311 left this as
 * an honest gap: such a voice 404'd at the link and was dropped by the email
 * login alike. It is admitted here, by the ONE resolver both doors call, so
 * the doors still cannot disagree - and it is admitted to ITS CAST COURSES
 * ONLY (`castCourses`): a podCast grant is per course, never language-wide,
 * and buildQueue / the take route / castingForEmail all read that list.
 *
 * `course` is the link's ?course= and only picks which cast entry anchors the
 * answer (language, dialect, gender) when the voice is cast on several
 * courses; it never widens or narrows `castCourses`.
 */
async function resolveCastOnlyRecordist(db, asked, canonical, aliasMap, { cache, course } = {}) {
  const { data, error } = await memoRead(cache, 'courses:list', () => db
    .from('courses')
    .select('course_code, target_lang, known_lang, voice_config, dialect'))
  if (error) throw new Error(`course list failed: ${error.message}`)
  const hits = []
  for (const c of data || []) {
    for (const entry of Object.values((c.voice_config && c.voice_config.podCast) || {})) {
      if (!entry || typeof entry !== 'object' || !entry.voiceId) continue
      const matches = entry.voiceId === canonical || entry.voiceId === asked ||
        (aliasMap.get(entry.voiceId) || new Set()).has(asked)
      if (matches) hits.push({ course: c, entry })
    }
  }
  if (!hits.length) return null
  const anchor = (course && hits.find((h) => h.course.course_code === course)) || hits[0]
  const langOf = (c) => { try { return canonicalLanguage(c.target_lang) } catch { return null } }
  const language = langOf(anchor.course)
  if (!language) return null
  const voiceId = anchor.entry.voiceId
  const castCourses = [...new Set(hits
    .filter((h) => h.entry.voiceId === voiceId && langOf(h.course) === language)
    .map((h) => h.course.course_code))]
  const withEmail = hits.find((h) => h.entry.voiceId === voiceId && h.entry.email)
  return {
    voiceId,
    displayName: anchor.entry.name || voiceId,
    email: withEmail ? withEmail.entry.email : null,
    // The cast entry's gender is what buckets the lines (buildLanguageLines),
    // so it is the recordist's gender too. An entry with no gender has no
    // lines it can be handed - its booth is honestly empty, not 404.
    gender: String(anchor.entry.gender || '').toLowerCase(),
    dialect: courseDialect(anchor.course),
    slot: null,
    language,
    languageName: languageName(language),
    humanOnly: false,
    spellings: recordedSpellings(voiceId, aliasMap),
    castCourses,
  }
}

/**
 * THE LINES THAT ARE THIS VOICE'S, across every bucket of the language: a line
 * belongs to the recordist whose voice id owns it (lineVoiceId), and to nobody
 * else. One rule for a policy voice and a cast-only voice alike -- gender and
 * dialect decided which voice OWNS the line when it was built, and play no
 * part in handing it out. A line nobody owns is in no queue.
 */
function linesForVoice(language, recordist) {
  const out = []
  for (const lines of language.byBucket.values()) {
    for (const line of lines) {
      if (line.voiceId && recordist.spellings.includes(line.voiceId)) out.push(line)
    }
  }
  return out
}

/**
 * Which recording voices belong to a LOGGED-IN Popty identity.
 *
 * The link-is-identity surface (/r/:voiceId) needs no login, but a recordist who
 * signs in should not have to hold a link to find their own work. The mapping
 * from a person to a voice is already modelled, in three places, and all are
 * real: `dashboard_users.voice_id` is the login's own voice (Catrin),
 * `language_recording_policy.voices[slot].email` is the language's record of who
 * reads it (Aran, whose dashboard row is an admin with no voice_id), and a
 * course's `voice_config.podCast[speaker].email` is where a community editor
 * wrote the address. None alone covers everybody, so this reads all three.
 *
 * WHO SAID SO IS PART OF THE ANSWER (foreign-eyes finding, 2026-09-12). The
 * three sources carry very different authority: the policy row is the
 * language's own record, written by an admin; a podCast entry is written by
 * the editor of ONE course, and the users-page row the cast save provisions
 * (pods-router provisionCastMembers) copies that entry's voiceId into
 * `dashboard_users.voice_id`. Handing back an untagged union let an editor who
 * cast a policy voice under a second email hand that email every course of the
 * language (casting-rights castingForEmail's language-wide grant). So each
 * voice comes back with `castVia`, naming which source(s) produced it:
 *   - castVia.policy   : a policy slot names THIS email for the voice
 *   - castVia.login    : dashboard_users.voice_id on THIS email's row
 *   - castVia.podCast  : the course codes whose podCast names THIS email
 * Only `policy` is a language-wide claim; casting-rights confines the others.
 *
 * Every candidate is then resolved through resolveRecordist, which is the ONE
 * gate on whether a voice is live: a stale dashboard_users.voice_id naming a
 * voice no policy mentions resolves to null and is dropped, so this can never
 * conjure a queue the recordist surface itself would 404.
 *
 * @returns {Promise<Array>} resolveRecordist shapes plus `castVia`, deduped by voiceId
 */
async function voicesForEmail(db, email) {
  const norm = String(email || '').trim().toLowerCase()
  if (!norm) return []
  // ONE READ PER TABLE PER CALL (cs #910·AO): every candidate voice used to re-read the policy
  // table and the whole course list (voice_config included) one after another, so a login holding
  // several voices waited several full round-trips before the navbar could show its Recording
  // link. A per-call cache (memoRead) lives exactly as long as this call — never a stale row later.
  const cache = new Map()

  /** voiceId (as written) → { login, policy, podCast: Set<courseCode> } */
  const candidates = new Map()
  const tag = (voiceId) => {
    if (!candidates.has(voiceId)) candidates.set(voiceId, { login: false, policy: false, podCast: new Set() })
    return candidates.get(voiceId)
  }

  // 1. the login's own voice. `ilike` because dashboard_users.email is stored
  //    as typed (Eoghan's row is mixed-case) while a JWT email arrives lowercased.
  const { data: rows, error } = await db
    .from('dashboard_users').select('voice_id').ilike('email', norm)
  if (error) throw new Error(`dashboard_users read failed: ${error.message}`)
  for (const row of rows || []) if (row.voice_id) tag(row.voice_id).login = true

  // 2. every policy voice that names this person.
  for (const policy of await loadPolicies(db, { cache })) {
    const voices = policy.voices || {}
    for (const slot of Object.keys(voices)) {
      const entry = voices[slot] || {}
      if (!entry.voiceId) continue
      if (String(entry.email || '').trim().toLowerCase() === norm) tag(entry.voiceId).policy = true
    }
  }

  // 3. every course cast (voice_config.podCast) that names this person by
  //    email. ONE IDENTITY, TWO DOORS (Tom, 2026-09-12): the editor of a
  //    community course casts a person into a role and sends them a link; the
  //    same person may instead sign in by email. Both must land in the same
  //    booth as the same voice, and the casting is where the editor wrote the
  //    email - so it is read here, not only from the users-page row the cast
  //    save happens to provision. Still resolved through resolveRecordist
  //    below, which admits a cast voice the policy does not name to ITS CAST
  //    COURSES ONLY (castCourses), exactly as the link (/r/:voiceId) does:
  //    the two doors cannot disagree. Tagged with the course, because that
  //    is the only course this entry speaks for.
  const { data: courses, error: cErr } = await memoRead(cache, 'courses:voiceConfig',
    () => db.from('courses').select('course_code, voice_config'))
  if (cErr) throw new Error(`course list failed: ${cErr.message}`)
  for (const c of courses || []) {
    const podCast = c.voice_config && c.voice_config.podCast
    for (const entry of Object.values(podCast || {})) {
      if (!entry || typeof entry !== 'object' || !entry.voiceId) continue
      if (String(entry.email || '').trim().toLowerCase() === norm) tag(entry.voiceId).podCast.add(c.course_code)
    }
  }

  const out = []
  const byVoice = new Map()
  const entries = [...candidates]
  const resolved = await Promise.all(entries.map(([voiceId]) => resolveRecordist(db, voiceId, { cache })))
  for (const [i, [, via]] of entries.entries()) {
    const recordist = resolved[i]
    if (!recordist) continue
    // An alias spelling and its canonical voice are ONE voice: merge the tags.
    let held = byVoice.get(recordist.voiceId)
    if (!held) {
      held = { ...recordist, castVia: { login: false, policy: false, podCast: [] } }
      byVoice.set(recordist.voiceId, held)
      out.push(held)
    }
    held.castVia.login = held.castVia.login || via.login
    held.castVia.policy = held.castVia.policy || via.policy
    held.castVia.podCast = [...new Set([...held.castVia.podCast, ...via.podCast])]
  }
  return out
}

/**
 * Every voice_id spelling a stored clip of this recordist might carry.
 *
 * Three sources, all read-side only (nothing here is ever written):
 *   - the canonical id and its bare/prefixed twins (voiceSpellings)
 *   - the podCastAliases this estate records for it
 *   - each alias's own twins
 * Missing one of these is not cosmetic: it is a recordist being asked to
 * re-read clips they already recorded.
 */
function recordedSpellings(voiceId, aliasMap) {
  const out = new Set(voiceSpellings(voiceId))
  for (const alias of aliasMap.get(voiceId) || []) {
    for (const s of voiceSpellings(alias)) out.add(s)
  }
  return [...out]
}

/**
 * The cast entry governing a pod sentence, by the same rule the recording path
 * uses (pods-registration.resolvePodCastVoiceId): canonical speaker name first,
 * raw key as the safety net.
 */
/**
 * THE VOICE A LINE BELONGS TO -- the middle term of the one propagation key.
 *
 * Tom, 2026-09-12 12:08Z: "human recorded languages are ok to propagate across
 * because IF the text is the same then the voice selected will be the same
 * won't it? E.g. Macedonian for either target or known, for main course content
 * or for pods, will always be the same line for the male voice and the female
 * voice. I guess we probably should be a little more definite about this."
 *
 * So the unit a take stands for is (language, voice id, text). A take by voice
 * V of text T fills every course, side and pod line of the language whose text
 * is T and whose cast voice is V -- and nothing cast to any other voice, however
 * alike in gender. Gender is a property of the voice, never a key: that is what
 * lets a second voice of the same gender arrive later (a second female
 * Macedonian) without a redesign, because a different voice id simply does not
 * propagate into the first one's lines. Before this there were two rules --
 * policy voices collapsed by language+gender+dialect+text, cast-only voices by
 * cast voice id -- and one of them stopped being true the day a language got
 * two voices of one gender.
 *
 * Resolution, in order:
 *  1. the cast entry names a voice id the policy knows: that policy voice --
 *     unless the COURSE's dialect is not that voice's, in which case the policy
 *     voice of the course's own dialect and that gender carries it, or nobody.
 *     That is Tom's 2026-08-19 ruling kept whole: the dialect comes from the
 *     course, never from who is cast on it (cym_s_for_eng named the Northern
 *     man in its own cast and its 197 lines were still Southern work);
 *  2. the cast entry names a voice id the policy does not know: a community
 *     voice, cast per course, and its own key;
 *  3. the cast entry names only a gender: the language policy names which
 *     voice carries that (dialect, gender) -- NAMING is the policy's one job,
 *     the policy row is never itself the key;
 *  4. nobody: null. The line is unrouted and appears in no queue.
 */
function lineVoiceId(entry, register, dialect) {
  const declared = entry && entry.voiceId ? String(entry.voiceId).trim() : ''
  const courseDialectKey = canonicalDialect(dialect)
  const owner = declared ? register.aliasOwner.get(declared) : null
  if (declared && !owner) return declared
  const gender = owner
    ? owner.gender
    : (entry && entry.gender ? String(entry.gender).toLowerCase() : '')
  if (owner && canonicalDialect(owner.dialect) === courseDialectKey) return owner.voiceId
  if (!gender) return null
  const policy = register.policyByBucket.get(bucketKey(courseDialectKey, gender))
  return policy ? policy.voiceId : null
}

/**
 * One queue line per (voice, text): every copy of one text owned by one voice
 * collapses into one recording. A line nobody owns collapses only with the
 * unowned copies in its own (dialect, gender) bucket, as it always did.
 */
function voiceTextKey(voiceId, bucket, text) {
  return `${voiceId || `?${bucket}`}\u0000${normalizeForDb(text)}`
}

/**
 * The language's voice register, built once per read: its policy voices, the
 * owner of every spelling any of them answers to (policy aliases AND every
 * course's podCastAliases -- reads widen, as recordedSpellings does), and
 * which policy voice carries each (dialect, gender).
 */
async function voiceRegister(db, language, { cache } = {}) {
  const [policies, courseAliases] = await Promise.all([loadPolicies(db, { cache }), loadAliasMap(db, { cache })])
  const policy = policies.find((row) => {
    try { return canonicalLanguage(row.language) === language } catch { return false }
  })
  const policyVoices = policyVoiceList(policy)
  const aliasOwner = new Map()
  const policyByBucket = new Map()
  const spellings = new Set()
  for (const v of policyVoices) {
    aliasOwner.set(v.voiceId, v)
    for (const a of v.aliases || []) aliasOwner.set(a, v)
    for (const a of courseAliases.get(v.voiceId) || []) aliasOwner.set(a, v)
    // First named wins, so a second voice of one gender added to the policy
    // later never silently takes over the lines the first was carrying.
    const bucket = bucketKey(v.dialect, v.gender)
    // A cast-on-only reader carries no (dialect, gender) by default — see
    // policyVoiceList. It owns its own spelling and nothing else.
    if (v.gender && !v.onlyCastOn && !policyByBucket.has(bucket)) policyByBucket.set(bucket, v)
  }
  for (const [spelling] of aliasOwner) spellings.add(spelling)
  return { policy, policyVoices, aliasOwner, policyByBucket, spellings }
}

/**
 * Whose voice a wanted re-record needs. A want states a GENDER, not a voice
 * (rerecord_wanted.voice_gender): the policy names which voice carries it; on a
 * course with no policy, the course's own cast does, provided it casts exactly
 * one voice of that gender. Two, and the want is nobody's to guess.
 */
function wantVoiceId(course, register, gender) {
  const policy = register.policyByBucket.get(bucketKey(courseDialect(course), gender))
  if (policy) return policy.voiceId
  const podCast = (course.voice_config && course.voice_config.podCast) || {}
  const ids = new Set()
  for (const entry of Object.values(podCast)) {
    if (!entry || !entry.voiceId) continue
    if (String(entry.gender || '').toLowerCase() !== gender) continue
    ids.add(lineVoiceId(entry, register, courseDialect(course)))
  }
  return ids.size === 1 ? [...ids][0] : null
}

/**
 * THE VOICE A FLAGGED CLIP BELONGS TO -- the re-record route's half of the one
 * key (job #351). A course_audio row carries its own voice_id: any spelling the
 * register knows resolves to that policy voice; a spelling it does not know is
 * a community voice and its own key. Narration and encouragement are stored
 * under the shared untagged 'human' bucket (a placeholder, not a voice), and
 * for those the WANT names a gender and the register names who carries it
 * (wantVoiceId) -- the same rule the queue's second source routes them by.
 * Null means nobody can be named: the queue never offered the clip and the
 * route falls back to its language and course gates alone.
 */
function clipVoiceId(clip, course, register) {
  const named = wantNamedVoiceId(clip, register)
  if (named) return named
  const stored = String(clip && clip.voice_id ? clip.voice_id : '').trim()
  if (tryCanonicalVoiceId(stored)) {
    const owner = register.aliasOwner.get(stored)
    return owner ? owner.voiceId : stored
  }
  const want = clip && clip.rerecord_wanted && typeof clip.rerecord_wanted === 'object' ? clip.rerecord_wanted : null
  const gender = String(want && want.voice_gender ? want.voice_gender : '').toLowerCase()
  if (gender !== 'm' && gender !== 'f' || !course) return null
  return wantVoiceId(course, register, gender)
}

/**
 * A WANT THAT NAMES ITS READER (cs #207·AI, Kai 16 Nov: the cym_n angry-eyes English cues and intro
 * "on Aran's booth"). rerecord_wanted.voice_id, when it is a spelling of one of THIS register's
 * policy voices, is the owner, ahead of the clip's stored voice and the want's gender. It is how an
 * English clip of a Welsh course reaches the English reader the course is cast on: neither the
 * stored voice (a clone, legacy_import, or the Welsh artist's id) nor a gender can name a cast-on-only
 * reader. A name another register does not know falls through, so nothing reaches anyone unnamed.
 */
function wantNamedVoiceId(clip, register) {
  const want = clip && clip.rerecord_wanted && typeof clip.rerecord_wanted === 'object' ? clip.rerecord_wanted : null
  const entry = want && typeof want.voice_id === 'string' ? register.aliasOwner.get(want.voice_id.trim()) : null
  return entry ? entry.voiceId : null
}

// `podId` (optional): a pod listed in pod-declared-cast.cjs is cast by its own speaker list
// wherever the course cast names nobody for the speaker (the South health pod, job #348·AN).
function castEntryFor(podCast, speaker, podId) {
  const cast = podCast ? (podCast[canonicalSpeakerName(speaker)] || podCast[speaker] || null) : null
  return cast || declaredCastEntry(podId, speaker)
}

/**
 * Does this pod sentence want its TARGET track recorded again?
 *
 * listening_pod_sentences.rerecord_wanted is {kind: voiceId} — e.g.
 * {"target": "human_aran_cym_n"}. Only the target track is ever read here: the
 * known side of every human_only course is English and never enters a queue
 * (see the header). Voice-blind on purpose — the queue is already partitioned
 * by the CAST's gender, and a want written against an older spelling of the
 * same person's voice must not be lost to a string comparison.
 */
/**
 * A NAMED RE-QUEUE GRANT on a clip's want: {..., requeue_for: '<voiceId>', requeue_by: '<who>'}.
 *
 * Tom's rulings of 2026-09-02 and 2026-09-11 stand: a want is a MARK, hidden from the reader,
 * and never moves a recorded line back onto a booth list. This is not a loosening of that; it is
 * a separate, explicit act. Kai 2026-11-03 (job #646, edit event 15f50b4b, authority
 * r-2026-10-30-kai-can-authorise-any-audio-work): seven of Eleri's cym_s Pod 1 takes are faulty
 * and must go back on HER list. A grant names the reader and who granted it, sits on the one clip
 * that serves the line, and retires itself: the reader's new take writes rerecord_wanted: null on
 * that clip (propagate/swap below), so the line is recorded again the moment she records it.
 * A want with no grant behaves exactly as before.
 */
/** The card of re-record wants marked `pin_top` (cs #65·AO): drawn first on the booth home. */
const PINNED_KIND = 'pinned'

/** A pin's reason, as the booth shows it under the line: the want's own `reason`, trimmed, or null (cs #633·AQ). */
function pinReasonOf(want) {
  const r = want && typeof want.reason === 'string' ? want.reason.trim() : ''
  return r || null
}
/** A pin's date: the want's `pinned_at` when it is a real ISO date, else null — never guessed from another key. */
function pinnedAtOf(want) {
  const d = want && typeof want.pinned_at === 'string' ? want.pinned_at.trim() : ''
  return d && /^\d{4}-\d{2}-\d{2}/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null
}

function requeueGrant(want) {
  if (!want || typeof want !== 'object') return null
  const voiceId = typeof want.requeue_for === 'string' ? want.requeue_for.trim() : ''
  const by = typeof want.requeue_by === 'string' ? want.requeue_by.trim() : ''
  if (!voiceId || !by) return null
  // A grant that also carries NEW WORDS is a different act (seed-text-grant.cjs, cs #461): it is for one
  // seed row, and a take of the OLD words must never satisfy it. Every plain-grant path ignores it.
  if (typeof want.new_text === 'string' && want.new_text.trim()) return null
  return { voiceId, by }
}

function targetRerecordWanted(sentence) {
  const wanted = sentence && sentence.rerecord_wanted
  if (!wanted || typeof wanted !== 'object') return false
  return !!wanted.target
}

/**
 * Every pod line of a language, partitioned by (DIALECT, GENDER) — the dialect
 * its own course declares and the gender its own course cast names — collapsed
 * by clip identity, computed ONCE per language.
 *
 * Both the recordist's queue and the coverage bar read this, so the number on
 * Tom's bar and the number on Aran's page cannot drift apart. It also means
 * `uncast` is what it actually is — a property of the LANGUAGE's pods, visible
 * even for a language that has no cast at all yet (bre, pdc), where every line
 * is uncast and the old per-voice loop would have reported a flat zero.
 *
 * THE COLLAPSE IS PER BUCKET, and that is the point rather than a side effect:
 * two courses of the SAME dialect sharing a line are still one recording, and
 * two courses of DIFFERENT dialects sharing a spelling are not — a Northern take
 * filed into a Southern pod is the same defect as a Northern queue holding a
 * Southern line, one step further down the pipe. It is what `alsoFills` used to
 * promise across cym_n and cym_s.
 *
 * @returns {Promise<{byBucket: Map<string, Array>, uncast, duplicatesCollapsed, courses: string[]}>}
 */

/** The synthetic line id a seed sentence wears on the wire. */
const SEED_LINE_PREFIX = 'seed:'

/** ROLES a seed sentence can be read in. `known` is fixture-only (see header). */
const SEED_TARGET_ROLES = ['target1', 'target2']

/**
 * Parse a seed line id back into (seedId, role). Returns null for anything that
 * is not one — which is how the router keeps its branch cheap and total.
 */
function parseSeedLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(SEED_LINE_PREFIX)) return null
  const rest = raw.slice(SEED_LINE_PREFIX.length)
  const at = rest.lastIndexOf(':')
  if (at <= 0) return null
  const seedId = rest.slice(0, at)
  const role = rest.slice(at + 1)
  if (!seedId || !['known', 'target1', 'target2'].includes(role)) return null
  return { seedId, role }
}

function seedLineId(seedId, role) { return `${SEED_LINE_PREFIX}${seedId}:${role}` }

/**
 * THE COURSES WHOSE LEGOS ARE QUEUED IN THE BOOTH (job #366, Aran 2026-10-14).
 * An allowlist, and the census is why: run dry over every human-cast course on
 * 2026-10-14, an ungated LEGO line put two lines on LIVE cym_n_for_eng (for
 * Catrin and for Aran) and ~1,291 / ~888 distinct texts on the South / North
 * sandbox voices. The brief's rule — any live course gaining any, or any voice
 * gaining more than ~20 — gates the feature to the two Welsh sandboxes. A live
 * course's LEGO slots are never queued here.
 *
 * fry_for_eng joins (Kai, 2026-11-03, job #587): Auke records all of Frisian.
 * Frisian is not served to learners and casts only Auke (target1), so its
 * LEGO lines land in his queue alone.
 */
const LEGO_QUEUE_COURSES = Object.freeze(['cym_sv2_for_eng', 'cym_nv2_for_eng', 'fry_for_eng'])
function isLegoQueueCourse(courseCode) { return LEGO_QUEUE_COURSES.includes(String(courseCode || '')) }

/** The synthetic line id a LEGO slot wears on the wire: `lego:<course_legos.id>:<role>`. */
const LEGO_LINE_PREFIX = 'lego:'
function legoLineId(legoRowId, role) { return `${LEGO_LINE_PREFIX}${legoRowId}:${role}` }
/** `lego:<rowId>:<role>` → {legoRowId, role}; null for anything else (target roles only). */
function parseLegoLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(LEGO_LINE_PREFIX)) return null
  const rest = raw.slice(LEGO_LINE_PREFIX.length)
  const at = rest.lastIndexOf(':')
  if (at <= 0) return null
  const legoRowId = rest.slice(0, at)
  const role = rest.slice(at + 1)
  if (!legoRowId || !SEED_TARGET_ROLES.includes(role)) return null
  return { legoRowId, role }
}

/**
 * THE MINIMAL SET's line ids.
 *
 *   quarry:<courseCode>:lego:<legoId>
 *   quarry:<courseCode>:word:<normalised word>
 *
 * A quarry piece is not a row anybody owns — a fallback word is a span of a
 * sentence and nothing more — so the id has to carry the course and the piece
 * rather than point at a primary key. Parsed server-side on the take route, for
 * the same reason the seed route parses its own: the booth has no login, so a
 * client's word for what it is recording is a suggestion.
 */
const QUARRY_LINE_PREFIX = 'quarry:'
function quarryLineId(courseCode, source, key) { return `${QUARRY_LINE_PREFIX}${courseCode}:${source}:${key}` }
function parseQuarryLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(QUARRY_LINE_PREFIX)) return null
  const rest = raw.slice(QUARRY_LINE_PREFIX.length)
  const first = rest.indexOf(':')
  if (first <= 0) return null
  const courseCode = rest.slice(0, first)
  const after = rest.slice(first + 1)
  const second = after.indexOf(':')
  if (second <= 0) return null
  const source = after.slice(0, second)
  const key = after.slice(second + 1)
  if (!['lego', 'word'].includes(source) || !key) return null
  return { courseCode, source, key }
}

/**
 * TAKE G — THE GAPPED WHOLE-SENTENCE READ, AS A HUMAN CAN GIVE IT.
 *
 * Take G is not a new idea on this estate; it is the estate's own. `tools/
 * render-take-g.cjs` has rendered it for TTS courses since 2026-07-09 — "the
 * sentence spoken by its turn's cast voice with a pause forced at every chunk
 * seam" — and `tools/slice-take-g.cjs` detects those gaps and writes each unit's
 * span into `listening_pod_sentences.atom_map_fine`. Its header states the model
 * this queue line exists to extend to human voices:
 *
 *     "Any fusion window is then a contiguous slice of this ONE take, internal
 *      gaps and all — chunks at every rung come from ms spans, not thousands of
 *      per-chunk files."
 *
 * A HUMAN-ONLY LANGUAGE COULD NOT HAVE ONE. Welsh has no TTS, so render-take-g
 * can never run for it, and every Welsh pod sentence carries a NULL
 * `takeg_audio_ids` and a NULL `atom_map_fine`. The booth offered one line per
 * sentence — the natural read — so the only way to get a chunk of a Welsh
 * sentence was to record that chunk on its own, which is the 339-line ladder
 * this job was sent to avoid.
 *
 * SO: a sentence that DECLARES ITS CHUNKS gets a second line. That is the whole
 * rule, and it is deliberately the declaration rather than a flag — `atom_map_fine`
 * is the list of units a Take G would be sliced into, so a sentence carrying it
 * is a sentence that has said what its seams are. A sentence with no map, or a
 * map of fewer than two units, has no seams to pause at and gets nothing extra:
 * every one of the estate's other pod lines is untouched by this.
 *
 * It is scored BY ITS OWN SLOT (`slotFilledBy`, from `takeg_audio_ids`) and never
 * by text, for the same reason a minimal-set LEGO is: a natural-pace take of the
 * same words is a DIFFERENT LINE, and letting it mark this one recorded would
 * hand the slicer a take with no gaps in it.
 */
const TAKEG_LINE_PREFIX = 'takeg:'

/** The seam cue between chunks. The estate's own pause marker in pod clip text. */
const TAKEG_SEAM = ' … '

function takeGLineId(sentenceId) { return `${TAKEG_LINE_PREFIX}${sentenceId}` }

function parseTakeGLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(TAKEG_LINE_PREFIX)) return null
  const sentenceId = raw.slice(TAKEG_LINE_PREFIX.length)
  return sentenceId ? { sentenceId } : null
}

/** Punctuation, symbols and space — everything that is not a letter of the read. */
const TAKEG_NOT_LETTER = /[\p{P}\p{S}\s]/u
const TAKEG_NOT_LETTER_G = /[\p{P}\p{S}\s]+/gu

/**
 * The bare letters of a read, case-folded — no punctuation, no spaces. The one
 * comparison that works in every script this estate records: Welsh, Devanagari,
 * Arabic and Japanese all answer it, and word-splitting on whitespace answers it
 * for none of them.
 */
function takeGBare(text) {
  return String(text || '').toLowerCase().replace(TAKEG_NOT_LETTER_G, '')
}

/**
 * EVERY WORD OF THE SENTENCE IS IN THE GAPPED READ, IN ORDER.
 *
 * atom_map_fine declares the units a Take G is SLICED into; it does not promise
 * to cover the sentence. Welsh hg01 declares four units and the sentence's "ac"
 * belongs to none of them, so joining the four surfaces produced a gapped line
 * that was a DIFFERENT SENTENCE from the natural one — the reader was asked to
 * say "…stopiwch fi, plîs … mi ddeuda i o eto", and the full-sentence rung
 * sliced out of that take would have been missing a word for ever. Found by a
 * cross-family verifier on the cym_n pilot, 2026-09-16, before anybody recorded.
 *
 * So the declared surfaces are ALIGNED to the sentence and whatever falls
 * between them RIDES WITH A NEIGHBOUR. Which neighbour is decided by the
 * sentence's own punctuation, because that is where the reader will breathe: the
 * seam goes at the FIRST punctuation mark inside the leftover, so material before
 * that mark joins the chunk in front of it and material after it joins the chunk
 * behind. That is what keeps Welsh "yn ara deg rŵan — steddwch…" holding "rŵan"
 * with "yn ara deg", while "…, ac mi adawn ni…" hands "ac" to the clause it
 * opens. Leftover with no punctuation in it at all rides FORWARD, with the chunk
 * it introduces: the leftovers that exist are connectives and particles, and a
 * connective opens its clause. Anything before the first chunk or after the last
 * has only one neighbour and joins it.
 *
 * Matching is on BARE LETTERS (takeGBare), not on words: a whitespace split
 * cannot align a Japanese or Chinese sentence at all, and the map's surfaces
 * carry their own punctuation. Only punctuation is dropped from the read — the
 * seam cue replaces it — so takeGBare(joined read) === takeGBare(sentence), which
 * is what the pilot test asserts.
 *
 * Returns null when a declared surface is not in the sentence, in order. That map
 * is a declaration about some OTHER sentence — the estate holds plenty ("Tome
 * paracetamol" against a sentence reading "Experimente paracetamol") — and no
 * honest gapped read can be built from it. The caller says so rather than guess.
 */
function alignChunksToSentence(chunks, targetText) {
  const text = String(targetText || '')
  if (!text.trim()) return chunks
  // Bare projection of the sentence, plus the way back to real offsets.
  const lower = text.toLowerCase()
  const offsets = []
  let bare = ''
  for (let i = 0; i < lower.length; i++) {
    if (TAKEG_NOT_LETTER.test(lower[i])) continue
    bare += lower[i]
    offsets.push(i)
  }
  const spans = []
  let cursor = 0
  for (const chunk of chunks) {
    const want = takeGBare(chunk.target)
    if (!want) return null
    const at = bare.indexOf(want, cursor)
    if (at === -1) return null
    spans.push({ bareFrom: at, bareTo: at + want.length, from: offsets[at], to: offsets[at + want.length - 1] + 1 })
    cursor = at + want.length
  }
  const edges = /^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu
  const clean = (t) => String(t).replace(edges, '').trim()
  const before = chunks.map(() => '')
  const after = chunks.map(() => '')
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].bareFrom <= spans[i - 1].bareTo) continue // nothing between them
    const raw = text.slice(spans[i - 1].to, spans[i].from)
    const punct = raw.search(/[\p{P}\p{S}]/u)
    // No punctuation to breathe at: the leftover rides forward, with the clause
    // it opens.
    const left = punct === -1 ? '' : clean(raw.slice(0, punct))
    const right = punct === -1 ? clean(raw) : clean(raw.slice(punct + 1))
    if (left) after[i - 1] = after[i - 1] ? `${after[i - 1]} ${left}` : left
    if (right) before[i] = right
  }
  const prefix = clean(text.slice(0, spans[0].from))
  const suffix = clean(text.slice(spans[spans.length - 1].to))
  if (prefix) before[0] = before[0] ? `${prefix} ${before[0]}` : prefix
  if (suffix) {
    const last = chunks.length - 1
    after[last] = after[last] ? `${after[last]} ${suffix}` : suffix
  }
  return chunks.map((c, i) => ({
    ...c,
    target: [before[i], c.target, after[i]].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
  }))
}

/**
 * The units a Take G of this sentence would be sliced into — the `kind: 'atom'`
 * entries of `atom_map_fine`, in order, each carrying whatever words of the
 * sentence sit beside it (see alignChunksToSentence: the read IS the sentence).
 * `kind: 'note'` entries are skipped, the same way slice-take-g.cjs skips them.
 *
 * Returns null when the sentence declares no seams: no map, a map of one unit,
 * a unit with no target surface to read — or a map whose surfaces do not appear
 * in the sentence in order, which is a declaration that disagrees with its own
 * sentence.
 */
function takeGChunksDetail(sentence) {
  const map = sentence && Array.isArray(sentence.atom_map_fine) ? sentence.atom_map_fine : null
  if (!map) return { chunks: null, reason: 'no_map' }
  const atoms = map.filter((a) => a && a.kind !== 'note')
  if (atoms.length < 2) return { chunks: null, reason: 'no_seams' }
  const chunks = atoms.map((a) => ({
    target: String(a.target_surface || '').trim(),
    known: String(a.gloss || '').trim(),
  }))
  if (chunks.some((c) => !c.target)) return { chunks: null, reason: 'no_seams' }
  const aligned = alignChunksToSentence(chunks, sentence.target_text)
  if (!aligned) return { chunks: null, reason: 'map_is_not_this_sentence' }
  return { chunks: aligned, reason: null }
}

function takeGChunks(sentence) { return takeGChunksDetail(sentence).chunks }

/**
 * Which POLICY voice, if any, this course casts to a given target/known slot.
 *
 * Read off voice_config.voices[role].voiceId and matched against the language's
 * policy voices (including their declared aliases), so a course naming an older
 * spelling still routes to the right person. Anything that is not a policy voice
 * — a TTS voice id, an empty string, a name nobody recognises — is NOT a human
 * recordist and returns null.
 */
function seedCastEntry(course, policyVoices) {
  const out = {}
  const voices = (course.voice_config && course.voice_config.voices) || {}
  for (const role of Object.keys(voices)) {
    const declared = String((voices[role] || {}).voiceId || '').trim()
    if (!declared) continue
    for (const entry of policyVoices) {
      const aliases = new Set(Array.isArray(entry.aliases) ? entry.aliases : [])
      if (entry.voiceId === declared || aliases.has(declared)) { out[role] = entry; break }
    }
  }
  // THE POLICY-SIDE CAST, second and never over the course's own. See
  // castOnEntries: it names a slot the course row does not, and it FILLS ONLY.
  for (const entry of policyVoices) {
    for (const c of entry.castOn || []) {
      if (c.courseCode !== course.course_code || out[c.role]) continue
      // A target-side reading is still bound by the dialect ruling (2026-08-19):
      // a Northern voice cast on a Southern course is refused here, not obeyed.
      // The known side is a different language with one dialect, so it is not.
      if (c.role !== 'known' && canonicalDialect(entry.dialect) !== courseDialect(course)) continue
      out[c.role] = { ...entry, fillOnly: true, synthetic: c.synthetic || null,
        syntheticSeeds: c.synthetic && c.syntheticSeeds ? new Set(c.syntheticSeeds) : null }
    }
  }
  return out
}

/**
 * THE POLICY-SIDE SEED CAST — `castOn` on a language_recording_policy voice.
 *
 * Aran, 2026-10-13 (job #588): he will record the ~700 English seed sentences of
 * the four Welsh courses that have no take, and Dan and Eleri are to fill the
 * live Southern course's empty seed slots. Neither could be cast the usual way
 * (courses.voice_config.voices[role]) without editing LIVE course rows that
 * phase 8, the casting gate and the course-order script all read, and a live
 * cast there also DISPLACES non-policy clips (linkSeedTake replaces a
 * legacy_import holder) — on live cym_s_for_eng that is the original
 * recordings, and linking into live courses is Tom's call, pending.
 *
 * So the cast is declared beside the voice, in the one table that says who reads
 * a language:  voices[slot].castOn = [{courseCode, role}], role one of
 * known / target1 / target2. It is read by seedCastEntry, so the queue, the
 * linker and the take route — all three ask seedCastEntry — cannot disagree.
 * Such a cast is FILL-ONLY, and that is the rule rather than a caution: it asks
 * for, and links into, EMPTY slots only. A slot that already holds any clip is
 * left exactly as it is and is not counted as work.
 *
 * The role names the SIDE, and the side names the language: a `known` castOn is
 * read by a voice of the course's KNOWN language (English, for these courses),
 * and its takes are filed under that language (script-take-filing.cjs).
 */
function castOnEntries(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .map((c) => ({
      courseCode: String((c && c.courseCode) || '').trim(),
      role: String((c && c.role) || '').trim(),
      ...(SYNTHETIC_MODES.includes(c && c.synthetic) ? { synthetic: c.synthetic } : {}),
      ...(Array.isArray(c && c.syntheticSeeds) ? { syntheticSeeds: c.syntheticSeeds.map(String) } : {}),
    }))
    .filter((c) => c.courseCode && ['known', 'target1', 'target2'].includes(c.role))
}

/**
 * QUEUE A SLOT HELD ONLY BY SYNTHETIC SPEECH (Aran, 2026-10-13, job #619).
 * Fill-only leaves every filled slot alone, so a live slot holding a TTS clip
 * (cym_n_for_eng's English prompts: Tom-006 / the old xAI Tom, the clones Tom
 * ruled out of Welsh the same day) was in nobody's queue. A castOn entry may say
 *
 *   synthetic: 'queue'     — QUEUE such a slot's line for this voice, even where
 *                            some other speaker's human take of the words exists
 *                            (the slot is asking for THIS voice). The line counts
 *                            as recorded by its text (take-selection knownByText).
 *   syntheticSeeds: [ids]  — seeds whose slot HELD synthetic speech and was since
 *                            emptied (job #606, Tom's GO 2026-10-13: no human take
 *                            → emptied, no synthetic stand-in). Queued the same way.
 *                            Written from #606's committed ledger
 *                            (ops/welsh-tom-clone-revert-606/no-human-take.csv) by
 *                            tools/recording/welsh-phrase-queues-619.cjs.
 *
 * QUEUEING ONLY. Nothing here changes what a take LINKS: linkSeedTake is exactly
 * the fill-only linker it was (#588). Replacing synthetic English on live North
 * is Tom's approved job #621, and it owns that.
 */
const SYNTHETIC_MODES = ['queue']

/** The language's policy voices, flattened to {voiceId, gender, dialect, aliases}. */
function policyVoiceList(policy) {
  const voices = (policy && policy.voices) || {}
  const out = []
  for (const slot of Object.keys(voices)) {
    const entry = voices[slot] || {}
    if (!entry.voiceId) continue
    out.push({
      voiceId: entry.voiceId,
      gender: String(entry.gender || slot.split(':')[0] || '').toLowerCase(),
      dialect: canonicalDialect(entry.dialect),
      aliases: Array.isArray(entry.aliases) ? entry.aliases : [],
      castOn: castOnEntries(entry.castOn),
      // A voice that reads ONLY what its castOn names — never the language's
      // pods, re-records or seed slots by gender. Aran's English voice is one:
      // without this, every gender-only male pod cast on an eng_for_* course
      // would route to him through policyByBucket (lineVoiceId rule 3).
      onlyCastOn: entry.onlyCastOn === true,
      // The Pod 1 English card ALONE (job #562, pod-english-lines.cjs), and since job #365·AN the Health pod English card: Catrin's English voice reads the women's lines
      // of Pod 1 English and no seed, phrase or LEGO of those courses, so it is not a castOn.
      podEnglishOn: podEnglish.podEnglishOnEntries(entry.podEnglishOn),
    })
  }
  return out
}

/**
 * The (dialect, gender) bucket a course's seed lines for `role` land in — the
 * ONE rule that decides WHOSE QUEUE a seed sentence appears in. Null when the
 * course casts no human recordist for that role (`uncast`).
 *
 * Extracted so the queue and the LINKER cannot disagree about it. They did, and
 * it cost Aran six lines: the queue put a seed in his list because its target2
 * slot was not his, and linkSeedTake then refused to move that same slot because
 * it was not his — so the line came back every time he recorded it.
 */
function seedBucketFor(course, role, policyVoices) {
  const voice = seedCastEntry(course, policyVoices)[role]
  if (!voice || !voice.gender) return null
  return bucketKey(courseDialect(course), voice.gender)
}

/** Is a LEGO slot's clip, by voice `heldBy`, a take by the policy voice cast on it (any spelling)? */
function legoTakeIsCastVoices(heldBy, castEntry) {
  if (!heldBy || !castEntry) return false
  return heldBy === castEntry.voiceId || (Array.isArray(castEntry.aliases) && castEntry.aliases.includes(heldBy))
}

/**
 * DOES THIS SLOT'S CLIP SAY THE LEGO'S WORDS (Aran, 2026-10-15, job #818)? A LEGO
 * is green only when its slot holds a take of EXACTLY its words — the key
 * phase8's link pass and the take route match on (normalizeForAudio). His own
 * voice is not enough: a slot holding his take of a whole sentence that merely
 * CONTAINS the LEGO reads as still to record, never as recorded. A clip with no
 * text on file proves nothing, so it does not count either.
 *
 * ONE RECORDING SERVES A LEGO AND A WHOLE SENTENCE OF EXACTLY THE SAME WORDS
 * (Aran, 2026-10-15: "If a whole sentence is exactly the same as a lego, we
 * should definitely use the same recording for both."). His take of the
 * sentence is filed under the same clip identity a LEGO of those words keys on
 * (role + normalised text), so a slot holding it passes here and the LEGO is
 * green — never queued for a second reading — and the booth's flow skips it
 * (job #816). Exact words only: a sentence that merely CONTAINS the LEGO is a
 * different recording (#818), and this test is where that line is drawn.
 */
function legoClipSaysText(clipText, legoText) {
  // SAME SPOKEN WORDS, not the same characters (job #198): a slot holding his take of
  // "esgusodwch fi, dach chi'n barod?" is a take of the LEGO "esgusodwch fi dach chi’n barod".
  return sameSpokenWords(clipText, legoText)
}

/** This language's policy voices, and every spelling any of them answers to. */
async function policyVoicesForLanguage(db, language, { cache } = {}) {
  const policy = (await loadPolicies(db, { cache })).find((row) => {
    try { return canonicalLanguage(row.language) === language } catch { return false }
  })
  const voices = policyVoiceList(policy)
  const spellings = new Set()
  for (const v of voices) {
    spellings.add(v.voiceId)
    for (const a of v.aliases || []) spellings.add(a)
  }
  return { voices, spellings }
}

/**
 * Seed statuses a recordist may be asked to read: 'released' (in the course)
 * and 'approved' (golden-route sign-off). 'draft' is unreviewed text.
 */
const RECORDABLE_SEED_STATUSES = new Set(['released', 'approved'])

/** Page through course_seeds for a set of courses. */
/**
 * PostgREST caps one read at 1000 rows, so a big set is read in pages — and read
 * one page at a time those pages are pure latency: the four pages of Welsh's
 * seeds were 601ms of the coverage build's 1.8s, sitting idle between round
 * trips. The pages are independent reads of one stable ordering, so a BATCH of
 * them can be in flight together; the batch stops the moment a page comes back
 * short, which is the same stop condition the serial loop used. Rows are
 * concatenated in page order, so the result is byte-for-byte what the serial
 * loop returned.
 *
 * A page beyond the end costs one empty read and is discarded — cheaper than
 * the round-trip it saves.
 *
 * @param {number} page rows per read
 * @param {number} batch pages in flight at once
 * @param {(from:number, to:number) => Promise} read one page
 */
async function pagedRead(read, { page = 1000, batch = 4 } = {}) {
  const out = []
  for (let base = 0; ; base += page * batch) {
    const results = await Promise.all(
      Array.from({ length: batch }, (_, i) => read(base + i * page, base + (i + 1) * page - 1)))
    let short = false
    for (const { data, error } of results) {
      if (error) throw error
      out.push(...(data || []))
      if ((data || []).length < page) { short = true; break }
    }
    if (short) return out
  }
}

async function fetchSeeds(db, courseCodes) {
  if (!courseCodes.length) return []
  try {
    return await pagedRead((from, to) => db
      .from('course_seeds')
      .select('id, course_code, seed_number, status, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id')
      .in('course_code', courseCodes)
      .order('course_code', { ascending: true })
      .order('seed_number', { ascending: true })
      .range(from, to))
  } catch (err) {
    throw new Error(`seed read failed: ${err.message}`)
  }
}

async function fetchLegos(db, courseCodes) {
  if (!courseCodes.length) return []
  try {
    return await pagedRead((from, to) => db
      .from('course_legos')
      .select('id, course_code, seed_number, lego_index, lego_id, known_text, target_text, target1_audio_id, target2_audio_id')
      .in('course_code', courseCodes)
      .order('course_code', { ascending: true })
      .order('seed_number', { ascending: true })
      .order('lego_index', { ascending: true })
      .range(from, to))
  } catch (err) {
    throw new Error(`lego read failed: ${err.message}`)
  }
}

/**
 * A seed a recordist may be asked to read: signed off (RECORDABLE_SEED_STATUSES),
 * OR SERVED — in its course's running order, which is what the player walks on a
 * course that has one. A seed the learner hears is not a draft in any sense that
 * matters to the booth: cym_nv2_for_eng serves seed 315 as status 'draft', and
 * until this its whole sentence could never be recorded (job #588).
 */
function isRecordableSeed(seed, runningOrder) {
  if (RECORDABLE_SEED_STATUSES.has(seed.status)) return true
  return !!(runningOrder && runningOrder.positions.has(`${seed.course_code}:${seed.seed_number}`))
}

/** Seeds of a course that has a running order but does not serve them sort after it. */
const UNSERVED_SEED_OFFSET = 1e6

/**
 * Where a seed is served: its running-order position on a course that has one;
 * its seed number on a course that has none (the player's own fallback); after
 * everything served when its course has an order that leaves it out.
 */
function seedPosition(seed, runningOrder) {
  const at = runningOrder && runningOrder.positions.get(`${seed.course_code}:${seed.seed_number}`)
  if (at != null) return at
  if (runningOrder && runningOrder.courses.has(seed.course_code)) return UNSERVED_SEED_OFFSET + seed.seed_number
  return seed.seed_number
}

/** course_running_order for a set of courses: {positions: Map<'course:seed', position>, courses: Set}. */
async function fetchRunningOrder(db, courseCodes) {
  const positions = new Map()
  const courses = new Set()
  if (!courseCodes.length) return { positions, courses }
  let rows
  try {
    rows = await pagedRead((from, to) => db
      .from('course_running_order')
      .select('course_code, seed_number, position')
      .in('course_code', courseCodes)
      .order('course_code', { ascending: true })
      .order('position', { ascending: true })
      .range(from, to))
  } catch (err) {
    throw new Error(`running order read failed: ${err.message}`)
  }
  for (const r of rows) {
    courses.add(r.course_code)
    const key = `${r.course_code}:${r.seed_number}`
    if (!positions.has(key)) positions.set(key, r.position)
  }
  return { positions, courses }
}

/**
 * The courses whose KNOWN side this language's policy voices read by castOn
 * (castOnEntries), keyed by course code — only where the course's known_lang IS
 * this language, so an English voice can never be cast on a course whose known
 * side is Spanish. `castOnOnly` is true when every voice of the language is a
 * cast-on-only reader (policyVoiceList `onlyCastOn`).
 */
async function castOnKnownSideCourses(db, language, { cache } = {}) {
  const voices = policyVoiceList((await loadPolicies(db, { cache })).find((row) => {
    try { return canonicalLanguage(row.language) === language } catch { return false }
  }))
  const castOnOnly = voices.length > 0 && voices.every((v) => v.onlyCastOn)
  const wanted = new Set(voices.flatMap((v) => v.castOn.filter((c) => c.role === 'known').map((c) => c.courseCode)))
  const known = new Map()
  if (!wanted.size) return { known, castOnOnly }
  const { data, error } = await memoRead(cache, 'courses:list', () => db
    .from('courses')
    .select('course_code, target_lang, known_lang, voice_config, dialect'))
  if (error) throw new Error(`course list failed: ${error.message}`)
  for (const c of data || []) {
    if (!wanted.has(c.course_code)) continue
    let side = null
    try { side = canonicalLanguage(c.known_lang) } catch { side = null }
    if (side === language) known.set(c.course_code, c)
  }
  return { known, castOnOnly }
}

/**
 * Normalised texts (audioKeyCandidates spellings) that already have a USABLE
 * human take in `language` and `role` by a voice OUTSIDE `ownVoices`, filed
 * under one of `courseCodes`. Usable is the bar job #580 linked by: origin
 * 'human', not a known size under 2000 bytes, a positive duration, and not
 * failed by veracity.
 *
 * ONE COURSE PER READ, FILTERED ON THAT INDEX'S OWN COLUMNS ONLY, and that is
 * the index rather than taste: course_code (equality), text_normalized and role
 * are exactly idx_course_audio_text_lookup, which answers 80 texts in ~20ms.
 * Asked across courses, or with language/origin in the filter, the planner
 * drifts onto (text_normalized, language) — 1.4s for four texts, 3-8s for some
 * chunks — and the queue build hit the statement timeout on the live table. The courses searched are the
 * castOn courses themselves — where the known side's own recordings are filed:
 * on 2026-10-13 every human English known clip on the estate (12,938) was in
 * cym_n_for_eng or cym_s_for_eng.
 *
 * Chunked by text, 80 to a read, for the reason audioVoicesById pages by 100:
 * PostgREST echoes the whole `in.(...)` filter back in a response header.
 */
async function usableHumanTakeKeys(db, language, role, texts, ownVoices, courseCodes) {
  const keys = [...new Set(texts.flatMap((t) => audioKeyCandidates(String(t || '').trim())).filter(Boolean))]
  const out = new Set()
  const PAGE = 80
  const reads = []
  for (const courseCode of courseCodes) {
    for (let i = 0; i < keys.length; i += PAGE) reads.push({ courseCode, chunk: keys.slice(i, i + PAGE) })
  }
  const BATCH = 4
  for (let i = 0; i < reads.length; i += BATCH) {
    const results = await Promise.all(reads.slice(i, i + BATCH).map(({ courseCode, chunk }) => db
      .from('course_audio')
      .select('text_normalized, language, origin, voice_id, file_size_bytes, duration_ms, veracity_pass')
      .eq('course_code', courseCode)
      .eq('role', role)
      .in('text_normalized', chunk)))
    for (const { data, error } of results) {
      if (error) throw new Error(`usable take lookup failed: ${error.message}`)
      for (const row of data || []) {
        // language and origin are checked HERE, not in the query: put in the
        // query they tempt the planner onto (text_normalized, language) for some
        // chunks, which took 3-8s each on the live table.
        if (row.language !== language || row.origin !== 'human') continue
        if (ownVoices.has(row.voice_id)) continue
        // #580's own bar, NULL-tolerant the way its SQL was: the original
        // recordings (legacy_import) carry no file_size_bytes at all, and an
        // unknown size is not a dead clip -- a known size under 2000 is.
        if (row.file_size_bytes != null && row.file_size_bytes < 2000) continue
        if (!(row.duration_ms > 0) || row.veracity_pass === false) continue
        out.add(row.text_normalized)
      }
    }
  }
  return out
}

/**
 * ONE LIMIT OF SIX for this process's clip reads by id (job #989, 29 Dec 2026). Every batch read through
 * readBatches or clipVoicesById takes one of these six places, whichever list wants it, so two lists
 * building together send six and not twelve. Before this each call sent all its batches at once; 29 were
 * seen running together on a shared pool of 30 database connections.
 *
 * TURNS. A call has at most six batches in line and rejoins at the back for each one after, so callers
 * take turns however long their lists are. People are served before background work, and background work
 * (timers, scripts) holds at most four places: the load governor can keep a background read waiting while
 * it holds its place, and a person opening their booth is never governed and must not wait behind that.
 *
 * NEVER NEST. What runs in a place is one database read and nothing else. A read that waited for a second
 * place while holding its own could lock all six up. The place is given back however the read ends.
 */
const CLIP_READS_AT_ONCE = 6
const CLIP_READS_BACKGROUND = 4
const clipReads = { people: 0, background: 0, peopleWaiting: [], backgroundWaiting: [] }
function admitClipReads() {
  while (clipReads.people + clipReads.background < CLIP_READS_AT_ONCE) {
    if (clipReads.peopleWaiting.length) {
      clipReads.people += 1
      clipReads.peopleWaiting.shift()()
    } else if (clipReads.backgroundWaiting.length && clipReads.background < CLIP_READS_BACKGROUND) {
      clipReads.background += 1
      clipReads.backgroundWaiting.shift()()
    } else return
  }
}
async function inClipReadPlace(read) {
  const lane = inHumanRequest() ? 'people' : 'background'
  await new Promise((admitted) => { clipReads[`${lane}Waiting`].push(admitted); admitClipReads() })
  try {
    return await read()
  } finally {
    clipReads[lane] -= 1
    admitClipReads()
  }
}

/**
 * Run `read(batch)` over every batch within the shared limit above, and answer the results in batch
 * order: what Promise.all(batches.map(read)) answers, without sending them all at once. A batch that
 * answers { error } is kept in its place for the caller to throw on, so the first failing batch still
 * names the failure; a read that rejects rejects the whole call, and its unsent batches are not sent.
 */
async function readBatches(batches, read) {
  const results = new Array(batches.length)
  let next = 0
  let rejected = false
  const worker = async () => {
    while (!rejected && next < batches.length) {
      const i = next++
      try {
        results[i] = await inClipReadPlace(() => read(batches[i]))
      } catch (err) {
        rejected = true
        throw err
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CLIP_READS_AT_ONCE, batches.length) }, worker))
  return results
}

/**
 * voice_id of each of a set of course_audio rows, in one paged read.
 *
 * PAGE is 100, not 500, and that is not a taste call. PostgREST echoes the
 * whole `id=in.(...)` filter back in a response header, so a page of 500 uuids
 * returns ~22KB of headers and undici rejects it with UND_ERR_HEADERS_OVERFLOW
 * ("TypeError: fetch failed") before any row is read. Welsh is the live case:
 * cym_n + cym_s carry 504 seed-clip ids between them, so the FIRST page failed
 * and the entire Welsh recordist queue 500'd. 100 uuids is ~4.5KB — well inside
 * the 16KB default with room for the rest of the response's headers.
 */
async function audioVoicesById(db, ids) {
  const wanted = [...new Set(ids.filter(Boolean))]
  const out = new Map()
  const PAGE = 100
  // CONCURRENTLY, within the shared limit (readBatches). The id list is known in full before
  // the first read, so the chunks depend on nothing but themselves — and run one after
  // another they were 566ms of the coverage page's 2.3s, six round-trips of pure waiting.
  const chunks = []
  for (let i = 0; i < wanted.length; i += PAGE) chunks.push(wanted.slice(i, i + PAGE))
  const results = await readBatches(chunks, (ids) =>
    db.from('course_audio').select('id, voice_id').in('id', ids))
  for (const { data, error } of results) {
    if (error) throw new Error(`seed clip voice read failed: ${error.message}`)
    for (const row of data || []) out.set(row.id, row.voice_id)
  }
  return out
}

/** { voice, text } of each of a set of course_audio rows, paged like audioVoicesById (job #818). */
async function audioVoiceTextById(db, ids) {
  const wanted = [...new Set((ids || []).filter(Boolean))]
  const out = new Map()
  const chunks = []
  for (let i = 0; i < wanted.length; i += 100) chunks.push(wanted.slice(i, i + 100))
  const results = await readBatches(chunks, (chunk) =>
    db.from('course_audio').select('id, voice_id, text').in('id', chunk))
  for (const { data, error } of results) {
    if (error) throw new Error(`lego clip read failed: ${error.message}`)
    for (const row of data || []) out.set(row.id, { voice: row.voice_id, text: row.text })
  }
  return out
}

/** origin ('human' | 'tts' | …) of each of a set of course_audio rows. Paged by 100 for audioVoicesById's reason. */
async function audioOriginsById(db, ids) {
  const wanted = [...new Set((ids || []).filter(Boolean))]
  const out = new Map()
  const chunks = []
  for (let i = 0; i < wanted.length; i += 100) chunks.push(wanted.slice(i, i + 100))
  const results = await readBatches(chunks, (chunk) =>
    db.from('course_audio').select('id, origin').in('id', chunk))
  for (const { data, error } of results) {
    if (error) throw new Error(`clip origin read failed: ${error.message}`)
    for (const row of data || []) out.set(row.id, row.origin || null)
  }
  return out
}

/**
 * THE ORDER OF A RECORDIST'S QUEUE.
 *
 * Three sources are merged into one list per bucket — pod dialogue, wanted
 * re-records, and course seed sentences (plus the fixture-only quarry) — and
 * the recordist reads it top to bottom, so its order is a piece of the booth's
 * behaviour rather than a presentation detail.
 *
 * Two properties, in this order:
 *
 *   1. ONE BODY OF WORK AT A TIME. Dialogue first, then the minimal set, then
 *      the re-records, then the seeds; and WITHIN dialogue, one pod at a time.
 *      A line number only means anything inside its own pod.
 *   2. STABLE. The same queue on every load — the last tiebreak is the line's
 *      own id, so nothing is left to chance.
 */
// A TAKE G SITS WITH ITS OWN POD LINE, not in a section of its own: it is the
// same sentence read a second way, and separating them would have the recordist
// read 57 sentences and then read the same 57 again an hour later.
// A LEGO line sits after the seeds: a LEGO is a piece of a seed already read.
const QUEUE_SORT_TIER = { pod: 0, takeg: 0, quarry: 1, rerecord: 2, seed: 3, lego: 4 }

function queueSortTier(line) {
  const tier = QUEUE_SORT_TIER[line.kind || 'pod']
  return tier === undefined ? QUEUE_SORT_TIER.pod : tier
}

/** The body of work a line belongs to: its pod, or failing that its course. */
function queueSortGroup(line) {
  // A line that is one body of work across courses says so (the known side).
  if (typeof line.sortGroup === 'string') return line.sortGroup
  const kind = line.kind || 'pod'
  if (kind === 'pod' || kind === 'takeg') {
    return `${line.courseCode || ''}\u0000${line.podSlug || line.podId || ''}`
  }
  return String(line.courseCode || '')
}

function compareQueueLines(a, b) {
  return (queueSortTier(a) - queueSortTier(b)) ||
    queueSortGroup(a).localeCompare(queueSortGroup(b)) ||
    // Position within the body of work: global_order for a pod line, and a
    // constant for every other kind, whose own order is the next key down.
    ((a.order || 0) - (b.order || 0)) ||
    ((a.seedOrder || 0) - (b.seedOrder || 0)) ||
    String(a.role || '').localeCompare(String(b.role || '')) ||
    String(a.id).localeCompare(String(b.id))
}

/**
 * The (dialect, gender) bucket the artist BEHIND a stored clip belongs to.
 *
 * Any spelling of a voice resolves to the one policy voice, because a clip
 * filed under `human_aran_cym_n_2` is Aran's exactly as much as one filed under
 * `human_aran_cym_n`. Returns null for a clip by somebody the policy does not
 * name — TTS, the shared untagged `human`, a retired voice — which is correct:
 * there is nobody to report it to.
 *
 * The DIALECT is the COURSE's, never the clip's, for the same reason the queue
 * itself routes on the course: a clip carries no dialect of its own to trust.
 */
function canonicalOwnerBucket(clipVoiceId, aliasOwner, dialect) {
  const owner = aliasOwner.get(String(clipVoiceId || ''))
  if (!owner || !owner.gender) return null
  return bucketKey(dialect, owner.gender)
}

async function buildLanguageLines(db, language, { quarryMaxSeed = DEFAULT_MAX_SEED, cache } = {}) {
  // A language whose every policy voice is a CAST-ON-ONLY reader (English: Aran,
  // reading the known side of the Welsh courses) has no target-side work at all
  // -- no pod, re-record or seed slot of an eng_for_* course is anybody's here --
  // so its own courses are not read. Only its castOn courses are.
  const { known: knownSideCourses, castOnOnly } = await castOnKnownSideCourses(db, language, { cache })
  const courses = castOnOnly ? [] : await coursesForLanguage(db, language, { cache })
  const byCourse = new Map(courses.map((c) => [c.course_code, c]))
  // The dialect of each course rides along so the queue can say which courses
  // it serves a given voice (finishQueue `courses`): a policy voice reads its
  // own dialect only.
  const courseDialects = new Map(courses.map((c) => [c.course_code, courseDialect(c)]))
  const empty = { byBucket: new Map(), notReady: new Map(), handedOn: new Map(), untranslatedUncast: 0, uncast: 0, crossLanguage: 0, duplicatesCollapsed: 0, takeGUnalignable: 0, knownLinkable: 0, quarry: null, courses: [...byCourse.keys()], courseDialects }
  if (!courses.length && !knownSideCourses.size) return empty

  const { data: pods, error: podErr } = byCourse.size
    ? await db
      .from('listening_pods')
      .select('id, course_code, slug, title, metadata')
      .in('course_code', [...byCourse.keys()])
    : { data: [], error: null }
  if (podErr) throw new Error(`pod list failed: ${podErr.message}`)
  const podById = new Map((pods || []).map((p) => [p.id, p]))
  // A language whose courses have no pods still has SEEDS (pdc_for_eng is the
  // live case: 668 seeds, no pod). Returning early here used to be safe because
  // pods were the only source; it is not any more.
  const sentences = podById.size ? await fetchAllSentences(db, [...podById.keys()]) : []

  // Deterministic and stable, oldest-needed first: course, then pod, then the
  // line's own order within the pod. The recordist's queue must not reshuffle
  // between two loads of the same page.
  sentences.sort((a, b) => {
    const pa = podById.get(a.pod_id), pb = podById.get(b.pod_id)
    return (pa.course_code).localeCompare(pb.course_code) ||
      String(pa.slug || pa.id).localeCompare(String(pb.slug || pb.id)) ||
      (a.global_order - b.global_order) ||
      String(a.id).localeCompare(String(b.id))
  })

  // ── THE EXCHANGE AROUND THE LINE ──────────────────────────────────────────
  //
  // Aran, 2026-09-16, agreed by Tom: he proofreads all 438 lines of the health
  // pod on the POD PAGE before recording, because judging a line means seeing it
  // in context — both speakers — and IN THE BOOTH HE ONLY SEES HIS OWN LINES.
  // So the surrounding exchange rides the queue: the lines immediately before
  // and after this one in the SAME pod and the SAME scene, whoever says them.
  //
  // IT COSTS NO READ. Every sentence of every pod of this language is already in
  // `sentences` above; this only indexes what is in hand.
  const byPod = new Map()
  for (const s of sentences) {
    if (!byPod.has(s.pod_id)) byPod.set(s.pod_id, [])
    byPod.get(s.pod_id).push(s)
  }
  for (const arr of byPod.values()) arr.sort((a, b) => (a.global_order - b.global_order) || String(a.id).localeCompare(String(b.id)))
  // WHERE EACH SENTENCE SITS IN ITS OWN POD, so finding a line's neighbours is a
  // lookup rather than a scan. A scan is O(lines²) per language and this route
  // is already the slowest read the booth makes — see the per-call cache note
  // at memoRead: nothing here may add to a cold call.
  const posInPod = new Map(sentences.map((x) => [x.id, null]))
  for (const arr of byPod.values()) arr.forEach((x, i) => posInPod.set(x.id, i))
  const CUE_EACH_SIDE = 2

  /**
   * The neighbouring lines of the exchange, {before, after}, nearest last in
   * `before` and nearest first in `after`. Null — never an empty shape — where
   * there is no exchange to show:
   *
   *   - A SOLO-READER POD (pod-solo-readers.cjs) has no other speaker and its
   *     neighbours are UNRELATED SEEDS. Drawing them as context would assert a
   *     conversation that does not exist, which is the same untruth the
   *     solo-reader ruling removed from the proofreading list.
   *   - A line with nothing either side of it inside its own scene.
   *
   * Scene-bounded, because a scene boundary is a change of situation: the last
   * line of scene 3 is not context for the first line of scene 4.
   */
  function exchangeContext(s, pod) {
    if (isSoloReaderPod(pod)) return null
    const all = byPod.get(s.pod_id) || []
    const i = posInPod.get(s.id)
    if (i == null) return null
    const sameScene = (x) => s.scene_number == null || x.scene_number == null || x.scene_number === s.scene_number
    const cue = (x) => ({ speaker: x.speaker || null, text: (x.target_text || '').trim(), knownText: x.known_text || null })
    const before = []
    for (let k = i - 1; k >= 0 && before.length < CUE_EACH_SIDE; k -= 1) {
      if (!sameScene(all[k]) ) break
      if (!(all[k].target_text || '').trim()) continue
      before.unshift(cue(all[k]))
    }
    const after = []
    for (let k = i + 1; k < all.length && after.length < CUE_EACH_SIDE; k += 1) {
      if (!sameScene(all[k])) break
      if (!(all[k].target_text || '').trim()) continue
      after.push(cue(all[k]))
    }
    if (!before.length && !after.length) return null
    return { before, after }
  }

  // WHICH VOICE ALREADY FILLS EACH LINE'S SLOT.
  //
  // A pod line's own FK is the estate's statement that this slot is filled, and
  // by whom. It sees what a text lookup cannot: the core pod's rebuild on 2026-08-11
  // added "…" pause cues to the sentences, so six of Aran's June takes are
  // filed under the un-cued spelling of the very line they are linked to and
  // already playing on. Read-only, voice-agnostic, computed once per language.
  //
  // TAKE G CLIPS ARE READ HERE TOO, in the same one call. A Take G line is
  // scored by its own slot alone and a second round trip for them would be
  // pure latency on a page that has already been tuned twice for it.
  const slotVoiceById = await clipFactsById('voice', db, [
    ...sentences.map((s) => s.target_audio_id),
    ...sentences.flatMap((s) => (Array.isArray(s.takeg_audio_ids) ? s.takeg_audio_ids : [])),
  ], fetchClipVoices)

  const byBucket = new Map()
  // The minimal set's own arithmetic, so the screen can say how big the job is
  // in lines and minutes without re-deriving it from the rows it was handed.
  let quarryStats = null
  // ONE map for the whole language, keyed (voice, text) -- see voiceTextKey.
  const seen = new Map()   // voiceTextKey -> representative line
  // serving clip id -> the pod line it fills, so a clip's named re-queue grant
  // (requeueGrant, below) can find the one line it was written for.
  const podLineByClip = new Map()
  let uncast = 0
  // POD LINES THAT HAVE NO TARGET TEXT YET, per (dialect, gender) bucket and
  // then per pod: bucket -> Map(podId -> {podId, podSlug, podTitle, courseCode,
  // lines}). Work that exists, is cast, and cannot be read until somebody
  // writes the words. See the comment at the point it is counted.
  const notReady = new Map()
  // The same thing where nobody is cast to read it either — two absences on one
  // row, so it belongs to neither tally above and is counted on its own.
  let untranslatedUncast = 0
  // LINES ALREADY READ BY ONE ARTIST AND SINCE CAST TO ANOTHER, keyed by the
  // bucket of whoever DID the reading: bucket -> Map(podId -> {..., castTo,
  // lines}). See the comment at the point it is filled.
  const handedOn = new Map()
  // Which policy voice a stored clip's voice_id belongs to, across every
  // spelling of it. Aran's takes are split over human_aran_cym_n and
  // human_aran_cym_n_2 (found 2026-08-14), so a lookup on one spelling would
  // see part of a recast and miss the rest.
  //
  // READS WIDEN, exactly as recordedSpellings does. BOTH alias registers are
  // folded in — the policy's own list AND every course's podCastAliases — for
  // the reason the file already gives about the estate-wide map: a spelling
  // recorded under one register and not the other would otherwise make a take
  // look like a stranger's. Nothing here writes.
  const register = await voiceRegister(db, language, { cache })
  const { aliasOwner } = register
  // Wants belonging to a clip in a DIFFERENT language than this queue's. Counted
  // rather than silently dropped, by the same rule as `uncast`.
  let crossLanguage = 0
  let duplicatesCollapsed = 0
  // Sentences that declare seams belonging to some OTHER sentence: no gapped read
  // of them can be honest, so no Take G line is offered. Counted rather than
  // dropped in silence, by the same rule as `uncast` above.
  let takeGUnalignable = 0

  /**
   * THE TAKE G COMPANION — a second line for a sentence that declares its seams.
   *
   * EMITTED FOR EVERY SENTENCE THAT DECLARES THEM, INCLUDING A COLLAPSED
   * DUPLICATE, and that is the whole reason it is a function rather than a block
   * after the collapse check. Two sentences that read the same share ONE natural
   * take — one recording fills both slots — but they do NOT share a Take G: a
   * Take G is sliced against its OWN sentence's atom_map_fine, and the duplicate
   * is precisely the sentence whose seams nobody else has declared. Emitted after
   * the `continue`, Catrin's fifth pilot line vanished — its words already
   * existed on a health-pod line of hers, so the natural line collapsed and took
   * the gapped one with it, leaving 4 Take G lines where 5 were staged.
   *
   * See takeGChunks above for why declaring the map is the gate.
   */
  function pushTakeG(s, pod, bucket, voiceId, castVoiceId) {
    const { chunks, reason } = takeGChunksDetail(s)
    if (!chunks) {
      if (reason === 'map_is_not_this_sentence') takeGUnalignable += 1
      return
    }
    // ON A SOLO-READER POD, THE POINTER IS PER READER. `takeg_audio_ids[i]` is
    // reader i's own Take G (see shared/pod-solo-readers.cjs), so scoring this
    // line by the whole array would let Catrin's gapped take mark Aran's line
    // recorded — and asking an artist to re-read is the one outcome this estate
    // treats as a categoric fail, so the reverse (his pointer vanishing under
    // hers) is the hazard being closed here.
    const readers = soloReaders(pod)
    const stored = Array.isArray(s.takeg_audio_ids) ? s.takeg_audio_ids : []
    const takegVoices = readers.length
      ? [slotVoiceById.get(stored[readers.indexOf(voiceId)]) || null]
      : stored.map((id) => slotVoiceById.get(id) || null)
    byBucket.get(bucket).push({
      id: takeGLineId(s.id),
      podId: s.pod_id,
      podSlug: pod.slug || null,
      podTitle: pod.title || null,
      order: s.global_order,
      scene: s.scene_number == null ? null : s.scene_number,
      // Immediately after its own natural line: every other kind leaves
      // seedOrder at 0, so 1 puts the gapped read second and nothing else moves.
      seedOrder: 1,
      // THE SEAMS, ON THE PAGE. The reader is shown where to pause, because
      // "read this slowly" is not an instruction anybody can follow the same way
      // twice, and the aligner needs the gaps in specific places.
      text: chunks.map((c) => c.target).join(TAKEG_SEAM),
      knownText: chunks.map((c) => c.known).filter(Boolean).join(TAKEG_SEAM) || s.known_text || null,
      speaker: s.speaker,
      courseCode: pod.course_code,
      voiceId,
      castVoiceId,
      textNormalized: normalizeForDb(chunks.map((c) => c.target).join(' ')),
      duplicateOf: [],
      kind: 'takeg',
      role: 'target',
      readStyle: 'gapped',
      // BY ITS OWN SLOT AND NOTHING ELSE. `slotFilledBy` is take-selection's
      // "score by slot alone" path: the natural take of these same words must
      // never mark this line recorded, or the slicer gets a take with no gaps.
      slotFilledBy: takegVoices,
      takeGChunks: chunks,
      rerecordWanted: false,
    })
  }

  for (const s of sentences) {
    const text = (s.target_text || '').trim()
    const pod = podById.get(s.pod_id)
    const course = byCourse.get(pod.course_code)
    const entry = castEntryFor(course.voice_config && course.voice_config.podCast, s.speaker, s.pod_id)
    const gender = entry && entry.gender ? String(entry.gender).toLowerCase() : null
    if (!text) {
      // A LINE WITH NO TARGET TEXT IS NOT A LINE THAT DOES NOT EXIST.
      //
      // It used to be dropped here, before anything looked at it, and that
      // silence is what cost Aran a day: 168 of the 567 Senedd lines have never
      // been translated into Welsh, so his booth showed him 384 and said
      // nothing at all about the other 168 — and he read that, correctly, as
      // work that had gone missing between the pod page and his queue. He was
      // right that it was invisible and we told him twice that it was not there.
      //
      // So it is COUNTED, against the artist it is cast to, and the booth says
      // it in one line. It is deliberately NOT a queue line: there is nothing to
      // read, and a blank line offered at a microphone is worse than a number.
      // Nor is it `uncast` — that word means "nobody is cast to read this", a
      // different fact with a different fix, and it has never counted a line
      // that had no text in the first place.
      if (gender) {
        const b = bucketKey(courseDialect(course), gender)
        if (!notReady.has(b)) notReady.set(b, new Map())
        const forBucket = notReady.get(b)
        if (!forBucket.has(s.pod_id)) {
          forBucket.set(s.pod_id, {
            podId: s.pod_id,
            podSlug: pod.slug || null,
            podTitle: pod.title || null,
            courseCode: pod.course_code,
            lines: 0,
          })
        }
        forBucket.get(s.pod_id).lines += 1
      } else {
        untranslatedUncast += 1
      }
      continue
    }
    // A SOLO-READER POD IS CAST BY ITS READERS, NOT BY ITS CHARACTERS.
    //
    // Tom's ruling for the health seeds, 2026-09-16: one line per seed, no
    // character, read solo by each named voice. So ONE sentence becomes one
    // queue line PER READER here — two recordists on one line — where a pod
    // line is otherwise one line owned by the character's cast voice. The
    // sentence's `speaker` is not read at all, and nothing below this block
    // runs for such a pod: it has no character to hand a line on from, and
    // `uncast` cannot describe a line whose readers are named on the pod.
    //
    // Scored the ordinary way: a reader's own take of these words marks their
    // own line recorded, so whichever reader's clip ends up in the sentence's
    // single `target_audio_id` slot, neither is ever asked to read it twice.
    if (isSoloReaderPod(pod)) {
      for (const readerVoiceId of soloReaders(pod)) {
        const owner = aliasOwner.get(readerVoiceId)
        // A reader the language's register does not know has no gender and so
        // no bucket. Counted as uncast rather than guessed at, exactly as a
        // character with no cast entry is.
        if (!owner || !owner.gender) { uncast += 1; continue }
        const bucket = bucketKey(courseDialect(course), String(owner.gender).toLowerCase())
        if (!byBucket.has(bucket)) byBucket.set(bucket, [])
        const key = voiceTextKey(readerVoiceId, bucket, text)
        if (seen.has(key)) {
          const rep = seen.get(key)
          rep.duplicateOf.push({ sentenceId: s.id, podId: s.pod_id, courseCode: pod.course_code })
          const dupVoice = slotVoiceById.get(s.target_audio_id)
          if (dupVoice && !rep.filledBy.includes(dupVoice)) rep.filledBy.push(dupVoice)
          if (targetRerecordWanted(s)) rep.rerecordWanted = true
          duplicatesCollapsed += 1
          pushTakeG(s, pod, bucket, readerVoiceId, readerVoiceId)
          continue
        }
        const soloLine = {
          id: s.id,
          podId: s.pod_id,
          podSlug: pod.slug || null,
          podTitle: pod.title || null,
          order: s.global_order,
          text,
          knownText: s.known_text || null,
          // NO CHARACTER. The doubling Aran reported was a character per voice;
          // saying null here is the content model, not a missing value.
          speaker: null,
          courseCode: pod.course_code,
          voiceId: readerVoiceId,
          castVoiceId: readerVoiceId,
          textNormalized: normalizeForDb(text),
          duplicateOf: [],
          filledBy: slotVoiceById.get(s.target_audio_id) ? [slotVoiceById.get(s.target_audio_id)] : [],
          rerecordWanted: targetRerecordWanted(s),
        }
        seen.set(key, soloLine)
        byBucket.get(bucket).push(soloLine)
        pushTakeG(s, pod, bucket, readerVoiceId, readerVoiceId)
      }
      continue
    }

    // THE OWNER FIRST. A cast entry that names a voice id and omits gender is
    // still owned -- lineVoiceId resolves it, propagation files takes onto it
    // -- so it must be that voice's queue line too, or the queue and the take
    // disagree about one line (job #348 found exactly that: dropped here as
    // `uncast`, filled by propagation). Gender is a property of the voice:
    // read off the register's owner when the cast omits it. Only a line NOBODY
    // owns is uncast, and that one neither queues nor propagates.
    const voiceId = lineVoiceId(entry, register, courseDialect(course))
    const ownerGender = voiceId && aliasOwner.has(voiceId) ? String(aliasOwner.get(voiceId).gender || '').toLowerCase() : ''
    const lineGender = gender || ownerGender
    if (!voiceId && !lineGender) {
      // Never guessed, never silently dropped — surfaced as `uncast`.
      uncast += 1
      continue
    }
    // From the COURSE, never from the cast — the whole ruling in one line.
    const bucket = bucketKey(courseDialect(course), lineGender)

    // A LINE THIS ARTIST READ AND SOMEBODY ELSE NOW OWNS.
    //
    // 29 lines of the Welsh pod were RECAST from Aran to Catrin on purpose, to
    // separate the two roles (Tom, 2026-09-10). His takes of them are still
    // there and still linked and still what a learner hears — but the line
    // belongs to HER bucket now, so it left his queue entirely and his own
    // history simply stopped at the last line he still owns. That is what he
    // saw and reported: his recordings running to scene 14 and nothing after.
    //
    // The take is a fact about HIM; the casting is a fact about the LINE. They
    // are different facts and the queue only ever carried the second, so this
    // records the first: a line whose slot is filled by a voice OTHER than the
    // one now cast to read it is handed on, and it is reported to whoever
    // actually recorded it.
    //
    // It never becomes a queue line and never enters a count of work: it is
    // finished, by him, and re-offering it would be asking a voice artist to
    // re-record something he has already done — the worst outcome available
    // here. Whether those takes stay, move or are superseded when she records
    // hers is an editorial call and nothing here touches them.
    const slotVoice = slotVoiceById.get(s.target_audio_id)
    if (slotVoice) {
      const castVoiceId = entry && entry.voiceId ? String(entry.voiceId) : null
      const readerBucket = canonicalOwnerBucket(slotVoice, aliasOwner, courseDialect(course))
      if (readerBucket && readerBucket !== bucket) {
        if (!handedOn.has(readerBucket)) handedOn.set(readerBucket, new Map())
        const forReader = handedOn.get(readerBucket)
        if (!forReader.has(s.pod_id)) {
          forReader.set(s.pod_id, {
            podId: s.pod_id,
            podSlug: pod.slug || null,
            podTitle: pod.title || null,
            courseCode: pod.course_code,
            castTo: (entry && entry.name) || castVoiceId || 'somebody else',
            lines: 0,
          })
        }
        forReader.get(s.pod_id).lines += 1
      }
    }

    if (!byBucket.has(bucket)) byBucket.set(bucket, [])
    const castVoiceId = entry && entry.voiceId ? String(entry.voiceId) : null
    // WHAT ONE RECORDING MAY STAND FOR: every copy of this text owned by the
    // SAME voice, across the language (lineVoiceId). Keyed on text alone,
    // Bea's copy on swa_for_eng became the representative of Zawadi's
    // identical line on swa_for_fra, Zawadi's queue lost her only line, and
    // Bea's take was then filed onto it (job #336, 2026-09-12); keyed on the
    // voice, two voices of one gender never share a line and one voice cast
    // on two courses reads its line once.
    const key = voiceTextKey(voiceId, bucket, text)
    if (seen.has(key)) {
      // One recording, not three. The duplicate is remembered against the
      // representative so a finished take can fill every course's pod.
      const rep = seen.get(key)
      rep.duplicateOf.push({ sentenceId: s.id, podId: s.pod_id, courseCode: pod.course_code })
      // One recording fills every copy, so a filled slot on ANY copy is that
      // one recording — the collapse promise, read back.
      const dupVoice = slotVoiceById.get(s.target_audio_id)
      if (dupVoice && !rep.filledBy.includes(dupVoice)) rep.filledBy.push(dupVoice)
      // A want on ANY copy of this text wants the one recording that fills them
      // all — the collapse is by clip identity, so the flag has to collapse with
      // it or a want on cym_s's copy would be silently dropped.
      if (targetRerecordWanted(s)) rep.rerecordWanted = true
      if (s.target_audio_id) podLineByClip.set(s.target_audio_id, rep)
      duplicatesCollapsed += 1
      // The natural read collapses; the gapped read never does. See pushTakeG.
      pushTakeG(s, pod, bucket, voiceId, castVoiceId)
      continue
    }
    const line = {
      id: s.id,
      podId: s.pod_id,
      // WHICH BODY OF WORK THIS LINE BELONGS TO. `courseCode` says which course
      // and `kind` says it is dialogue, but neither can tell one pod from
      // another -- and a recordist with two pods open at once (Aran, from
      // 2026-09-03: the POD-1 conversations and the 567-line Senedd/S4C
      // session) sees them poured into one undifferentiated list. The slug is
      // the stable handle the surface groups on; the title is the pod's own
      // human name, there so a pod nobody has written a heading for can still
      // be named on the screen in words rather than by its slug.
      podSlug: pod.slug || null,
      podTitle: pod.title || null,
      order: s.global_order,
      // Which scene it is in, so the booth home can say where an unfinished pod picks up
      // ("starting scene 15": booth-home.cjs firstLeftOf, job #8·AA).
      scene: s.scene_number == null ? null : s.scene_number,
      text,
      knownText: s.known_text || null,
      speaker: s.speaker,
      courseCode: pod.course_code,
      // The voice this line BELONGS to (lineVoiceId) -- the one thing that
      // decides whose queue it is in and whose take may fill it.
      voiceId,
      // What the course's cast literally says, before the policy fills a
      // gender-only entry in. Kept for the take route's own check.
      castVoiceId,
      textNormalized: normalizeForDb(text),
      duplicateOf: [],
      // The voice(s) already occupying this line's slot, via its own FK and
      // every collapsed copy's. Empty when nothing is linked.
      filledBy: slotVoiceById.get(s.target_audio_id) ? [slotVoiceById.get(s.target_audio_id)] : [],
      rerecordWanted: targetRerecordWanted(s),
      // WHO SAYS WHAT EITHER SIDE OF THIS LINE. See exchangeContext above.
      context: exchangeContext(s, pod),
    }
    seen.set(key, line)
    if (s.target_audio_id) podLineByClip.set(s.target_audio_id, line)
    byBucket.get(bucket).push(line)
    pushTakeG(s, pod, bucket, voiceId, castVoiceId)
  }

  // ── SECOND SOURCE: anything else that needs re-recording ──────────────────
  //
  // Tom, 2026-08-14: the 18 failing LEGO-narration clips should "just ride the
  // new queue's existing design, since it's content-type-agnostic by language
  // and voice role" — explicitly NOT a bespoke path on the old system.
  //
  // So a queue item is not "a pod sentence". It is "a piece of this language
  // that needs a human voice". course_audio.rerecord_wanted carries the second
  // kind: any clip of any content type — presentation narration, encouragement,
  // instruction, course audio — flagged as needing a new take.
  //
  // ROUTED BY REQUIRED VOICE, NOT BY AUTHORSHIP. Who recorded the original is
  // frequently unknowable (presentation narration is stored under the shared
  // untagged voice 'human'), but which voice the REPLACEMENT needs is always
  // known, and that is what rerecord_wanted.voice_gender states. Guessing at
  // authorship is how a clip gets filed under the wrong person.
  //
  // These deliberately share the dedupe map above: if a wanted re-record has the
  // same normalised text as a pod line, it is the same clip identity and one
  // take serves both.
  // The castOn courses' KNOWN side too (knownSideCourses), but there ONLY a want that names this
  // register's reader (wantNamedVoiceId, cs #207·AI): an English clip of a Welsh course is offered to
  // the cast-on English reader when somebody asked for that reader by name, and to nobody by gender.
  const wantCourses = new Map([...knownSideCourses.entries(), ...byCourse.entries()])
  const wanted = await fetchRerecordWanted(db, [...wantCourses.keys()])
  // Every clip carrying a NAMED RE-QUEUE GRANT, by clip id, for the seed and LEGO sources below
  // (cs #896·AK): a grant on the clip a seed or LEGO slot holds puts that line back on the named
  // reader's list, exactly as it does a pod line (podLineByClip).
  const grantByClip = new Map()
  // ...and every clip carrying a SEED TEXT GRANT (new words, cs #461): it stands only on the one seed
  // line it names, never as a stand-alone 're-record' line of the old words.
  const textGrantByClip = new Map()
  for (const w of wanted) {
    const tg = seedTextGrant(w.rerecord_wanted)
    if (tg) { textGrantByClip.set(w.id, tg); continue }
    if (!byCourse.has(w.course_code) && !wantNamedVoiceId(w, register)) continue
    // A NAMED RE-QUEUE GRANT puts this one pod line back on one reader's list
    // (see requeueGrant). Read before every filter below, because it is about
    // the pod line this clip serves, not about the clip as a queue item.
    const grant = requeueGrant(w.rerecord_wanted)
    if (grant) grantByClip.set(w.id, grant)
    if (grant && podLineByClip.has(w.id)) {
      const pl = podLineByClip.get(w.id)
      pl.requeueFor = grant.voiceId
      pl.requeueBy = grant.by
    }
    const text = (w.text || '').trim()
    if (!text) continue
    // WHOSE CLIP IT IS, first (clipVoiceId): a clip stored under a real voice
    // id belongs to that voice whatever gender the want names -- Amina's
    // flagged clip was queued to Bea because both are female and the want
    // said only 'f' (job #351). The want's gender is the rule for the untagged
    // narration bucket, where the clip itself names nobody.
    const owner = clipVoiceId(w, wantCourses.get(w.course_code), register)
    const ownerGender = owner && register.aliasOwner.has(owner) ? String(register.aliasOwner.get(owner).gender || '').toLowerCase() : ''
    const gender = String(w.rerecord_wanted.voice_gender || ownerGender || '').toLowerCase()
    // AN OWNED CLIP IS ITS OWNER'S QUEUE LINE, GENDER OR NO GENDER -- the same
    // rule the pod source applies to a cast entry above (job #348/#351): a
    // community voice cast with no gender, whose want names none either, was
    // still counted `uncast` here while the take route let that voice record
    // it (cold-verify #355). Gender only decides the BUCKET, and an owned line
    // is found by owner id (linesForVoice), so an empty gender bucket is fine.
    // The gender rule holds only for the untagged narration bucket, where the
    // clip names nobody and a gender is the one thing that could be guessed.
    if (!owner && gender !== 'm' && gender !== 'f') {
      // No owner and no required voice stated — never guessed, surfaced as uncast.
      uncast += 1
      continue
    }
    // TARGET SIDE ONLY, ENFORCED — the header has always claimed this and the
    // pod and seed sources have always obeyed it, but this third source never
    // checked. `rerecord_wanted` is a flag on a CLIP, and a clip carries its own
    // language: 28 of the 56 lines in Aran's Welsh "re-record" section on
    // 2026-09-02 were ENGLISH — 18 presentation clips and 10 known-side lines,
    // "to escape from these angry eyes" among them — routed here purely because
    // they belonged to cym_n_for_eng and the want named a male voice. He was
    // one morning away from being asked to read English in a Welsh session.
    // Gender says WHICH voice; it never says which language, and only the
    // clip's own language does.
    let wLang = null
    try { wLang = canonicalLanguage(w.language) } catch { wLang = null }
    if (wLang !== language) { crossLanguage += 1; continue }
    // A clip belongs to a course, and the course states the dialect. Nothing is
    // read off the clip itself: a presentation clip is stored under the shared
    // untagged voice 'human', so it carries no dialect of its own to trust.
    const course = wantCourses.get(w.course_code)
    const bucket = bucketKey(courseDialect(course), gender)
    if (!byBucket.has(bucket)) byBucket.set(bucket, [])
    const voiceId = owner
    const key = voiceTextKey(voiceId, bucket, text)
    if (seen.has(key)) {
      // Same clip identity as a pod line already in the queue: the want belongs
      // to that line. This is the path that carries "re-record everything you
      // already recorded" — the text IS a live pod line, a take of it exists, and
      // without propagating the flag here finishQueue would score it recorded.
      const rep = seen.get(key)
      rep.duplicateOf.push({ audioId: w.id, courseCode: w.course_code })
      rep.rerecordWanted = true
      if (!rep.rerecordReason && w.rerecord_wanted.reason) rep.rerecordReason = w.rerecord_wanted.reason
      duplicatesCollapsed += 1
      continue
    }
    // PINNED TO THE TOP (Aran, 2026-12-02, cs #65·AO): a want carrying `pin_top: true` is a line a
    // course is waiting on — the Welsh v2 slots where NEITHER voice has a human take, the last audio
    // blockers before Wednesday's launch. It is the same re-record line (same clip id, same take route:
    // recordRerecordClip regenerates the clip in place, make-before-break), drawn as its own
    // 'pinned' card that the booth puts first. `known_text` on the want is the English shown beside it.
    const pinned = w.rerecord_wanted.pin_top === true
    const line = {
      id: w.id,
      podId: null,
      order: Number.MAX_SAFE_INTEGER,   // after the pod lines, stably
      text,
      knownText: pinned && typeof w.rerecord_wanted.known_text === 'string' ? w.rerecord_wanted.known_text : null,
      speaker: null,
      courseCode: w.course_code,
      voiceId,
      textNormalized: normalizeForDb(text),
      duplicateOf: [],
      // `kind` tells the surface how to READ this line. Narration text carries
      // <src>/<tgt> markup — it must be rendered, never read aloud as tags.
      kind: pinned ? PINNED_KIND : 'rerecord',
      role: w.role,
      rerecordWanted: true,
      rerecordReason: w.rerecord_wanted.reason || null,
      // WHY IT IS PINNED (Aran, 2026-12-07, cs #633·AQ): the pin's own reason and date, drawn under the line on
      // 'Record these first'. Null when the pin carries none; the booth then says nothing, never a guess.
      pinReason: pinned ? pinReasonOf(w.rerecord_wanted) : null,
      pinnedAt: pinned ? pinnedAtOf(w.rerecord_wanted) : null,
      // The same NAMED RE-QUEUE GRANT a pod line takes (requeueGrant), for a clip that is already
      // this reader's take: Kai 16 Nov (cs #207·AI) linked Aran's June angry-eyes takes as stopgaps
      // and wants them read again, so they stay on his list until his new take clears the want.
      ...(grant ? { requeueFor: grant.voiceId, requeueBy: grant.by } : {}),
    }
    seen.set(key, line)
    byBucket.get(bucket).push(line)
  }

  // ---- THIRD SOURCE: SEED SENTENCES ---------------------------------------
  //
  // See point 7 in the header. A seed is a real audio unit with its own FK, it
  // is CAST from voice_config.voices rather than guessed at, and on a TEST
  // FIXTURE its known (English) side is recordable too.
  //
  // Collapsed by clip identity in their OWN namespace, per role. Two things
  // hang on that. Welsh has 668 seed rows carrying 306 distinct sentences, so
  // the collapse is most of the work: one take fills every copy. And a seed line
  // must NOT collapse into a pod line that happens to read the same, because a
  // pod take links a pod sentence FK and would leave the seed's own FK empty --
  // the two look identical on screen and are different rows to fill.
  const { policyVoices } = register
  let knownLinkable = 0
  // THE GRANT ON A SEED OR LEGO SLOT'S CLIP, when it names the voice cast on that slot (Kai,
  // 23 Nov, cs #896·AK: fifteen of Dan's cym_sv2 seed takes had no full clip and go back on his
  // list). Without one a filled slot is a recording, as ever. The old take keeps serving until
  // his new one lands (the take seam swaps it in place, revision kept); the grant is retired by
  // retireRequeueGrants once it has.
  const requeuedClips = new Set()
  const slotGrant = (clipId, voiceId, seed = null, role = null) => {
    // A TEXT GRANT (cs #461) applies to its own seed's slot only, while that seed still says the old words.
    const tg = clipId ? textGrantByClip.get(clipId) : null
    if (tg) {
      const owner = register.aliasOwner.get(tg.voiceId)
      if ((owner ? owner.voiceId : tg.voiceId) !== voiceId || !seedTextGrantApplies(tg, seed, role, clipId)) return null
      requeuedClips.add(clipId)
      return { requeueFor: tg.voiceId, requeueBy: tg.by, newText: tg.newText, currentText: tg.expectText }
    }
    const g = clipId ? grantByClip.get(clipId) : null
    if (!g) return null
    const owner = register.aliasOwner.get(g.voiceId)
    if ((owner ? owner.voiceId : g.voiceId) !== voiceId) return null
    requeuedClips.add(clipId)
    return { requeueFor: g.voiceId, requeueBy: g.by }
  }
  if (policyVoices.length) {
    // Every course whose seeds this language reads: its own (target side) and
    // the courses a castOn names for the KNOWN side (castOnKnownSideCourses).
    const seedCourses = new Map([...byCourse.entries(), ...knownSideCourses.entries()])
    const seeds = await fetchSeeds(db, [...seedCourses.keys()])
    // WHERE EACH SEED IS SERVED: its course_running_order position. Read for
    // two reasons -- a served seed is recordable whatever its status (see
    // isRecordableSeed), and the known side is read in course order.
    const runningOrder = await fetchRunningOrder(db, [...seedCourses.keys()])
    const seedsByCourse = new Map()
    for (const seed of seeds) {
      if (!seedsByCourse.has(seed.course_code)) seedsByCourse.set(seed.course_code, [])
      seedsByCourse.get(seed.course_code).push(seed)
    }

    // One read for every clip a seed slot already points at, so "recorded" is
    // decided by the SLOT being filled by THIS voice -- not by "some clip of
    // this text exists somewhere", which is what the pod path can afford and a
    // seed cannot: a known-side take is filed under language 'eng' and would
    // never appear in a zzz recordist's own recorded-text set.
    const linkedIds = []
    for (const seed of seeds) {
      linkedIds.push(seed.known_audio_id, seed.target1_audio_id, seed.target2_audio_id)
    }
    const clipVoice = await clipFactsById('voice', db, linkedIds, audioVoicesById)
    // The ORIGIN of every clip a castOn-with-`synthetic` slot holds, so a slot
    // held only by synthetic speech can be told from one holding a human take.
    // Read only for those (course, role) slots: one live course's prompts today.
    const syntheticIds = new Set()
    {
      const wantOrigin = []
      for (const seed of seeds) {
        const course = seedCourses.get(seed.course_code)
        if (!course) continue
        const cast = seedCastEntry(course, policyVoices)
        for (const role of ['known', 'target1', 'target2']) {
          if (cast[role] && cast[role].synthetic && seed[`${role}_audio_id`]) wantOrigin.push(seed[`${role}_audio_id`])
        }
      }
      for (const [id, origin] of (await clipFactsById('origin', db, wantOrigin, audioOriginsById)).entries()) {
        if (origin && origin !== 'human') syntheticIds.add(id)
      }
    }

    // THE KNOWN SIDE'S "NO USABLE TAKE" RULE (Aran, 2026-10-13). An English
    // sentence that already has a healthy human take -- anybody's but this
    // language's own policy voices' -- is a LINK to make, not a line to read
    // again: it is counted (`knownLinkable`) and never queued. Linking it is a
    // separate, deliberate act (job #580 did the sandboxes; the live courses
    // wait on Tom).
    const knownTaken = knownSideCourses.size
      ? await usableHumanTakeKeys(db, language, 'known',
        seeds.filter((x) => knownSideCourses.has(x.course_code)).map((x) => x.known_text),
        new Set(policyVoices.flatMap((v) => [v.voiceId, ...(v.aliases || [])])),
        [...knownSideCourses.keys()])
      : new Set()

    const seedSeen = new Map()   // `${voice} ${role} ${text}` -> representative, language-wide
    for (const [courseCode, course] of seedCourses.entries()) {
      const knownSideOnly = !byCourse.has(courseCode)
      const roles = knownSideOnly ? ['known'] : [...SEED_TARGET_ROLES]
      // The one exception, and it is checked here rather than trusted from a
      // client: a fixture course's KNOWN side is recordable.
      if (!knownSideOnly && isTestFixtureCourse(courseCode)) roles.push('known')
      const courseSeeds = seedsByCourse.get(courseCode) || []
      if (!courseSeeds.length) continue

      for (const role of roles) {
        const bucket = seedBucketFor(course, role, policyVoices)
        if (!bucket) {
          // Not cast to a human recordist. Counted ONCE per (course, role) --
          // the uncast thing is the slot, not each of 668 sentences.
          uncast += 1
          continue
        }
        if (!byBucket.has(bucket)) byBucket.set(bucket, [])
        // The seed slot is cast to ONE policy voice by name (seedCastEntry),
        // so the owner is read straight off the cast, never off the gender.
        const cast = seedCastEntry(course, policyVoices)[role]
        const voiceId = cast.voiceId
        // A known side read across courses is ONE body of work in course order,
        // not four blocks one per course (Aran: the earliest seeds first).
        const crossCourse = knownSideOnly && role === 'known'

        for (const seed of courseSeeds) {
          // A recordist is never asked to record a sentence nobody has signed
          // off -- unless the course SERVES it (isRecordableSeed).
          if (!isRecordableSeed(seed, runningOrder)) continue
          const requeue = slotGrant(seed[`${role}_audio_id`], voiceId, seed, role)
          // A seed text grant (cs #461) shows the reader the NEW words: his take is filed under them and
          // lands together with the seed's text (seed-text-grant.cjs). The old take serves till then.
          const text = requeue && requeue.newText ? requeue.newText
            : String((role === 'known' ? seed.known_text : seed.target_text) || '').trim()
          if (!text) continue
          // FILL-ONLY: a policy-side cast never asks for a slot that already
          // holds a clip, whoever's (castOnEntries) -- unless the cast says to
          // queue a slot held only by SYNTHETIC speech (SYNTHETIC_MODES).
          // A STAND-IN (Aran's clone on the nv2/sv2 English known side, job #557) is queued the same way, castOn
          // switch or not — and, unlike a synthetic holder, his take REPLACES it (linkSeedSlotsByWords).
          const standInHeld = !!(cast.fillOnly && seed[`${role}_audio_id`] &&
            isReplaceableStandIn({ courseCode, role, voiceId: clipVoice.get(seed[`${role}_audio_id`]) }))
          const syntheticHeld = standInHeld || !!(cast.fillOnly && cast.synthetic &&
            (syntheticIds.has(seed[`${role}_audio_id`]) || (cast.syntheticSeeds && cast.syntheticSeeds.has(seed.id))))
          if (cast.fillOnly && seed[`${role}_audio_id`] && !syntheticHeld && !requeue) continue
          // A synthetic-held line is queued even where some other human take of
          // the text exists: that take is another speaker's, and the slot is
          // asking for this voice (Aran reads the North English prompts).
          if (crossCourse && !syntheticHeld && audioKeyCandidates(text).some((k) => knownTaken.has(k))) { knownLinkable += 1; continue }
          const fkVoice = clipVoice.get(seed[`${role}_audio_id`]) || null
          // Collapsed by SPOKEN WORDS (job #198): "she’s gone…" and "she's gone…" are one line.
          const key = `${voiceId}\u0000${role} ${spokenWordsKey(text)}`
          const position = seedPosition(seed, runningOrder)
          if (seedSeen.has(key)) {
            const rep = seedSeen.get(key)
            if (crossCourse && position < rep.seedOrder) rep.seedOrder = position
            rep.duplicateOf.push({ seedId: seed.id, courseCode, role })
            // Recorded means EVERY copy's slot is filled by this voice. A rep
            // that is linked while its duplicate is not would otherwise read as
            // done and leave the duplicate empty for good.
            rep.seedFilledBy.push(fkVoice)
            if (requeue && !rep.requeueFor) Object.assign(rep, requeue)
            // One copy still new makes the shared line new.
            if (seed.status !== 'released') rep.seedExisting = false
            if (syntheticHeld) { rep.syntheticHeld = (rep.syntheticHeld || 0) + 1; rep.knownByText = role === 'known' || rep.knownByText }
            duplicatesCollapsed += 1
            continue
          }
          const line = {
            id: seedLineId(seed.id, role),
            podId: null,
            // After every pod line and every wanted re-record, in seed order,
            // stably: a recordist's list must not reshuffle between loads.
            order: Number.MAX_SAFE_INTEGER,
            // The known side across courses: its earliest SERVED position over
            // every copy (lowered above as copies collapse in).
            seedOrder: crossCourse ? position : seed.seed_number,
            ...(crossCourse ? { sortGroup: '' } : {}),
            text,
            // The crib. On the known-side line the target is the crib, and on a
            // target line the known side is -- each says what the other is.
            knownText: role === 'known'
              ? (seed.target_text || null)
              : (seed.known_text || null),
            speaker: null,
            courseCode,
            voiceId,
            textNormalized: normalizeForDb(text),
            duplicateOf: [],
            kind: 'seed',
            role,
            seedId: seed.id,
            seedNumber: seed.seed_number,
            seedFilledBy: [fkVoice],
            // A released seed is already in the course (its LEGOs and phrases
            // are live, in this voice); the line only asks for the one
            // whole-sentence take it lacks. Anything else is a genuinely new
            // seed. The recordist's screen words the two differently.
            seedExisting: seed.status === 'released',
            rerecordWanted: false,
            // How many copies of this line sit in a slot held only by synthetic
            // speech, and -- for a known line -- that its own recordist's key set
            // may vouch for it (take-selection knownByText): such a slot is not
            // moved by the take while the switch is off, so the slot cannot.
            ...(syntheticHeld ? { syntheticHeld: 1, knownByText: role === 'known' } : {}),
            // A KNOWN SIDE READ ACROSS COURSES is read by a voice of the known language, whose own
            // key set vouches for the words (job #198: "he needs to look for work", read for North
            // at 11:00 and asked for again on the South card at 11:07, 27 Oct).
            ...(crossCourse ? { knownByText: true } : {}),
            ...(requeue || {}),
          }
          seedSeen.set(key, line)
          byBucket.get(bucket).push(line)
        }
      }
    }

    // ── FIFTH SOURCE: LEGOS WITH AN EMPTY TARGET SLOT (job #366) ────────────
    //
    // Aran, 2026-10-14: a LEGO corrected in a sandbox ('ein rhai ni', South
    // S0181L02) had its target1/target2 links emptied and no way back into a
    // booth — this file built seed and phrase lines only, and the quarry (the
    // one route that reaches course_legos) is test-fixture only.
    //
    // A LEGO row of a LEGO_QUEUE_COURSES course, of a seed the course serves
    // (isRecordableSeed), whose target1 or target2 slot is EMPTY, is a line for
    // the voice cast on that role — the seed's own cast (seedCastEntry), so the
    // queue, the take route and linkLegoTake cannot disagree. FILL-ONLY by
    // construction: a filled slot is not work, whoever's clip fills it, and a
    // take is never linked over one. Collapsed by exact text per (voice, role),
    // like a seed: one take fills every empty copy. Scored by its own slots
    // (slotFilledBy), never by "a take of these words exists" — a take only
    // counts here once it is linked, so a line cannot read as done while a
    // slot is still silent.
    //
    // A SLOT FILLED BY THE CAST VOICE'S OWN TAKE STAYS A LINE, RECORDED (Aran,
    // 2026-10-15, job #791). Until then a linked LEGO simply left the queue, so
    // the booth's LEGO section could never count one: every saved take shrank
    // the total and the section read "0 recorded" however much he had read.
    // Recorded means EVERY copy of the text is filled by this voice; one empty
    // copy keeps the line open. A slot held by anyone else's clip is still not
    // work (fill-only) and still is not listed.
    const legoCourses = [...byCourse.keys()].filter(isLegoQueueCourse)
    const legoRows = legoCourses.length ? await fetchLegos(db, legoCourses) : []
    const seedByKey = new Map(seeds.map((s) => [`${s.course_code}:${s.seed_number}`, s]))
    // Course order: the seed's served position, then the LEGO's place in it.
    // Sorted BEFORE collapsing, so the line a text keeps is its earliest-served copy.
    const servedLegos = []
    for (const lego of legoRows) {
      const seed = seedByKey.get(`${lego.course_code}:${lego.seed_number}`)
      if (!byCourse.has(lego.course_code) || !seed || !isRecordableSeed(seed, runningOrder)) continue
      servedLegos.push({ lego, seed, at: seedPosition(seed, runningOrder) * 100 + lego.lego_index })
    }
    servedLegos.sort((a, b) => a.at - b.at)
    const legoClips = await clipFactsById('voiceText', db, servedLegos.flatMap(({ lego }) => SEED_TARGET_ROLES.map((r) => lego[`${r}_audio_id`])), audioVoiceTextById)
    const legoSeen = new Map()
    const legoFills = new Map() // line -> { fills: [voice], empty: copies with a silent slot }
    for (const { lego, at } of servedLegos) {
      const course = byCourse.get(lego.course_code)
      const text = String(lego.target_text || '').trim()
      if (!text) continue
      const cast = seedCastEntry(course, policyVoices)
      for (const role of SEED_TARGET_ROLES) {
        const bucket = seedBucketFor(course, role, policyVoices)
        if (!bucket) continue
        const voiceId = cast[role].voiceId
        const clip = lego[`${role}_audio_id`] ? (legoClips.get(lego[`${role}_audio_id`]) || {}) : null
        const heldBy = clip ? (clip.voice || null) : null
        if (clip && !legoTakeIsCastVoices(heldBy, cast[role])) continue
        // His voice but not these words (job #818): listed, and still to record.
        const held = !!clip && legoClipSaysText(clip.text, text)
        const requeue = slotGrant(lego[`${role}_audio_id`], voiceId)
        const key = `${voiceId}\u0000${role} ${spokenWordsKey(text)}`
        if (legoSeen.has(key)) {
          const rep = legoSeen.get(key)
          if (requeue && !rep.requeueFor) Object.assign(rep, requeue)
          rep.duplicateOf.push({ legoRowId: lego.id, courseCode: lego.course_code, role })
          if (held) legoFills.get(rep).fills.push(heldBy); else { legoFills.get(rep).empty += 1; if (!clip) legoFills.get(rep).silent += 1 }
          duplicatesCollapsed += 1
          continue
        }
        const line = {
          id: legoLineId(lego.id, role),
          podId: null,
          order: Number.MAX_SAFE_INTEGER,
          seedOrder: at,
          text,
          knownText: lego.known_text || null,
          speaker: null,
          courseCode: lego.course_code,
          voiceId,
          textNormalized: normalizeForDb(text),
          duplicateOf: [],
          kind: 'lego',
          role,
          legoRowId: lego.id,
          legoId: lego.lego_id || null,
          seedNumber: lego.seed_number,
          slotFilledBy: [],
          // ONE RECORDING FOR THE SAME WORDS (Aran; take-selection isLineRecorded, job #198): a
          // take of exactly these words — a seed, a phrase, another course — records this LEGO too.
          byWords: true,
          rerecordWanted: false,
          ...(requeue || {}),
        }
        legoSeen.set(key, line)
        legoFills.set(line, held ? { fills: [heldBy], empty: 0, silent: 0 } : { fills: [], empty: 1, silent: clip ? 0 : 1 })
        if (!byBucket.has(bucket)) byBucket.set(bucket, [])
        byBucket.get(bucket).push(line)
      }
    }
    for (const [line, { fills, empty, silent }] of legoFills) { line.slotFilledBy = empty ? [] : fills; if (silent) line.slotSilent = true }
    // A granted clip now stands on its seed / LEGO line; the second source's stand-alone
    // 're-record' line for the same clip would be the same work listed twice.
    if (requeuedClips.size) {
      for (const [b, lines] of byBucket) byBucket.set(b, lines.filter((l) => !(l.kind === 'rerecord' && requeuedClips.has(l.id))))
    }

    // ── THE MINIMAL PHRASE SET ──────────────────────────────────────────────
    // Tom, 2026-09-02: "ideally I just want the minimal phrase set, that I can
    // record so we can test the dice and splice approach."
    //
    // The smallest set of pieces that, spliced, regenerates every practice
    // phrase up to a seed ceiling: the covering LEGOs, plus the single words no
    // LEGO covers. Computed by services/voice-engine/lego-quarry.cjs, which is
    // also what the measurement report calls, so the count on the screen and
    // the count in the report cannot drift apart.
    //
    // TEST FIXTURES ONLY, and that gate is the point rather than caution. This
    // is an experiment about whether spliced audio is acceptable at all; Aran
    // and Catrin must not open their Welsh link tomorrow to find a section
    // nobody asked them to read. Same gate as the known-side exception.
    //
    // Cast like a seed's target1 — a quarry piece is target-side by
    // construction, and it belongs to whoever reads that course's target.
    for (const [courseCode, course] of byCourse.entries()) {
      if (!isTestFixtureCourse(courseCode)) continue
      const voice = seedCastEntry(course, policyVoices).target1
      if (!voice || !voice.gender) continue
      let quarry = null
      try {
        quarry = await buildLegoQuarry(db, courseCode, { maxSeed: quarryMaxSeed })
      } catch (err) {
        // A queue that 500s is a recordist who cannot record anything. The
        // minimal set is an addition to this screen, so it fails as an absence.
        console.warn(`[Recordist] minimal set unavailable for ${courseCode}: ${err.message}`)
        continue
      }
      if (!quarry) continue
      // THE SIZE OF THE SET, not what is left of it. The remainder is the
      // roster's own tally, computed from this recordist's takes -- two numbers
      // in two places, neither pretending to be the other.
      quarryStats = {
        courseCode,
        maxSeed: quarry.maxSeed,
        pieces: quarry.stats.quarryPieces,
        legos: quarry.stats.quarryLegos,
        words: quarry.stats.quarryFallbackWords,
        sentences: quarry.stats.seedsWhole,
        lines: quarry.stats.lines,
        // Rounded to whole minutes on purpose: this is an estimate of how long
        // an evening's reading is, and a decimal place would be a lie about it.
        minutes: Math.max(1, Math.round(quarry.stats.totalSeconds / 60)),
      }
      const bucket = bucketKey(courseDialect(course), voice.gender)
      if (!byBucket.has(bucket)) byBucket.set(bucket, [])

      // WHOSE VOICE FILLS EACH PIECE'S SLOT. A covering LEGO owns a row, and a
      // take is linked into course_legos.target1_audio_id -- so the slot is the
      // estate's own statement that this piece is done, and by whom. Resolved
      // to a voice rather than left as "has audio", because a slot filled by
      // somebody else is not this recordist's take (#378, 2026-09-03).
      const pieceVoice = await clipFactsById('voice', db, quarry.pieces.map((p) => p.audioId), audioVoicesById)

      quarry.pieces.forEach((piece, i) => {
        byBucket.get(bucket).push({
          // The LEGO's OWN id, not its normalised text: on this estate lego_id
          // IS the target text, and the two differ the moment a LEGO carries
          // punctuation or a capital. The take route looks the row up by it.
          id: quarryLineId(courseCode, piece.source, piece.source === 'lego' ? piece.legoId : piece.key),
          podId: null,
          // Between the re-records and the seed sentences: it is new reading,
          // but it is the one thing Tom came here to do tonight.
          order: Number.MAX_SAFE_INTEGER - 1,
          // Longest first, preserved: the hardest reads happen while the voice
          // is fresh and the single words are the easy tail.
          seedOrder: i,
          text: piece.text,
          // A LEGO carries its own English; a fallback word is a span of a
          // sentence and has no gloss of its own. Nothing is invented for it.
          knownText: piece.knownText,
          speaker: null,
          courseCode,
          voiceId: voice.voiceId,
          textNormalized: normalizeForDb(piece.text),
          duplicateOf: [],
          kind: 'quarry',
          role: 'target1',
          // THE SPEED. This is what stops the booth advancing off the line
          // while he is still mid-piece: a gapped read is full of pauses that
          // look exactly like the end of a take.
          readStyle: piece.readStyle,
          quarrySource: piece.source,
          legoId: piece.legoId,
          // A LEGO piece is scored BY ITS OWN SLOT, exactly as a seed is: the
          // clip in that slot is what the splicer will reach for, so it is what
          // "recorded" has to mean. Null -- never an empty array -- on a
          // fallback WORD, which owns no row and is scored by clip identity
          // instead. take-selection.cjs reads this and nothing else reads it.
          slotFilledBy: piece.source === 'lego'
            ? (piece.audioId ? [pieceVoice.get(piece.audioId) || null] : [])
            : null,
          rerecordWanted: false,
        })
      })

      // The seed sentences of a fixture course are ALREADY in this queue as
      // 'seed' lines, read whole at natural pace — which is exactly the second
      // speed of the minimal set. They are not duplicated here.
    }
  }

  // ONE BODY OF WORK AT A TIME, then the position within it. Sorting the merged
  // queue by the bare line number is what put a POD-1 line at position 10 of
  // Aran's 512, stranded inside an otherwise unbroken Senedd run: every pod
  // numbers its own lines from 1, so POD-1's line 117 and the Senedd pod's line
  // 117 compare equal and the two sessions comb into each other. The number is
  // only meaningful INSIDE a pod, so the pod is sorted on first.
  //
  // Hoisted out of the seed block deliberately: a language with no policy voices
  // was skipping this sort entirely and living off insertion order. The
  // comparator reproduces that insertion order exactly, so nothing moves there —
  // but the queue is now ordered by one rule rather than by two.
  for (const lines of byBucket.values()) lines.sort(compareQueueLines)

  return { byBucket, notReady, handedOn, untranslatedUncast, uncast, crossLanguage, duplicatesCollapsed, takeGUnalignable, knownLinkable, quarry: quarryStats, courses: [...byCourse.keys(), ...knownSideCourses.keys()], courseDialects }
}


// ── FOURTH SOURCE: PRACTICE PHRASES, two passes, in batches (job #619) ───────
//
// The rules are in phrase-queue.cjs (pure); this is the read, the cache, the
// serve and the link. Kept OUT of buildLanguageLines on purpose: that read is
// at most a minute old whenever a booth asks, and ~32k phrase rows each time is
// load nobody asked for. Phrase CONTENT changes rarely, and whether a line is
// recorded is answered fresh on every request from the reader's own takes
// (recordedTextKeys, by text), so the plan may be a few minutes old without a
// reader ever being asked for a line they have read.

const PHRASE_PLAN_TTL_MS = 5 * 60_000
const PHRASE_PLANS = new WeakMap() // db -> { plan, at, building, languages, languagesAt }

/** Every row of a query, paged 1000 at a time (PostgREST's cap). */
async function allPages(build) {
  const out = []
  for (let from = 0; ; from += 1000) {
    let { data, error } = await build(from, from + 999)
    // Three tries, not two (Eleri, 2026-10-29): on a slow database a page that timed out once
    // often answers the second or third time, and one lost page throws the whole plan away.
    for (let again = 0; error && again < 2; again += 1) ({ data, error } = await build(from, from + 999))
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}

/**
 * The voice of each named clip: primary-key lookups, 100 ids a read, within the limit of six
 * it shares with readBatches, each retried twice.
 */
async function clipVoicesById(db, ids) {
  const out = new Map()
  const chunks = []
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
  let next = 0
  const read = (chunk) => inClipReadPlace(() => db.from('course_audio').select('id, voice_id').in('id', chunk))
  const worker = async () => {
    while (next < chunks.length) {
      const chunk = chunks[next++]
      let { data, error } = await read(chunk)
      for (let again = 0; error && again < 2; again += 1) ({ data, error } = await read(chunk))
      if (error) throw new Error(error.message)
      for (const row of data || []) out.set(row.id, row.voice_id)
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, chunks.length) }, worker))
  return out
}

/**
 * One course's phrases, in 50-seed chunks, 8 at a time: each chunk is an index
 * range scan. One OFFSET-paged read of the course hit the 8 s statement timeout
 * (phrase-proof-router, job #562); this reads both sandboxes in ~2.3 s.
 */
async function readCoursePhrases(db, courseCode, maxSeed) {
  const starts = []
  for (let lo = 1; lo <= maxSeed; lo += 50) starts.push(lo)
  const out = []
  for (let i = 0; i < starts.length; i += 8) {
    const got = await Promise.all(starts.slice(i, i + 8).map((lo) => allPages((a, b) => db
      .from('course_practice_phrases')
      .select('id, seed_number, lego_index, position, phrase_role, target_text, known_text, known_audio_id, target1_audio_id, target2_audio_id')
      .eq('course_code', courseCode).gte('seed_number', lo).lt('seed_number', lo + 50)
      .in('phrase_role', ['build', 'use', 'practice'])
      .order('seed_number').order('lego_index').order('position')
      .range(a, b))))
    for (const rows of got) out.push(...rows)
  }
  return out
}

/** The canonical languages the phrase-queue courses are read in, cached with the plan. */
async function phraseQueueLanguages(db) {
  const e = PHRASE_PLANS.get(db) || {}
  if (e.languages && Date.now() - e.languagesAt < PHRASE_PLAN_TTL_MS) return e.languages
  const { data, error } = await db.from('courses').select('course_code, target_lang, known_lang')
    .in('course_code', Object.keys(phraseQueue.PHRASE_QUEUE_COURSES))
  if (error) throw new Error(`phrase course read failed: ${error.message}`)
  const langs = new Set()
  for (const c of data || []) {
    for (const l of [c.target_lang, c.known_lang]) { try { langs.add(canonicalLanguage(l)) } catch { /* not a language */ } }
  }
  e.languages = langs
  e.languagesAt = Date.now()
  PHRASE_PLANS.set(db, e)
  return langs
}

/**
 * THE PLAN: every phrase line of every phrase-queue course, keyed by the voice
 * that reads it. The cast is the seed cast (seedCastEntry) — target1/target2 from
 * the course's voice_config, the known side from a castOn of the known
 * language's policy — so a phrase is read by exactly who reads its seed.
 */
async function buildPhrasePlan(db, memo = new Map()) {
  // A RETRY RESUMES (Eleri, 2026-10-29). On a database too slow to read the whole plan inside its
  // 8 s statement cap, a build that throws away every read it made when one read fails never
  // finishes — the booth then served `phrases: {unavailable}` to everyone for as long as that
  // lasted, and a practice-phrase batch opened as an empty "all done". Each read is kept in `memo`
  // (held by getPhrasePlan, dropped with the plan) so the next attempt only redoes what failed.
  const stage = async (key, read) => {
    if (memo.has(key)) return memo.get(key)
    let got
    try { got = await read() } catch (err) { throw new Error(`phrase plan read '${key}': ${err.message}`) }
    memo.set(key, got)
    return got
  }
  const policies = await stage('policies', () => loadPolicies(db))
  const voicesFor = (lang) => policyVoiceList(policies.find((row) => {
    try { return canonicalLanguage(row.language) === lang } catch { return false }
  }))
  const courses = await stage('courses', async () => {
    const { data, error } = await db.from('courses')
      .select('course_code, voice_config, target_lang, known_lang, dialect')
      .in('course_code', Object.keys(phraseQueue.PHRASE_QUEUE_COURSES))
    if (error) throw new Error(`phrase course read failed: ${error.message}`)
    return data
  })

  const casts = []
  const allSpellings = new Set()
  for (const course of courses || []) {
    let tl = null, kl = null
    try { tl = canonicalLanguage(course.target_lang) } catch { tl = null }
    try { kl = canonicalLanguage(course.known_lang) } catch { kl = null }
    const t = tl ? seedCastEntry(course, voicesFor(tl)) : {}
    const k = kl ? seedCastEntry(course, voicesFor(kl)) : {}
    const roles = {}
    for (const role of ['target1', 'target2']) if (t[role] && t[role].voiceId) roles[role] = { entry: t[role], language: tl }
    if (k.known && k.known.voiceId) roles.known = { entry: k.known, language: kl }
    for (const r of Object.values(roles)) {
      r.spellings = [r.entry.voiceId, ...(r.entry.aliases || [])]
      for (const sp of r.spellings) allSpellings.add(sp)
    }
    if (Object.keys(roles).length) casts.push({ course, roles })
  }

  // WHOSE TAKE A FILLED SLOT HOLDS, for the cast voices only (ownClips, per course below): a slot
  // holding a clip by any other voice (an imported original, a synthetic clip) is 'other' and is
  // never this queue's work. Read by the id each phrase slot names — a primary-key lookup — and
  // NOT by scanning course_audio for the cast voices' clips: nothing indexes voice_id, so that scan
  // walked the table in id order and hit the 8 s statement cap the day the database turned slow
  // (Eleri, 2026-10-29); the plan then never built and every practice-phrase batch opened empty.

  const byVoice = new Map()
  const knownByVoice = new Map()
  const batchCounts = {}
  const stats = {}
  await Promise.all(casts.map(async ({ course, roles }) => {
    const code = course.course_code
    const [order, legos, flags] = await Promise.all([
      stage(`order:${code}`, () => allPages((a, b) => db.from('course_running_order').select('seed_number, position')
        .eq('course_code', code).order('position').range(a, b))),
      stage(`legos:${code}`, () => allPages((a, b) => db.from('course_legos').select('seed_number, lego_index, is_new, known_text, target_text')
        .eq('course_code', code).order('seed_number').order('lego_index').range(a, b))),
      stage(`flags:${code}`, () => allPages((a, b) => db.from('phrase_proof_flags').select('phrase_id, flagged')
        .eq('course_code', code).order('phrase_id').range(a, b))),
    ])
    const positions = new Map()
    for (const o of order) if (!positions.has(o.seed_number)) positions.set(o.seed_number, o.position)
    // A COURSE WITH NO RUNNING ORDER plays its seeds by seed number (course_running_order's own
    // rule: "No row for a course = order by seed_number"; seedPosition() does the same), and the
    // seeds it serves are the recordable ones (RECORDABLE_SEED_STATUSES) — the seeds whose
    // sentences and LEGOs the booth already queues. Frisian (job #587) is such a course. A course
    // WITH a running order (both Welsh sandboxes) never makes this read, so its plan is unchanged.
    if (!order.length) {
      const seedRows = await stage(`seeds:${code}`, () => allPages((a, b) => db.from('course_seeds').select('seed_number, status')
        .eq('course_code', code).order('seed_number').range(a, b)))
      for (const s of seedRows) if (RECORDABLE_SEED_STATUSES.has(s.status)) positions.set(s.seed_number, s.seed_number)
    }
    const maxSeed = [...positions.keys()].reduce((m, n) => Math.max(m, n), 0)
    // A phrase waiting on new words (cs #42) is planned as those words with empty target slots; the live row is untouched.
    const phrases = (maxSeed ? await stage(`phrases:${code}`, () => readCoursePhrases(db, code, maxSeed)) : []).map(phraseTextSwaps.overlay)
    const slotIds = new Set()
    for (const p of phrases) for (const col of ['known_audio_id', 'target1_audio_id', 'target2_audio_id']) if (p[col]) slotIds.add(p[col])
    const voiceOf = await stage(`clips:${code}`, () => clipFactsById('voice', db, [...slotIds], clipVoicesById))
    const ownClips = new Map()
    for (const [id, voice] of voiceOf) if (allSpellings.has(voice)) ownClips.set(id, voice)
    const planRoles = {}
    for (const [role, r] of Object.entries(roles)) {
      planRoles[role] = {
        holderOf: (p, rl) => { const id = p[`${rl}_audio_id`]; return id ? (ownClips.get(id) || 'other') : '' },
        isMine: (v) => r.spellings.includes(v),
        // A STAND-IN (Aran's clone on the nv2/sv2 English known side, job #557) is still this reader's work: the
        // line stays queued, and his take replaces that clip (linkPhraseTake). Any other voice's clip is not work.
        standInOf: (p, rl) => { const id = p[`${rl}_audio_id`]; return id && isReplaceableStandIn({ courseCode: code, role: rl, voiceId: voiceOf.get(id) }) ? id : null },
      }
    }
    const plan = phraseQueue.planCourse({
      courseCode: code, positions, legos, phrases, roles: planRoles,
      flagged: new Set(flags.filter((f) => f.flagged).map((f) => f.phrase_id)),
    })
    batchCounts[code] = plan.batches
    stats[code] = plan.stats
    for (const [role, r] of Object.entries(roles)) {
      const lines = plan.linesByRole[role].map((l) => ({ ...l, voiceId: r.entry.voiceId, language: r.language }))
      if (role === 'known') {
        if (!knownByVoice.has(r.entry.voiceId)) knownByVoice.set(r.entry.voiceId, [])
        knownByVoice.get(r.entry.voiceId).push(lines)
      } else {
        if (!byVoice.has(r.entry.voiceId)) byVoice.set(r.entry.voiceId, [])
        byVoice.get(r.entry.voiceId).push(...lines)
      }
    }
  }))
  // The known side is ONE line per text across both courses (mergeAcrossCourses).
  for (const [voiceId, lists] of knownByVoice) {
    if (!byVoice.has(voiceId)) byVoice.set(voiceId, [])
    byVoice.get(voiceId).push(...phraseQueue.mergeAcrossCourses(lists))
  }
  return { byVoice, batchCounts, stats, builtAt: new Date().toISOString() }
}

/**
 * The plan, from the cache. Stale-while-revalidate: past its TTL the old plan is
 * served while a new one is built, so only the very first read is cold.
 */
function getPhrasePlan(db) {
  let e = PHRASE_PLANS.get(db)
  if (!e) { e = {}; PHRASE_PLANS.set(db, e) }
  PHRASE_PLAN_DBS.add(db)
  if (e.plan && Date.now() - e.at < PHRASE_PLAN_TTL_MS) return Promise.resolve(e.plan)
  // A COLD PLAN THAT JUST FAILED IS NOT REBUILT BY THE NEXT CALLER (Aran's slow booth, 2026-10-29, job #602): with no
  // plan in hand, every caller waited out a full build that hit the statement timeout (~5 s, twice per take), and
  // since nothing was cached the next take paid it again. Inside this window the failure is replayed at once.
  if (!e.plan && !e.building && e.failedAt && Date.now() - e.failedAt < PHRASE_PLAN_FAIL_COOLDOWN_MS) return Promise.reject(e.failure)
  // A PERSON NEVER WAITS BEHIND A HELD-BACK BUILD (cs #409·AO, 2026-12-03): the boot warm builds the plan from a
  // timer, which the database governor holds back as background work; a booth request with no plan in hand that
  // joined it waited with it (Aran's re-record batch: 108 s just after a restart). Such a request builds for itself,
  // ungoverned; the reads already made are shared through the memo.
  const human = inHumanRequest()
  if (!e.building || (human && !e.plan && e.buildingInBackground)) {
    // The reads of a failed attempt are kept for five minutes so the next attempt resumes (buildPhrasePlan).
    if (!e.memo || Date.now() - e.memoAt > PHRASE_PLAN_TTL_MS) { e.memo = new Map(); e.memoAt = Date.now() }
    e.buildingInBackground = !human
    const mine = e.building = buildPhrasePlan(db, e.memo).then((plan) => {
      // An edit that landed mid-build dropped this entry: hand the plan to its caller, keep nothing.
      if (PHRASE_PLANS.get(db) !== e) return plan
      e.plan = plan; e.at = Date.now(); e.failedAt = 0; e.failure = null
      if (e.building === mine) { e.building = null; e.memo = null }
      return plan
    }, (err) => { if (e.building === mine) { e.building = null; e.failedAt = Date.now(); e.failure = err } throw err })
    // A background refresh that fails must not become an unhandled rejection.
    if (e.plan) e.building.catch((err) => console.warn(`[Recordist] phrase plan refresh failed: ${err.message}`))
  }
  return e.plan ? Promise.resolve(e.plan) : e.building
}

const PHRASE_PLAN_FAIL_COOLDOWN_MS = 30_000

/**
 * The plan if one is cached (stale is fine), else null — never waits for a build. A cold plan is started in the
 * background so the next reader finds it. For best-effort writes that run inside a booth take's reply: a take must
 * not wait on (or be slowed by a failing) whole-estate plan build (job #602).
 */
function peekPhrasePlan(db) {
  const e = PHRASE_PLANS.get(db)
  const plan = e && e.plan ? e.plan : null
  getPhrasePlan(db).catch(() => {})
  return plan
}

/** Mark the plan stale (a phrase take landed): the next read refreshes it behind the stale copy. */
function invalidatePhrasePlan(db) {
  const e = PHRASE_PLANS.get(db)
  if (e) { e.at = 0; e.memo = null } // reads kept from a failed build would carry the old slots
}

/**
 * A PHRASE TAKE LANDED: let the plan go stale within a minute, not at once (Catrin, 2026-11-24, cs #216).
 * Marking it stale on EVERY take (invalidatePhrasePlan) rebuilt the whole plan — both Welsh sandboxes'
 * phrases, LEGOs and every slot's clip voice, ~1,000 reads — behind almost every take: production logged
 * ~3,500 booth statements a minute while she read phrases against ~300-1,000 with nobody recording, on a
 * database already slow, and her Next batch queue build had to compete with it. A take changes no line's
 * words and no batch's cut; whether a line is recorded is read fresh from the reader's own takes on every
 * request (phraseLineRecorded's recordedKeys), and a phrase link is fill-empty only, so a plan up to a
 * minute old links and counts exactly as a fresh one. Edits still use invalidatePhrasePlan (at once).
 */
const PHRASE_PLAN_AFTER_TAKE_MS = 60_000
function phraseTakeLanded(db, now = Date.now()) {
  const e = PHRASE_PLANS.get(db)
  if (!e) return
  e.at = Math.min(e.at, now - PHRASE_PLAN_TTL_MS + PHRASE_PLAN_AFTER_TAKE_MS)
  e.memo = null
}

/**
 * A COMMITTED COURSE EDIT (edit / edit-batch) changed the words of some lines: forget the
 * phrase plan outright — not merely stale, so the next read waits for the new words rather than
 * being served the old ones once more — and every language's cached lines, which in turn drops
 * each voice's cached booth queue and its Re-record list (recordist-router, job #378/#788).
 *
 * Aran, 2026-10-26 (job #113): job #107 edited ten of his phrases and looked at his Re-record
 * card straight away; it showed Catrin's one changed LEGO but none of his ten, because the
 * phrase plan (PHRASE_PLAN_TTL_MS) and the booth's queue cache still held the old words, so his
 * lines still matched his old takes and nothing looked changed. Minutes later they all appeared.
 * Edits are rare and a reader looks at once, so an edit pays for one cold rebuild.
 */
const PHRASE_PLAN_DBS = new Set() // every db a plan was built against (WeakMap cannot be walked)
function afterCourseContentEdit() {
  for (const db of PHRASE_PLAN_DBS) PHRASE_PLANS.delete(db)
  PHRASE_PLAN_DBS.clear()
  invalidateLanguageQueueCache()
}

/** A phrase line as isLineRecorded reads it: any copy's slot, or a take of the text. */
function phraseLineRecorded(line, recordedKeys, spellings) {
  return isLineRecorded({
    role: line.role,
    text: line.text,
    filledBy: line.copies.map((c) => c.holder),
    // The known side is read by a voice OF the known language, so its own key
    // set vouches for the text (take-selection knownByText).
    knownByText: true,
  }, { recordedKeys, spellings })
}

/**
 * One served phrase line, on the wire in finishQueue's shape. `primary` is the reader's first
 * phrase course: the line names its home card (booth-home phraseTrackKey, job #179).
 */
function phraseWireLine(line, recordist, primary = null) {
  return {
    id: line.id,
    order: Number.MAX_SAFE_INTEGER,
    text: line.text,
    knownText: line.knownText,
    speaker: null,
    courseCode: line.courseCode,
    recorded: !!line.recorded,
    clipUrl: line.recorded ? `/api/recording/voice/${encodeURIComponent(recordist.voiceId)}/line/${encodeURIComponent(line.id)}/clip` : null,
    rerecordWanted: false,
    alsoFills: Math.max(0, line.copies.length - 1),
    kind: 'phrase',
    podId: null,
    podSlug: null,
    podTitle: null,
    role: line.role,
    rerecordReason: null,
    // RECORDED BY WORDS, SILENT IN THE COURSE (cs #661): see unlinkedSlot.
    unlinked: !!line.recorded && SEED_TARGET_ROLES.includes(line.role) && line.copies.some((c) => !c.holder && !c.standIn && !c.pendingSwap),
    seedNumber: line.seedNumber || null,
    seedExisting: null,
    readStyle: 'natural',
    quarrySource: null,
    takeGChunks: null,
    // A practice phrase is course content built by the course builder; its
    // text is changed there (proof page / builder), never from the booth.
    canEditText: false,
    context: null,
    duplicateSentenceIds: [],
    phrasePass: line.pass,
    phraseBatch: line.batch,
    phraseTrack: phraseTrackKey(line.pass, line.courseCode, primary || line.courseCode),
    phraseRole: line.phraseRole,
  }
}

/**
 * Add this reader's CURRENT phrase batch to their queue: the first batch, pass 1
 * first, holding a line they have not read (phraseQueue.servePhraseBatch). Its
 * lines are appended after everything else (seeds included), and `phrases`
 * carries the words the booth shows: pass, batch, how far through.
 */
async function withPhraseBatch(db, recordist, queue, { includeRecorded = false, recordedKeys } = {}) {
  try {
    const langs = await phraseQueueLanguages(db)
    if (!langs.has(recordist.language)) return queue
    const plan = await getPhrasePlan(db)
    const planned = recordist.spellings.flatMap((sp) => plan.byVoice.get(sp) || [])
    if (!planned.length) return queue
    const keys = recordedKeys || await recordedTextKeys(db, recordist)
    // A NAMED RE-QUEUE GRANT on the clip a copy's slot holds, for THIS reader, re-opens the phrase
    // line exactly as it re-opens a seed or LEGO line (cs #896·AK). Written by the reader's own take
    // review (take-review.cjs, cs #445): the old take keeps serving until the new one swaps into the
    // same row (script-take-filing.cjs), and retireRequeueGrants then clears the grant.
    const granted = await phraseGrantedClips(db, recordist)
    const isRec = (l) => phraseLineRecorded(l, keys, recordist.spellings) && !l.copies.some((c) => c.clipId && granted.has(c.clipId))
    // PINNED PHRASE LINES (cs #362, booth-wanted-phrases PINNED_PHRASE_LINES): while unrecorded, a pinned line leaves
    // its batch (and so the Re-record card's batch pool) and is served once, as a 'pinned' line on 'Record these first'.
    const isPinned = (l) => !isRec(l) && wantedPhrases.isPinnedPhraseLine(l, recordist.spellings)
    const pinned = planned.filter(isPinned)
    const mine = pinned.length ? planned.filter((l) => !pinned.includes(l)) : planned
    const primary = primaryPhraseCourse(mine)
    const { lines, summary } = phraseQueue.servePhraseBatch(mine, isRec, plan.batchCounts)
    // Every batch, counted, for the booth's home screen (job #347). Serves nothing.
    queue.phraseBatches = phraseQueue.phraseBatchList(mine, isRec)
    // ANY BATCH ON REQUEST (job #697). Not enumerable, so it never goes over the wire or into a
    // copy of the queue; reads the plan and changes nothing, so the served batch above stays the
    // served batch for everyone.
    Object.defineProperty(queue, 'openPhraseBatch', {
      enumerable: false,
      configurable: true,
      value: (want) => {
        const got = phraseQueue.servePhraseBatch(mine, isRec, plan.batchCounts, want)
        return { summary: got.summary, lines: got.lines.map((l) => phraseWireLine(l, recordist, primary)) }
      },
    })
    // EVERY PHRASE LINE OF THIS READER, recorded flag set, in served order (job #788): the
    // re-record card looks for skips in every phrase batch he has started, not only the served
    // one. Not enumerable, for the same reason as openPhraseBatch; held lines are left out, as
    // the batches leave them out.
    Object.defineProperty(queue, 'allPhraseLines', {
      enumerable: false,
      configurable: true,
      value: () => phraseQueue.servedOrder(mine)
        .filter((l) => !l.copies.every((c) => c.flagged))
        .map((l) => phraseWireLine({ ...l, recorded: isRec(l) }, recordist, primary)),
    })
    for (const line of pinned) queue.lines.push({ ...phraseWireLine(line, recordist, primary), kind: PINNED_KIND, phraseTrack: null })
    // One tally per course: a merged known-side line (cs #383) can be another course's than the first pin.
    if (pinned.length && Array.isArray(queue.tally)) {
      for (const courseCode of new Set(pinned.map((l) => l.courseCode))) {
        const n = pinned.filter((l) => l.courseCode === courseCode).length
        queue.tally.push({ courseCode, kind: PINNED_KIND, role: pinned[0].role, podSlug: null, podId: null, total: n, recorded: 0 })
      }
    }
    queue.total += pinned.length
    let recorded = 0
    for (const line of lines) {
      if (line.recorded) recorded += 1
      if (!line.recorded || includeRecorded) queue.lines.push(phraseWireLine(line, recordist, primary))
    }
    queue.total += lines.length
    queue.recorded += recorded
    queue.remaining = queue.total - queue.recorded
    queue.phrases = summary
    return queue
  } catch (err) {
    // The phrase batch is an addition to this screen. A failed read must not
    // take the reader's pods and seeds down with it — it fails as an absence,
    // and says so on the wire.
    console.warn(`[Recordist] phrase batch unavailable for ${recordist.voiceId}: ${err.message}`)
    queue.phrases = { unavailable: true }
    return queue
  }
}

/**
 * THE CONDITION ON A PHRASE-SLOT WRITE: the slot is still empty — or, for a copy the plan read as holding a
 * STAND-IN (Aran's clone on the nv2/sv2 English known side, job #557), it still holds exactly that clip. So a
 * take replaces the clone make-before-break (the take is filed before any linker runs; the clone clip is only
 * unlinked, never deleted), and a slot that gained ANY other clip since the plan was read is never overwritten.
 */
function fillOrReplaceStandIn(update, col, copy) {
  return copy && copy.standIn ? update.eq(col, copy.standIn) : update.is(col, null)
}

/**
 * Which of these copies' stand-ins are STILL the clone, asked of the live rows just before the write: the plan's
 * voices may be remembered (clip-facts.cjs), and a take must never replace a clip that has since become a real voice
 * under the same id (cs #450). Unread means not replaced: the slot keeps its clip and the back-fill covers it.
 */
async function standInsStillLive(db, copies, role, logger) {
  const held = copies.filter((c) => c.standIn)
  if (!held.length) return new Set()
  try {
    const voiceOf = await clipFactsThroughTake(db, [...new Set(held.map((c) => c.standIn))], clipVoicesById)
    return new Set(held.filter((c) => isReplaceableStandIn({ courseCode: c.courseCode, role, voiceId: voiceOf.get(c.standIn) })).map((c) => c.standIn))
  } catch (e) {
    logger.error(`[Recordist] stand-in voices unread, so none is replaced: ${e.message}`)
    return new Set()
  }
}

/**
 * Point every EMPTY slot of this phrase line's copies at a new take. FILL-EMPTY
 * ONLY, by a conditional update (`slot IS NULL`), so a slot that gained a clip
 * since the plan was read — anybody's — is never overwritten. Nothing is deleted.
 * The exceptions are a stand-in clone clip (fillOrReplaceStandIn) and a clip carrying this reader's
 * own re-queue grant (cs #703·AQ), each replaced on that exact clip only.
 * The copies come from the server's own plan, never from the client.
 */
async function linkPhraseTake({ db, recordist, phraseId, role, audioId, logger = console }) {
  const out = { linked: [] }
  if (!audioId || !phraseQueue.PHRASE_ROLES.includes(role)) return out
  const plan = await getPhrasePlan(db)
  const mine = recordist.spellings.flatMap((sp) => plan.byVoice.get(sp) || [])
  const line = mine.find((l) => l.role === role && l.copies.some((c) => c.phraseId === phraseId))
  // A copy waiting on a two-voice word swap (cs #42) still says its OLD words to learners: this take never goes in its
  // slot alone. applyPhraseTextSwaps switches words and both clips together once the other voice has read it too.
  const copies = (line ? line.copies : [{ phraseId, pendingSwap: role !== 'known' && phraseTextSwaps.isSwapPhrase(phraseId) }]).filter((c) => !c.pendingSwap)
  const col = `${role}_audio_id`
  // A SLOT WHOSE CLIP CARRIES A RE-QUEUE GRANT FOR THIS READER asked for this take (cs #703·AQ, Auke 7 Dec):
  // replace exactly that clip, as linkSeedTake / the LEGO linker already do (cs #896·AK). Fill-empty only left
  // the granted clip in the slot whenever the new take filed as its own row (the words had changed since,
  // e.g. the 1 Dec fry commas), so retireRequeueGrants kept the grant and the line was served again for ever:
  // 16 of Auke's lines, re-read up to 7 times. Make-before-break holds: the take is filed before this runs.
  let granted = new Set()
  try { granted = await clipsGrantedTo(db, copies.map((c) => c.clipId).filter((id) => id && id !== audioId), recordist) } catch (e) { logger.error(`[Recordist] phrase grant read failed (fill-empty only): ${e.message}`) }
  const standIns = await standInsStillLive(db, copies, role, logger)
  for (const c of copies) {
    if (c.clipId && c.clipId === audioId) continue
    const asked = !!c.clipId && granted.has(c.clipId)
    if (c.standIn && !asked && !standIns.has(c.standIn)) continue
    const update = db.from('course_practice_phrases').update({ [col]: audioId }).eq('id', c.phraseId)
    const { data, error } = await (asked ? update.eq(col, c.clipId) : fillOrReplaceStandIn(update, col, c))
      .select('id, course_code')
    if (error) { logger.error(`[Recordist] phrase link failed for ${c.phraseId}: ${error.message}`); continue }
    for (const row of data || []) out.linked.push({ phraseId: row.id, courseCode: row.course_code, ...(c.standIn ? { replaced: c.standIn } : {}), ...(asked ? { replaced: c.clipId } : {}) })
  }
  phraseTakeLanded(db)
  return out
}

/**
 * Every EMPTY phrase slot of this voice's phrase plan whose words are the take's spoken words
 * (job #198), on the same side (target or known), pointed at the take: a seed or LEGO take reaching
 * the practice phrases that say exactly those words. Fill-empty only, conditional on `slot IS NULL`.
 */
async function linkPhraseSlotsByWords({ db, recordist, role, text, audioId, logger = console }) {
  const out = { linked: [] }
  const key = spokenWordsKey(text)
  if (!audioId || !key) return out
  const langs = await phraseQueueLanguages(db)
  if (!langs.has(recordist.language)) return out
  // No plan in hand: skip. This is a fill-empty-only extra on a take that is already stored; the same-words back-fill
  // (sameWordsGaps / tools/recording/fill-same-words-gaps.cjs) picks up any slot missed here.
  const plan = peekPhrasePlan(db)
  if (!plan) { logger.warn('[Recordist] phrase plan not ready — same-words phrase fill skipped for this take (back-fill covers it)'); return out }
  const side = (r) => (r === 'known' ? 'known' : 'target')
  const lines = recordist.spellings.flatMap((sp) => plan.byVoice.get(sp) || [])
    .filter((l) => side(l.role) === side(role) && spokenWordsKey(l.text) === key)
  for (const line of lines) {
    const col = `${line.role}_audio_id`
    const standIns = await standInsStillLive(db, line.copies, line.role, logger)
    for (const c of line.copies) {
      if (c.holder || c.pendingSwap) continue
      if (c.standIn && !standIns.has(c.standIn)) continue
      const { data, error } = await fillOrReplaceStandIn(db.from('course_practice_phrases').update({ [col]: audioId }).eq('id', c.phraseId), col, c)
        .select('id, course_code')
      if (error) { logger.error(`[Recordist] phrase link failed for ${c.phraseId}: ${error.message}`); continue }
      for (const row of data || []) out.linked.push({ phraseId: row.id, courseCode: row.course_code, ...(c.standIn ? { replaced: c.standIn } : {}) })
    }
  }
  if (out.linked.length) phraseTakeLanded(db)
  return out
}

/**
 * THE BACK-FILL PLAN (job #198): every EMPTY seed, LEGO and practice-phrase slot this voice is cast
 * on whose words it has ALREADY recorded — takes made before fillSameWordsSlots existed — as
 * edit-door ops (POST /api/production/:course/edit-batch, `audio.link`). Reads only; writes nothing.
 * The take chosen for a slot is this voice's newest take of the same spoken words on the same side.
 * Each op carries `expect: {<slot>: null}` so the door refuses it if the slot filled meanwhile, and
 * `allow_text_mismatch` only where the clip's words differ from the slot's by case/punctuation alone
 * (the door's own check is the audio key, which keeps a '?' — Aran's rule keeps the take).
 * tools/recording/fill-same-words-gaps.cjs reads this through
 * GET /api/recording/voice/:voiceId/same-words-gaps and posts the ops, dry run first.
 */
async function sameWordsGaps({ db, recordist }) {
  const side = (r) => (r === 'known' ? 'known' : 'target')
  const takes = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('course_audio')
      .select('id, text, role, created_at')
      .eq('language', recordist.language)
      .in('voice_id', recordist.spellings)
      .order('id')
      .range(from, from + 999)
    if (error) throw new Error(`voice takes read failed: ${error.message}`)
    takes.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  const takeFor = new Map() // side|words -> newest take
  for (const t of takes) {
    const k = spokenWordsKey(t.text)
    if (!k) continue
    const key = `${side(t.role)}|${k}`
    const have = takeFor.get(key)
    if (!have || String(t.created_at || '') > String(have.created_at || '')) takeFor.set(key, t)
  }
  const ops = []
  // `standIn`: the slot holds Aran's clone (job #557) — the op replaces exactly that clip, so it expects it.
  const op = (courseCode, slot, role, slotText, target, standIn = null) => {
    const take = takeFor.get(`${side(role)}|${spokenWordsKey(slotText)}`)
    if (!take) return
    ops.push({
      courseCode,
      words: slotText,
      takeText: take.text,
      ...(standIn ? { replacesStandIn: standIn } : {}),
      op: {
        op: 'audio.link', ...target, slot: role, audio_id: take.id,
        expect: { [`${role}_audio_id`]: standIn || null },
        ...(normalizeForDb(String(take.text || '').trim()) !== normalizeForDb(String(slotText || '').trim()) ? { allow_text_mismatch: true } : {}),
      },
    })
  }

  const courses = await coursesForLanguage(db, recordist.language)
  const { known } = await castOnKnownSideCourses(db, recordist.language)
  const all = [...courses]
  for (const [code, c] of known) if (!all.some((x) => x.course_code === code)) all.push(c)
  const { voices: policyVoices } = await policyVoicesForLanguage(db, recordist.language)
  const castTo = (role, legoOnly = false) => all.filter((c) => {
    if (legoOnly && !isLegoQueueCourse(c.course_code)) return false
    const cast = seedCastEntry(c, policyVoices)[role]
    return !!cast && recordist.spellings.includes(cast.voiceId)
  }).map((c) => c.course_code)

  for (const role of ['known', ...SEED_TARGET_ROLES]) {
    const codes = castTo(role)
    const seeds = await fetchSeeds(db, codes)
    // Filled seed slots that hold a STAND-IN (job #557) are still back-fill work: read their clips' voices.
    const heldVoice = role === 'known' ? await clipFactsThroughTake(db, seeds.map((s) => s.known_audio_id), audioVoicesById) : new Map()
    for (const s of seeds) {
      const held = s[`${role}_audio_id`]
      const standIn = held && isReplaceableStandIn({ courseCode: s.course_code, role, voiceId: heldVoice.get(held) }) ? held : null
      if (held && !standIn) continue
      const text = String((role === 'known' ? s.known_text : s.target_text) || '').trim()
      if (text) op(s.course_code, 'seed', role, text, { target: 'seed', seed_number: s.seed_number }, standIn)
    }
    if (role === 'known') {
      // LEGO English prompts held by the clone, or empty, on the stand-in courses (cs #622): a take he already has fills them.
      const codes = englishLegos.standInLegoCoursesFor(recordist)
      if (codes.length) {
        const legos = await fetchLegoKnownRows(db, codes)
        const lv = await clipFactsThroughTake(db, legos.map((l) => l.known_audio_id), audioVoicesById)
        for (const l of legos) {
          if (!l.lego_id) continue
          const held = l.known_audio_id
          const standIn = held && isReplaceableStandIn({ courseCode: l.course_code, role, voiceId: lv.get(held) }) ? held : null
          if (held && !standIn) continue
          const text = String(l.known_text || '').trim()
          if (text) op(l.course_code, 'lego', role, text, { target: 'lego', lego_id: l.lego_id }, standIn)
        }
      }
      continue
    }
    for (const l of await fetchLegos(db, castTo(role, true))) {
      if (l[`${role}_audio_id`] || !l.lego_id) continue
      const text = String(l.target_text || '').trim()
      if (text) op(l.course_code, 'lego', role, text, { target: 'lego', lego_id: l.lego_id })
    }
  }
  const langs = await phraseQueueLanguages(db)
  if (langs.has(recordist.language)) {
    const plan = await getPhrasePlan(db)
    const phraseLines = recordist.spellings.flatMap((sp) => plan.byVoice.get(sp) || [])
    // Only the known side has stand-ins; one read per 100 clips, not one per line.
    const standIns = await standInsStillLive(db, phraseLines.filter((l) => l.role === 'known').flatMap((l) => l.copies), 'known', console)
    for (const line of phraseLines) {
      for (const c of line.copies) {
        if (c.holder || c.pendingSwap) continue
        if (c.standIn && !standIns.has(c.standIn)) continue
        // The copy's OWN words: copies merged across courses may differ in punctuation (job #198).
        op(c.courseCode, 'phrase', line.role, c.text || line.text, { target: 'phrase', phrase_id: c.phraseId }, c.standIn || null)
      }
    }
  }
  const byCourse = {}
  for (const o of ops) (byCourse[o.courseCode] = byCourse[o.courseCode] || []).push(o)
  return { voiceId: recordist.voiceId, takes: takes.length, slots: ops.length, byCourse }
}

/**
 * ONE TAKE, EVERY SLOT OF THE SAME WORDS (Aran's standing rule; job #198). After a take has been
 * filed and linked to its own line's copies, the same take fills every OTHER kind of slot this
 * voice is cast on whose words are the same spoken words: a seed take reaches the LEGO of exactly
 * its words and the practice phrases that say them, a LEGO or phrase take reaches the seed, and so
 * on, in every course of the language (the known side: across the castOn courses). On 27 Oct he
 * read 14 lines a second time because each kind only ever filled its own kind.
 *
 * FILL-EMPTY ONLY: a slot that holds any clip — his own earlier take included — is left exactly as
 * it is, by a conditional write. Both target roles are tried (a voice cast on target1 in one course
 * and target2 in another reads the same words once); each linker keeps to the courses whose slot
 * names this voice. Pod lines are not touched here: they have their own propagation, and a pod line
 * already counts as recorded by its words. Never throws — the take is already safe.
 */
async function fillSameWordsSlots({ db, recordist, role, text, audioId, logger = console }) {
  const out = { seeds: 0, legos: 0, phrases: 0, pods: 0, swaps: 0, podsReplaced: 0 }
  if (!audioId || !spokenWordsKey(text)) return out
  const roles = role === 'known' ? ['known'] : SEED_TARGET_ROLES
  const step = async (name, fn) => {
    try { out[name] += (await fn()).linked.length } catch (err) { logger.error(`[Recordist] same-words ${name} fill failed (take is stored): ${err.message}`) }
  }
  for (const r of roles) {
    await step('seeds', () => linkSeedSlotsByWords({ db, recordist, role: r, text, audioId, fillOnly: true, logger }))
    if (r !== 'known') await step('legos', () => linkLegoSlotsByWords({ db, recordist, role: r, text, audioId, fillOnly: true, logger }))
  }
  // A LEGO's English prompt held by the clone (or empty) on nv2/sv2 takes his take of the same words (cs #622).
  if (role === 'known') await step('legos', () => linkLegoKnownStandIns({ db, recordist, text, audioId, logger }))
  await step('phrases', () => linkPhraseSlotsByWords({ db, recordist, role, text, audioId, logger }))
  // MAKE-BEFORE-BREAK POD SWAPS (job #551, pod-text-swaps.cjs): a pod row waiting for new words takes them and this
  // take in one statement. Before the English fill below, so a swapped row is never also "filled".
  await step('swaps', () => applyPodTextSwaps({ db, recordist, role, text, audioId, logger }))
  // PRACTICE PHRASES WAITING ON NEW WORDS (cs #42, phrase-text-swaps.cjs): once both voices have a take, the words and
  // both clips change in one transaction. Not awaited: the take's reply never waits on it, and it never rejects.
  if (role !== 'known') {
    phraseTextSwaps.applyPhraseTextSwaps({ db, text, by: recordist.voiceId, logger })
      .then((done) => { if (done.some((d) => d.applied)) phraseTakeLanded(db) })
  }
  // The Pod 1 English card's known slots (job #537): the pod's own English, filled by any card's take of its words.
  if (role === 'known') await step('pods', () => linkPodEnglishSlotsByWords({ db, recordist, text, audioId, logger }))
  // ...and North's SYNTHETIC Pod 1 English moves to his takes (Aran 2026-10-29, job #555): every line he has a take for.
  if (role === 'known') await step('podsReplaced', () => replaceSyntheticPodEnglish({ db, recordist, logger }))
  // ...and the lines heard sentence by sentence get his take cut into their sentences (Aran 2026-10-29, job #570). Not
  // awaited: the take's reply never waits on ffmpeg; the chain keeps it after the replace sweep it depends on.
  if (role === 'known') cutPodEnglishSplits({ db, recordist, logger }).catch((err) => logger.error(`[Recordist] pod English split cut failed (take is stored): ${err.message}`))
  if (out.seeds + out.legos + out.phrases + out.pods + out.swaps + out.podsReplaced) {
    logger.log(`[Recordist] same-words fill ${recordist.voiceId} "${String(text).slice(0, 40)}": ${out.seeds} seed, ${out.legos} LEGO, ${out.phrases} phrase, ${out.pods} pod English slot(s), ${out.swaps} pod swap(s) now play this take; ${out.podsReplaced} synthetic pod English slot(s) replaced by his takes`)
  }
  return out
}

/**
 * Clips flagged as needing a new take, for the given courses. Paged, because the
 * flag is deliberately not limited to any one content type and a bad day could
 * flag thousands.
 */
async function fetchRerecordWanted(db, courseCodes) {
  if (!courseCodes.length) return []
  const out = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('course_audio')
      .select('id, course_code, role, text, language, rerecord_wanted')
      .in('course_code', courseCodes)
      .not('rerecord_wanted', 'is', null)
      .order('course_code', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(`rerecord_wanted read failed: ${error.message}`)
    const rows = (data || []).filter((r) => r && r.rerecord_wanted)
    out.push(...rows)
    if ((data || []).length < PAGE) break
  }
  return out
}

/**
 * THE READS BEHIND THE ENGLISH LEGO CARDS (job #255; the rule is english-lego-lines.cjs): the new LEGOs of this
 * reader's intro courses, the English of those courses' seeds and practice phrases (their own cards), and the intros
 * already built in this reader's voice. Held five minutes per course set — the lag the booth's phrase cache already
 * has; whether a line is RECORDED is not cached here, finishQueue scores it from the takes on every build.
 * Empty, without a read, for every reader who is no course's intro voice.
 */
const ENGLISH_LEGO_TTL_MS = 5 * 60 * 1000
const englishLegoInputCache = new Map()
async function fetchEnglishLegoInputs(db, recordist) {
  // ...and the stand-in courses, whose clone-held LEGO prompts are listed with or without the splice (cs #622).
  const courses = [...new Set([...englishLegos.englishLegoCoursesFor(recordist), ...englishLegos.standInLegoCoursesFor(recordist)])]
  if (!courses.length) return {}
  const spellings = recordist.spellings || [recordist.voiceId]
  const key = `${courses.join(',')}|${spellings.join(',')}`
  const hit = englishLegoInputCache.get(key)
  if (hit && Date.now() - hit.at < ENGLISH_LEGO_TTL_MS) return hit.value
  // INDEX-SHAPED READS ONLY: the first version paged both courses' phrases by id and hit the statement timeout on
  // staging, taking the whole booth summary down with it. Seeds and LEGOs read in course/seed order (fetchSeeds's
  // shape), phrases in readCoursePhrases's 50-seed chunks, intro voices by id.
  try {
    const [legos, seeds] = await Promise.all([
      pagedRead((from, to) => db.from('course_legos')
        .select('id, course_code, seed_number, lego_index, lego_id, known_text, is_new, presentation_audio_id, known_audio_id')
        .in('course_code', courses).order('course_code').order('seed_number').order('lego_index').range(from, to)),
      fetchSeeds(db, courses),
    ])
    const phrases = []
    for (const c of courses) {
      const maxSeed = Math.max(0, ...seeds.filter((s) => s.course_code === c).map((s) => s.seed_number))
      if (maxSeed) phrases.push(...await readCoursePhrases(db, c, maxSeed))
    }
    const introVoices = await clipFactsById('voiceText', db, legos.map((l) => l.presentation_audio_id), audioVoiceTextById)
    // Which LEGO known slots hold the clone stand-in (cs #622): those are owed a real take.
    const standInCourses = new Set(englishLegos.standInLegoCoursesFor(recordist))
    const knownVoices = await clipFactsById('voice', db, legos.filter((l) => standInCourses.has(l.course_code)).map((l) => l.known_audio_id), audioVoicesById)
    const value = {
      cloneHeldIds: new Set(legos.filter((l) => standInCourses.has(l.course_code) && l.known_audio_id &&
        isReplaceableStandIn({ courseCode: l.course_code, role: 'known', voiceId: knownVoices.get(l.known_audio_id) })).map((l) => String(l.known_audio_id))),
      legos,
      otherKnownTexts: [...seeds, ...phrases].map((r) => r.known_text).filter(Boolean),
      ownIntroIds: new Set([...introVoices].filter(([, v]) => spellings.includes(v.voice)).map(([id]) => String(id))),
    }
    englishLegoInputCache.set(key, { at: Date.now(), value })
    return value
  } catch (err) {
    // An extra card that cannot be read is an absence, never a booth that will not open.
    console.warn(`[Recordist] English LEGO cards unavailable for ${recordist.voiceId}: ${err.message}`)
    return hit ? hit.value : {}
  }
}

/**
 * The reads behind the Pod 1 English card (job #537, pod-english-lines.cjs): the card's pods this reader is cast on,
 * their sentences, and who voices each known slot. Cached like the English LEGO inputs; a card that cannot be read is
 * an absence, never a booth that will not open.
 */
const podEnglishInputCache = new Map()

/**
 * courseCode → voice_config.podCast for the Pod 1 English courses: who each pod character is, and their gender (job #562).
 * Throws on a failed read — a card or a link built without the cast would be built on guessed speakers.
 */
async function fetchPodCastByCourse(db, courseCodes) {
  const codes = [...new Set((courseCodes || []).filter(Boolean))]
  if (!codes.length) return {}
  const { data, error } = await db.from('courses').select('course_code, voice_config').in('course_code', codes)
  if (error) throw new Error(`pod cast read failed: ${error.message}`)
  const out = {}
  for (const row of data || []) out[row.course_code] = (row.voice_config && row.voice_config.podCast) || {}
  return out
}

async function fetchPodEnglishInputs(db, recordist) {
  const { voices } = await policyVoicesForLanguage(db, recordist.language)
  const podIds = podEnglish.podEnglishPodsFor(recordist, voices)
  if (!podIds.length) return {}
  const key = `${podIds.join(',')}|${(recordist.spellings || [recordist.voiceId]).join(',')}`
  const hit = podEnglishInputCache.get(key)
  if (hit && Date.now() - hit.at < ENGLISH_LEGO_TTL_MS) return hit.value
  try {
    const { data: pods, error } = await db.from('listening_pods').select('id, course_code, slug, title').in('id', podIds)
    if (error) throw new Error(`pod list failed: ${error.message}`)
    const sentences = await pagedRead((from, to) => db.from('listening_pod_sentences')
      .select('id, pod_id, scene_number, global_order, speaker, target_text, known_text, known_audio_id')
      .in('pod_id', podIds).order('id').range(from, to))
    const slotVoiceById = await clipFactsById('voice', db, sentences.map((s) => s.known_audio_id), fetchClipVoices)
    const podCastByCourse = await fetchPodCastByCourse(db, (pods || []).map((p) => p.course_code))
    const value = { podIds, pods: pods || [], sentences, slotVoiceById, podCastByCourse }
    podEnglishInputCache.set(key, { at: Date.now(), value })
    return value
  } catch (err) {
    console.warn(`[Recordist] Pod English card unavailable for ${recordist.voiceId}: ${err.message}`)
    return hit ? hit.value : {}
  }
}

/**
 * THE READS BEHIND THE INTRODUCTIONS CARD (job #587; the rule is intro-sentence-lines.cjs): the LEGOs of this reader's
 * intro courses (with their Welsh, which the intro says) and, for every filled presentation slot, whose clip it is and
 * whether it is a splice. Index-shaped like fetchEnglishLegoInputs, held five minutes per course set — and dropped the
 * moment one of his intro takes links (invalidateIntroSentenceInputs), because RECORDED here is scored from the slot,
 * which this read carries. Empty, without a read, for every reader who is no course's intro voice.
 */
const INTRO_SENTENCE_TTL_MS = 5 * 60 * 1000
const introSentenceInputCache = new Map()
function invalidateIntroSentenceInputs() { introSentenceInputCache.clear() }
async function fetchIntroSentenceInputs(db, recordist, { fresh = false } = {}) {
  const courses = introSentences.introSentenceCoursesFor(recordist).map((c) => c.courseCode)
  if (!courses.length) return {}
  const spellings = recordist.spellings || [recordist.voiceId]
  const key = `${courses.join(',')}|${spellings.join(',')}`
  const hit = introSentenceInputCache.get(key)
  if (!fresh && hit && Date.now() - hit.at < INTRO_SENTENCE_TTL_MS) return hit.value
  try {
    const legos = await pagedRead((from, to) => db.from('course_legos')
      .select('id, course_code, seed_number, lego_index, lego_id, known_text, target_text, is_new, presentation_audio_id')
      .in('course_code', courses).order('course_code').order('seed_number').order('lego_index').range(from, to))
    const ids = [...new Set(legos.map((l) => l.presentation_audio_id).filter(Boolean))]
    const chunks = []
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
    const introClips = new Map()
    for (const { data, error } of await readBatches(chunks, (c) => db.from('course_audio').select('id, voice_id, spliced_from').in('id', c))) {
      if (error) throw new Error(`intro clip read failed: ${error.message}`)
      for (const r of data || []) introClips.set(String(r.id), { voice: r.voice_id, spliced: Array.isArray(r.spliced_from) ? r.spliced_from.length > 0 : !!r.spliced_from })
    }
    // RUNNING ORDER, not seed number (job #587 follow-up): the v2 courses serve woven-in new seeds early, so seed
    // numbers put S1036 after S0076 although a learner meets it far sooner. Same position the seed card uses.
    const runningOrder = await fetchRunningOrder(db, courses)
    const positionOf = (l) => seedPosition(l, runningOrder)
    // A seed its course's running order leaves out is not served: its LEGOs are off the card (job #584).
    const isServed = (l) => !runningOrder.courses.has(l.course_code) || runningOrder.positions.has(`${l.course_code}:${l.seed_number}`)
    const value = { legos, introClips, positionOf, isServed }
    introSentenceInputCache.set(key, { at: Date.now(), value })
    return value
  } catch (err) {
    // An extra card that cannot be read is an absence, never a booth that will not open.
    console.warn(`[Recordist] Introductions card unavailable for ${recordist.voiceId}: ${err.message}`)
    return hit ? hit.value : {}
  }
}

/**
 * THE READ BEHIND THE ENCOURAGEMENTS CARD (job #104·AL; the rule is encouragement-lines.cjs): the learner app's English
 * `shared_audio` lines, live and draft, straight from the table every player reads — the one source; Popty keeps no list.
 * Read fresh every time (a few dozen rows), because the admin page edits it and a take replaces rows.
 * `superseded_by` is filtered in JS, not in the query, so the read still answers before the migration adds the column.
 * Any failure is an empty card this time (null, so the queue can say it could not count it — booth-home partialKinds
 * keeps the section listed), logged once per reason, never a booth that will not open.
 */
const encouragementReadWarned = new Set()
async function fetchEncouragementRows(db, recordist) {
  if (!encouragementLines.hasCard(recordist)) return []
  try {
    const { data, error } = await db.from('shared_audio').select('*')
      .eq('language', encouragementLines.MASTER_LANGUAGE).in('audio_type', encouragementLines.READ_TYPES)
    if (error) throw new Error(error.message)
    return (data || []).filter((r) => !r.superseded_by)
  } catch (err) {
    if (!encouragementReadWarned.has(err.message)) {
      encouragementReadWarned.add(err.message)
      console.warn(`[Recordist] Encouragements card unavailable for ${recordist.voiceId}: ${err.message}`)
    }
    return null
  }
}

/**
 * ONE ENGLISH TAKE, EVERY POD 1 ENGLISH SLOT OF THE SAME WORDS (job #537). Every EMPTY known slot of the card's pods
 * this voice is cast on whose words are the take's spoken words is pointed at the take — North and South alike, whichever
 * card the take came from (a seed sentence of exactly those words fills the pod too). FILL-ONLY by a conditional write
 * (`known_audio_id IS NULL`, words unchanged): a slot holding any clip — North's synthetic English today — is left as it
 * is; replacing that is a separate, approved act (castOnEntries, #619). No course version bump, like every booth linker:
 * the course's own pod release carries the version. Never throws for one slot; the take is already safe.
 */
async function linkPodEnglishSlotsByWords({ db, recordist, text, audioId, logger = console }) {
  const out = { linked: [] }
  const key = spokenWordsKey(text)
  if (!audioId || !key) return out
  const { podIds, sentences, podCastByCourse } = await fetchPodEnglishInputs(db, recordist)
  if (!podIds || !podIds.length) return out
  for (const s of sentences || []) {
    if (s.known_audio_id || spokenWordsKey(s.known_text) !== key) continue
    // Only a copy whose speaker is of this reader's gender (job #562): Aran's take never fills a woman's line.
    if (!podEnglish.isReadersGender(s, recordist, podCastByCourse)) continue
    const { data, error } = await db.from('listening_pod_sentences')
      .update({ known_audio_id: audioId })
      .eq('id', s.id).is('known_audio_id', null).eq('known_text', s.known_text)
      .select('id')
    if (error) { logger.error(`[Recordist] pod English link failed for ${s.id}: ${error.message}`); continue }
    for (const row of data || []) out.linked.push({ sentenceId: row.id, courseCode: String(row.id).split(':')[0] })
  }
  if (out.linked.length) podEnglishInputCache.clear()
  return out
}

/**
 * NORTH POD 1 ENGLISH: SYNTHETIC OUT, HIS TAKE IN (Aran, 2026-10-29, job #555; the pure rule is
 * pod-english-lines planPodEnglishReplacements). Runs after every English known take of this reader, from any card, and
 * sweeps the WHOLE replace pod rather than the take's own words — so takes he had already given before this shipped (the
 * card counts a line recorded by its words, and never asks for it again) move too, on his next take of anything.
 *
 * MAKE-BEFORE-BREAK by construction: the take is already a stored clip; link-clip repoints the slot only while it still
 * holds the synthetic clip read here (replace + expectCurrent, words guarded), so a learner meets the old clip or the new
 * one, never a gap. The synthetic clip is not deleted — it stays in course_audio, unattached. One content_version bump per
 * sweep that moved something (link-clip), so phones holding the bundle refetch. Writes are recorded as content edits under
 * a named service identity. One sweep at a time per process.
 */
let podEnglishReplaceChain = Promise.resolve()
function replaceSyntheticPodEnglish(args) {
  const run = podEnglishReplaceChain.then(() => replaceSyntheticPodEnglishNow(args))
  podEnglishReplaceChain = run.catch(() => {})
  return run
}

async function replaceSyntheticPodEnglishNow({ db, recordist, logger = console, link = linkClips }) {
  const out = { linked: [], refused: [] }
  const { voices } = await policyVoicesForLanguage(db, recordist.language)
  // Every card pod (job #562): the replace pods' synthetic clips (POD_ENGLISH_REPLACE_PODS: North #555; South on hold, #878) and, on any card pod, a slot still holding
  // a take of a reader of the other gender. Only copies of this reader's gender move (planPodEnglishReplacements).
  const podIds = podEnglish.podEnglishPodsFor(recordist, voices)
  if (!podIds.length) return out
  const sentences = await pagedRead((from, to) => db.from('listening_pod_sentences')
    .select('id, pod_id, speaker, known_text, known_audio_id')
    .in('pod_id', podIds).order('id').range(from, to))
  const podCastByCourse = await fetchPodCastByCourse(db, podIds.map((p) => p.split(':')[0]))
  const genderOf = (s) => podEnglish.podSpeakerGender(s, podCastByCourse)
  const readerGender = String(recordist.gender || '').toLowerCase()
  const wrongVoices = podEnglish.podEnglishReaderGenders(voices)
  const currentIds = [...new Set(sentences.map((s) => s.known_audio_id).filter(Boolean))]
  const currentById = new Map()
  for (let i = 0; i < currentIds.length; i += 100) {
    const { data, error } = await db.from('course_audio').select('id, voice_id, origin').in('id', currentIds.slice(i, i + 100))
    if (error) throw new Error(`pod English current clips read failed: ${error.message}`)
    for (const c of data || []) currentById.set(c.id, c)
  }
  // Only lines still holding a readable synthetic clip need a take looked up.
  const open = sentences.filter((s) => {
    const c = currentById.get(s.known_audio_id)
    if (!c || genderOf(s) !== readerGender) return false
    // A synthetic clip on a replace pod, or a clone STAND-IN on the health pod (job #334·AN; its sex is checked against the take's in the plan).
    if (!isHumanClip(c)) return podEnglish.POD_ENGLISH_REPLACE_PODS.includes(s.pod_id) || isReplaceablePodStandIn({ podId: s.pod_id, voiceId: c.voice_id })
    const heldBy = wrongVoices.get(c.voice_id)
    return !!heldBy && heldBy !== readerGender
  })
  const keys = [...new Set(open.flatMap((s) => audioKeyCandidates(String(s.known_text || '').trim())).filter(Boolean))]
  const takes = []
  for (let i = 0; i < keys.length; i += 50) {
    const { data, error } = await db.from('course_audio').select('id, text, voice_id, origin, created_at')
      .eq('language', recordist.language).in('voice_id', recordist.spellings || [recordist.voiceId]).in('text_normalized', keys.slice(i, i + 50))
    if (error) throw new Error(`pod English take lookup failed: ${error.message}`)
    takes.push(...(data || []))
  }
  const { links } = podEnglish.planPodEnglishReplacements({ podIds, sentences: open, currentById, takes, genderOf, readerGender, wrongVoices })
  if (!links.length) return out
  const byCourse = new Map()
  for (const l of links) byCourse.set(l.courseCode, [...(byCourse.get(l.courseCode) || []), l])
  const identity = serviceIdentity(`booth:${recordist.voiceId}:pod-english-replace`)
  for (const [courseCode, courseLinks] of byCourse) {
    const recordEdit = ({ scope, detail }) => recordContentEdit(db, {
      identity, courseCode, operation: 'update', scope, detail,
      surface: 'recordist booth take -> link-clip (Pod 1 English synthetic replaced, Aran 2026-10-29, job #555)',
    })
    const r = await link({ db, courseCode, links: courseLinks.map(({ courseCode: _c, was: _w, ...l }) => l), recordEdit })
    for (const x of r.results || []) {
      if (x.ok && x.changed) out.linked.push({ sentenceId: x.slot, courseCode, before: x.before, after: x.audioId })
      else if (!x.ok) out.refused.push({ sentenceId: x.slot, code: x.code, error: x.error })
    }
    if (r.error) logger.error(`[Recordist] pod English replace ${courseCode}: ${r.code} ${r.error}`)
  }
  for (const x of out.refused) logger.warn(`[Recordist] pod English replace refused ${x.sentenceId}: ${x.code} ${x.error}`)
  if (out.linked.length) {
    podEnglishInputCache.clear()
    logger.log(`[Recordist] pod English replace ${recordist.voiceId}: ${out.linked.length} synthetic slot(s) now play his takes (${out.linked.map((x) => x.sentenceId).join(', ')})`)
  }
  return out
}

/**
 * NORTH POD 1'S SENTENCE CLIPS CUT FROM HIS TAKE (Aran, 2026-10-29 14:59Z, job #570; the rules are pod-english-split-cuts.cjs,
 * the audio pod-english-split-audio.cjs). Runs after every replace sweep above, so a line whose whole English has just
 * become his take is cut into its sentences, and each synthetic sentence clip moves to his piece through link-clip
 * (knownsegment, replace + expectCurrent: conditional on the array still holding the clip read). Also re-cuts a sentence
 * clip whose words are not its sentence of the line (SC01-S004's "Goodbye.") from that line's own whole clip.
 *
 * NOT AWAITED BY THE TAKE: cutting is seconds of ffmpeg and S3 per line, and the booth reply must not wait for it. One
 * sweep at a time per process. A cut the judge refuses is remembered for that take, so it is not re-cut on every take,
 * and is logged as "split cut left synthetic" — the list for Aran. No clip is deleted: the synthetic ones stay, unattached.
 */
let podSplitCutChain = Promise.resolve()
const podSplitCutRefused = new Map() // `${sentenceId}|${sourceClipId}|${s3Key}` -> why
function cutPodEnglishSplits(args) {
  const run = podSplitCutChain.then(() => cutPodEnglishSplitsNow(args))
  podSplitCutChain = run.catch(() => {})
  return run
}

async function cutPodEnglishSplitsNow({ db, recordist, logger = console, link = linkClips, audio = null }) {
  const out = { linked: [], refused: [], leftSynthetic: [] }
  const { voices } = await policyVoicesForLanguage(db, recordist.language)
  const podIds = podEnglish.podEnglishPodsFor(recordist, voices, podEnglish.POD_ENGLISH_REPLACE_PODS)
  if (!podIds.length) return out
  const sentences = await pagedRead((from, to) => db.from('listening_pod_sentences')
    .select('id, pod_id, speaker, known_text, known_audio_id, sentence_audio_ids, sentence_known_audio_ids')
    .in('pod_id', podIds).order('id').range(from, to))
  const { data: courses, error: courseErr } = await db.from('courses').select('course_code, voice_config')
    .in('course_code', [...new Set(podIds.map((p) => String(p).split(':')[0]))])
  if (courseErr) throw new Error(`pod split cut course read failed: ${courseErr.message}`)
  const podCastByCourse = Object.fromEntries((courses || []).map((c) => [c.course_code, (c.voice_config && c.voice_config.podCast) || null]))
  const ids = [...new Set(sentences.flatMap((s) => [s.known_audio_id, ...(Array.isArray(s.sentence_known_audio_ids) ? s.sentence_known_audio_ids : [])]).filter(Boolean))]
  const clipById = new Map()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from('course_audio').select('id, voice_id, origin, text, s3_key').in('id', ids.slice(i, i + 100))
    if (error) throw new Error(`pod split cut clip read failed: ${error.message}`)
    for (const c of data || []) clipById.set(c.id, c)
  }
  const gender = recordist.gender || ((voices.find((v) => v.voiceId === recordist.voiceId) || {}).gender) || null
  const genderOf = (s) => podEnglish.podSpeakerGender(s, podCastByCourse)
  const { cuts } = podSplitCuts.planSplitCuts({ podIds, sentences, clipById, genderOf, recordist: { ...recordist, gender } })
  const cutIds = new Set(cuts.map((c) => c.sentenceId))
  const { repairs } = podSplitCuts.planWrongWordRepairs({ podIds, sentences, clipById })
  const work = [...cuts, ...repairs.filter((r) => !cutIds.has(r.sentenceId))]
  if (!work.length) return out
  const io = audio || require('./pod-english-split-audio.cjs').createSplitCutAudio({ db })
  const byCourse = new Map()
  for (const w of work) {
    const memo = `${w.sentenceId}|${w.source.id}|${w.source.s3_key}`
    if (podSplitCutRefused.has(memo)) { out.leftSynthetic.push({ sentenceId: w.sentenceId, why: podSplitCutRefused.get(memo) }); continue }
    try {
      const { splice, buffers } = await io.cut(await io.fetch(w.source), w.sentences.length)
      const verdict = podSplitCuts.judgeCut(w.sentences, splice)
      if (!verdict.ok) {
        podSplitCutRefused.set(memo, verdict.why)
        out.leftSynthetic.push({ sentenceId: w.sentenceId, why: verdict.why })
        logger.warn(`[Recordist] pod English split cut left synthetic ${w.sentenceId}: ${verdict.why}`)
        continue
      }
      for (const { index, current } of w.replace) {
        const stored = await io.store({ courseCode: w.courseCode, text: w.sentences[index], voiceId: w.source.voice_id, origin: w.source.origin,
          buffer: buffers[index], durationMs: Math.round(splice.pieces[index].dur * 1000), cutFrom: w.source.id })
        byCourse.set(w.courseCode, [...(byCourse.get(w.courseCode) || []),
          { podSentenceId: w.sentenceId, role: 'knownsegment', audioId: stored.audioId, replace: true, expectCurrent: current }])
      }
    } catch (err) {
      logger.error(`[Recordist] pod English split cut failed for ${w.sentenceId} (nothing linked): ${err.message}`)
      out.refused.push({ sentenceId: w.sentenceId, code: 'CUT_FAILED', error: err.message })
    }
  }
  const identity = serviceIdentity(`booth:${recordist.voiceId}:pod-english-split-cut`)
  for (const [courseCode, links] of byCourse) {
    const recordEdit = ({ scope, detail }) => recordContentEdit(db, {
      identity, courseCode, operation: 'update', scope, detail,
      surface: 'recordist booth take -> link-clip (Pod 1 English sentence clips cut from his take, Aran 2026-10-29, job #570)',
    })
    const r = await link({ db, courseCode, links, recordEdit })
    for (const x of r.results || []) {
      if (x.ok && x.changed) out.linked.push({ sentenceId: x.slot, courseCode, before: x.before, after: x.audioId })
      else if (!x.ok) out.refused.push({ sentenceId: x.slot, code: x.code, error: x.error })
    }
    if (r.error) logger.error(`[Recordist] pod English split cut ${courseCode}: ${r.code} ${r.error}`)
  }
  for (const x of out.refused) logger.warn(`[Recordist] pod English split cut refused ${x.sentenceId}: ${x.code} ${x.error}`)
  if (out.linked.length) {
    podEnglishInputCache.clear()
    logger.log(`[Recordist] pod English split cut ${recordist.voiceId}: ${out.linked.length} sentence clip(s) now cut from the line's own take (${[...new Set(out.linked.map((x) => x.sentenceId))].join(', ')})`)
  }
  return out
}

/**
 * The same two sweeps once at boot (job #570), for every reader cast on a replace pod's English: takes he gave while the
 * service ran older code move without waiting for his next take. Never throws.
 */
async function sweepPodEnglishAtBoot({ db, logger = console }) {
  try {
    const { voices } = await policyVoicesForLanguage(db, 'eng')
    for (const v of voices) {
      if (!podEnglish.podEnglishPodsFor({ voiceId: v.voiceId, spellings: [v.voiceId] }, voices, podEnglish.POD_ENGLISH_REPLACE_PODS).length) continue
      const recordist = await resolveRecordist(db, v.voiceId)
      if (!recordist) continue
      await replaceSyntheticPodEnglish({ db, recordist, logger })
      await cutPodEnglishSplits({ db, recordist, logger })
    }
  } catch (err) {
    logger.error(`[Recordist] Pod English boot sweep failed: ${err.message}`)
  }
}

/**
 * The rows and pods behind the pending pod swaps (job #551, pod-text-swaps.cjs) — a handful of rows, read by id.
 * Cached briefly like the card inputs and dropped the moment a swap is applied; an unreadable swap is an absent line,
 * never a booth that will not open.
 */
let podSwapInputCache = null
async function fetchPodSwapInputs(db, { fresh = false } = {}) {
  if (!fresh && podSwapInputCache && Date.now() - podSwapInputCache.at < ENGLISH_LEGO_TTL_MS) return podSwapInputCache.value
  const ids = podTextSwaps.swapSentenceIds()
  const podIds = [...new Set(ids.map(podTextSwaps.podOfSentence))]
  const { data: rows, error } = await db.from('listening_pod_sentences')
    .select('id, pod_id, global_order, speaker, target_text, known_text, target_audio_id, known_audio_id').in('id', ids)
  if (error) throw new Error(`pod swap rows read failed: ${error.message}`)
  const { data: pods, error: podErr } = await db.from('listening_pods').select('id, slug, title').in('id', podIds)
  if (podErr) throw new Error(`pod swap pods read failed: ${podErr.message}`)
  const value = { rows: rows || [], pods: pods || [] }
  podSwapInputCache = { at: Date.now(), value }
  return value
}

async function podSwapLinesFor(db, recordist) {
  try {
    return podTextSwaps.podSwapLinesFor(recordist, await fetchPodSwapInputs(db))
  } catch (err) {
    console.warn(`[Recordist] pod swap lines unavailable for ${recordist.voiceId}: ${err.message}`)
    return []
  }
}

/**
 * THE NAMED LIVE PRACTICE-PHRASE SLOTS on this reader's booth (cs #907, booth-wanted-phrases.cjs): each row read
 * by primary key, fresh, with the voice of whatever clip its slot holds. Fails as an absence, never as the booth.
 */
async function wantedPhraseLinesFor(db, recordist) {
  const wants = wantedPhrases.wantsForVoice(recordist.spellings || [recordist.voiceId])
  if (!wants.length) return []
  try {
    const { data, error } = await db.from('course_practice_phrases')
      .select('id, seed_number, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id')
      .in('id', wants.map((w) => w.phraseId))
    if (error) throw new Error(error.message)
    const rowsById = new Map((data || []).map((r) => [r.id, r]))
    const held = wants.map((w) => rowsById.get(w.phraseId) && rowsById.get(w.phraseId)[`${w.role}_audio_id`]).filter(Boolean)
    const voiceOfClip = held.length ? await clipVoicesById(db, held) : new Map()
    return wantedPhrases.wantedPhraseLinesFor(recordist, { rowsById, voiceOfClip })
  } catch (err) {
    console.warn(`[Recordist] wanted phrase lines unavailable for ${recordist.voiceId}: ${err.message}`)
    return []
  }
}

/**
 * APPLY THE POD SWAPS THIS TAKE FULFILS (job #551). Rows are read FRESH; each pending swap of this voice, side and
 * spoken words is ONE conditional UPDATE — new words and this take together, only while the row still says the old
 * words (pod-text-swaps swapWrite) — so the pod never holds new words without audio. A row that has moved on is left
 * alone and reported. Nothing is deleted: the old clip keeps its row and file. Returns {linked, skipped}.
 */
async function applyPodTextSwaps({ db, recordist, role, text, audioId, switched = null, logger = console }) {
  const out = { linked: [], skipped: [] }
  if (!audioId || !spokenWordsKey(text)) return out
  const side = role === 'known' ? 'known' : 'target'
  const spellings = recordist.spellings || [recordist.voiceId]
  if (!podTextSwaps.POD_TEXT_SWAPS.some((s) => s.side === side && podTextSwaps.isSwapVoice(s, spellings))) return out
  const { rows } = await fetchPodSwapInputs(db, { fresh: true })
  const rowsById = new Map(rows.map((r) => [r.id, r]))
  // A booth take passes no `switched`, so a swap held for a switch (job #512) is not applied here; only the admin switch is.
  for (const swap of podTextSwaps.swapsForTake({ spellings, side, text, rowsById, switched })) {
    const w = podTextSwaps.swapWrite(swap, audioId)
    let q = db.from('listening_pod_sentences').update(w.set).eq('id', w.id)
    for (const [col, val] of Object.entries(w.where)) q = q.eq(col, val)
    const { data, error } = await q.select('id')
    if (error) {
      logger.error(`[PodSwap] ${w.id} ${side} failed: ${error.message} (pod unchanged)`)
      out.skipped.push({ sentenceId: w.id, side, reason: error.message })
      continue
    }
    if (!data || !data.length) {
      logger.warn(`[PodSwap] ${w.id} ${side} no longer says "${swap.from}" — left as it is`)
      out.skipped.push({ sentenceId: w.id, side, reason: 'drifted' })
      continue
    }
    const was = rowsById.get(swap.sentenceId)[podTextSwaps.AUDIO_COL[side]] || null
    logger.log(`[PodSwap] ${w.id} ${side}: "${swap.from}" -> "${swap.to}", audio ${was} -> ${audioId} (${recordist.voiceId}; old clip kept, unlinked)`)
    out.linked.push({ sentenceId: w.id, side, from: swap.from, to: swap.to, audioId, replacedAudioId: was })
  }
  if (out.linked.length) {
    podSwapInputCache = null
    podEnglishInputCache.clear()
    invalidateLanguageQueueCache()
  }
  return out
}

/**
 * WHERE EVERY POD SWAP STANDS, and — with apply — the fallback that applies any pending swap whose take already exists
 * (job #551; POST /api/admin/pod-text-swaps). The take is the swap voice's newest HUMAN clip of the new words; with
 * none, the swap stays pending and the pod is untouched. Applying goes through applyPodTextSwaps, the same one-statement
 * write a booth take triggers. Returns one entry per swap.
 */
async function podTextSwapReport(db, { apply = false, switched = null, logger = console } = {}) {
  const { rows } = await fetchPodSwapInputs(db, { fresh: true })
  const rowsById = new Map(rows.map((r) => [r.id, r]))
  const out = []
  for (const swap of podTextSwaps.POD_TEXT_SWAPS) {
    const row = rowsById.get(swap.sentenceId)
    const textCol = podTextSwaps.TEXT_COL[swap.side]
    const audioCol = podTextSwaps.AUDIO_COL[swap.side]
    const entry = { sentenceId: swap.sentenceId, side: swap.side, voiceId: swap.voiceId, from: swap.from, to: swap.to,
      state: row ? podTextSwaps.swapState(swap, row) : 'missing', podText: row ? row[textCol] : null, podAudioId: row ? row[audioCol] : null, take: null,
      heldForSwitch: podTextSwaps.isHeldForSwitch(swap) }
    const { data: takes, error } = await db.from('course_audio').select('id, voice_id, origin, text, created_at')
      .eq('voice_id', swap.voiceId).eq('origin', 'human').in('text_normalized', audioKeyCandidates(swap.to))
      .order('created_at', { ascending: false }).limit(1)
    if (error) throw new Error(`pod swap take lookup failed: ${error.message}`)
    entry.take = takes && takes[0] ? takes[0] : null
    if (apply && entry.state === 'pending' && entry.take) {
      const r = await applyPodTextSwaps({ db, recordist: { voiceId: swap.voiceId, spellings: [swap.voiceId] },
        role: swap.side === 'known' ? 'known' : 'target1', text: swap.to, audioId: entry.take.id, switched, logger })
      entry.applied = r.linked.filter((l) => l.sentenceId === swap.sentenceId)
      entry.skipped = r.skipped.filter((l) => l.sentenceId === swap.sentenceId)
      if (r.linked.length) {
        const fresh = await fetchPodSwapInputs(db, { fresh: true })
        for (const fr of fresh.rows) rowsById.set(fr.id, fr)
        const now = rowsById.get(swap.sentenceId)
        Object.assign(entry, { state: now ? podTextSwaps.swapState(swap, now) : 'missing', podText: now && now[textCol], podAudioId: now && now[audioCol] })
      }
    }
    out.push(entry)
  }
  return out
}

/**
 * Build the language-wide queue for one recordist.
 *
 * @param {object} db supabase client
 * @param {object} recordist from resolveRecordist()
 * @param {object} [opts]
 * @param {boolean} [opts.includeRecorded] keep already-recorded lines in `lines`
 *        (they are always counted; this only decides whether they are listed).
 * @returns {Promise<{lines: Array, total, recorded, remaining, uncast, duplicatesCollapsed}>}
 */
async function buildQueue(db, recordist, { includeRecorded = false, quarryMaxSeed, maskRejectedHistory = true } = {}) {
  clipFactsLookAgain() // this list uses no clip fact older than this moment (cs #450)
  const language = await cachedLanguageLines(db, recordist.language, { quarryMaxSeed, cache: new Map() })
  // By VOICE ID, for a policy voice and a cast-only voice alike (linesForVoice). A voice whose own takes make a
  // course's LEGO intros also reads that course's once-recorded intro pieces first (job #210, intro-piece-lines.cjs).
  // Their English LEGO cards follow (job #255, english-lego-lines.cjs): one English take per new LEGO still owed.
  const englishLegoLines = englishLegos.englishLegoLinesFor(recordist, await fetchEnglishLegoInputs(db, recordist))
  // A video's narration (job #572, video-voiceover-lines.cjs) is its own card, read by the voice the script names.
  // The Pod 1 English card (job #537, pod-english-lines.cjs): North and South Pod 1's English, one line per spoken words.
  const podEnglishLines = podEnglish.podEnglishLinesFor(recordist, await fetchPodEnglishInputs(db, recordist))
  // Pod lines waiting on new words (job #551, pod-text-swaps.cjs): the new Welsh, read before the pod is changed.
  const podSwapLines = await podSwapLinesFor(db, recordist)
  // The Introductions card (job #587, intro-sentence-lines.cjs): every LEGO intro read whole, in course running order.
  const introSentenceLines = introSentences.introSentenceLinesFor(recordist, await fetchIntroSentenceInputs(db, recordist))
  // One named live practice-phrase slot a reader is asked for by hand (cs #907, booth-wanted-phrases.cjs).
  const wantedLines = await wantedPhraseLinesFor(db, recordist)
  // The Encouragements card (job #104·AL, encouragement-lines.cjs): the learner app's spoken encouragements, owed takes.
  const encouragementRows = await fetchEncouragementRows(db, recordist)
  const encouragementCardLines = encouragementLines.encouragementLinesFor(recordist, encouragementRows || [])
  const podLinesOfVoice = linesForVoice(language, recordist)
  // HEALTH SCENES (cs #851): Aran's intros on his English booth; each Welsh piece on the booth of whoever reads its pod line.
  // Last in the queue, so the Health card keeps the place its pod lines gave it (booth-home: first appearance).
  const healthSceneLines = healthCard.healthSceneLinesFor(recordist, { podLines: podLinesOfVoice })
  // A PENDING POD SWAP REPLACES THE POD LINE IT WILL CHANGE, on every booth (cs #917; booth-actor-queue scopeQueue did
  // this for Dan's and Eleri's controlled queues only, job #849): without it Aran and Catrin were asked for the health
  // pod's OLD words (e.g. "Siân dw i" in Nyrs Rhys's mouth) beside the new ones. After healthSceneLinesFor, which still
  // needs the pod line to know who reads a scene's pieces.
  const swappedIds = new Set()
  for (const l of podSwapLines) {
    const sw = podTextSwaps.parsePodSwapLineId(l.id)
    if (sw) { swappedIds.add(sw.sentenceId); for (const d of l.duplicateOf || []) swappedIds.add(d.sentenceId) }
  }
  // A VOICEOVER LINE TAKES A RE-QUEUE GRANT on this voice's clip of its words (cs #14·AO; applyVoiceoverGrants), and
  // that clip's stand-alone 're-record' line is dropped so the line is asked for once, on its own card.
  const voiceoverLines = videoVoiceovers.voiceoverLinesFor(recordist)
  const voiceoverClaimed = applyVoiceoverGrants(voiceoverLines, await voiceoverGrantedClips(db, recordist, voiceoverLines), recordist)
  const podLinesShown = (swappedIds.size || voiceoverClaimed.size)
    ? podLinesOfVoice.filter((l) => !((l.kind || 'pod') === 'pod' && swappedIds.has(l.id)) && !(l.kind === 'rerecord' && voiceoverClaimed.has(l.id)))
    : podLinesOfVoice
  const mine = [...introPieces.introPieceLinesFor(recordist), ...voiceoverLines, ...encouragementCardLines, ...wantedLines, ...podSwapLines, ...podLinesShown, ...englishLegoLines, ...podEnglishLines, ...introSentenceLines, ...healthSceneLines]
  // MASKED BY DEFAULT, because the only caller in production is the artist's own
  // page and the failure that matters is showing them a verdict on their work.
  // A caller that wants the whole truth has to say so.
  const recordedKeys = await recordedTextKeys(db, recordist)
  const queue = await finishQueue(db, recordist, pinIntroLines(mine, recordist, recordedKeys), language, { includeRecorded, maskRejectedHistory, recordedKeys })
  // The Encouragements read failed: say so, so the home screen keeps the card listed (booth-home partialKinds).
  if (encouragementRows === null) queue.encouragementsUnavailable = true
  return withPhraseBatch(db, recordist, queue, { includeRecorded, recordedKeys })
}

/**
 * PINNED INTRODUCTIONS (Aran, 2026-12-03, cs #364/#383; booth-wanted-phrases PINNED_INTRO_LINES): an UNRECORDED
 * Introductions line on the pin list becomes a 'pinned' line (drawn once, on 'Record these first'); its id is unchanged,
 * so the take still files through recordIntroSentenceTake. Any other course's Introductions line with the same words
 * is dropped while the pin stands — the pinned line's duplicateOf already carries that copy, so one take fills both.
 * Recorded, it is left as it was and goes back to its card.
 */
function pinIntroLines(lines, recordist, recordedKeys) {
  const pinnedWords = new Set()
  const out = lines.map((l) => {
    // A pinned LEGO line (cs #759, booth-wanted-phrases PINNED_LEGO_LINES) moves to 'Record these first' the same way.
    const pin = wantedPhrases.pinnedIntroFor(l, recordist.spellings) || wantedPhrases.pinnedLegoFor(l, recordist.spellings)
    if (!pin) return l
    if (isLineRecorded(l, { recordedKeys, spellings: recordist.spellings })) return l
    if (l.kind !== 'lego') pinnedWords.add(spokenWordsKey(l.text))
    // A pin's own reason and date, drawn under the line (cs #633·AQ); none = the booth says nothing (cs #572·AT).
    return { ...l, kind: PINNED_KIND, ...(pin.pinReason ? { pinReason: pin.pinReason, pinnedAt: pin.pinnedAt || null } : {}) }
  })
  // Return `out`, never `lines`: LEGO pins add no words here, so returning the input dropped them (cs #147).
  if (!pinnedWords.size) return out
  return out.filter((l) => !(l.kind === introSentences.INTRO_SENTENCE_KIND && pinnedWords.has(spokenWordsKey(l.text))))
}

/**
 * VOICEOVER LINES HONOUR A NAMED RE-QUEUE GRANT (cs #14·AO, Aran 2 Dec 2026: twelve of his 1 Dec takes on the
 * 'Miliwn a Mwy Pod' cards went through the laptop's built-in mic; Tom ruled them unusable by ear, and they go back on
 * the cards they came from to be read again on the Snowball).
 *
 * A voiceover line (video-voiceover-lines.cjs) is recorded by its WORDS, not by a slot, so a grant on a clip could not
 * reach it: the clip only ever surfaced as a stand-alone 're-record' line, off its card. Here the grant on THIS voice's
 * clip of the line's words, filed under the line's own course and role, re-opens the line on its own card
 * (finishQueue's requeued test), and the clip ids it claims are returned so the stand-alone line is dropped.
 * Nothing is unlinked: the old take keeps serving (the learner app's private pod plays the voice's newest take of the
 * words) until the new take swaps into the same course_audio row (script-take-filing swapClipInPlace), and
 * recordVoiceoverTake then retires the grant (retireRequeueGrants). A grant carrying new words (seed-text-grant) is
 * not a plain grant and never applies here (requeueGrant).
 */
async function voiceoverGrantedClips(db, recordist, lines) {
  const keys = [...new Set((lines || []).flatMap((l) => audioKeyCandidates(String(l.text || '').trim())).filter(Boolean))]
  if (!keys.length) return []
  try {
    const { data, error } = await db.from('course_audio')
      .select('id, course_code, role, text, rerecord_wanted')
      .eq('language', recordist.language)
      .in('voice_id', recordist.spellings || [recordist.voiceId])
      .in('text_normalized', keys)
      .not('rerecord_wanted', 'is', null)
    if (error) throw new Error(error.message)
    return data || []
  } catch (err) {
    console.warn(`[Recordist] voiceover re-queue grants unavailable for ${recordist.voiceId}: ${err.message}`)
    return []
  }
}

/** Pure: mark each voiceover line whose clip carries a grant for this reader; returns the claimed clip ids. */
function applyVoiceoverGrants(lines, clips, recordist) {
  const claimed = new Set()
  const spellings = (recordist && (recordist.spellings || [recordist.voiceId])) || []
  const byKey = new Map()
  for (const c of clips || []) {
    // A PINNED GRANT IS ASKED FOR ONCE, ON 'Record these first' (cs #80·AO, Aran 2 Dec 2026: his 12 built-in-mic
    // Miliwn a Mwy Pod takes go to the top of his booth). A want with pin_top is already a pinned stand-alone line
    // (buildLanguageLines PINNED_KIND) whose take regenerates this same clip row in place (recordRerecordClip), so
    // the voiceover line leaves it alone: no re-open on its own card, no claim — otherwise it shows twice.
    if (c.rerecord_wanted && c.rerecord_wanted.pin_top === true) continue
    const g = requeueGrant(c.rerecord_wanted)
    if (!g || !spellings.includes(g.voiceId)) continue
    const k = `${c.course_code}|${c.role}|${spokenWordsKey(c.text)}`
    if (!byKey.has(k)) byKey.set(k, [])
    byKey.get(k).push({ id: c.id, g })
  }
  for (const l of lines || []) {
    if (l.kind !== 'voiceover') continue
    const hits = byKey.get(`${l.courseCode}|${l.role}|${spokenWordsKey(l.text)}`)
    if (!hits || !hits.length) continue
    l.requeueFor = hits[0].g.voiceId
    l.requeueBy = hits[0].g.by
    for (const h of hits) claimed.add(h.id)
  }
  return claimed
}

/**
 * Read the human-recorded languages' queues once, shortly after boot, so the
 * first reader after every deploy does not wait for the cold language read
 * (~2-6 s). Goes through the same cache a booth request uses, so a request
 * landing mid-warm joins this read. Cast-only languages (English reading the
 * Welsh known side) have no target-side work and are cheap.
 */
async function warmLanguageQueues(db) {
  const policies = await loadPolicies(db)
  const languages = policies
    .filter((p) => p.language && p.language !== 'zzz' && (p.human_only === true ||
      Object.values(p.voices || {}).some((v) => v && v.onlyCastOn === true)))
    .map((p) => p.language)
  for (const language of languages) {
    await cachedLanguageLines(db, language, { quarryMaxSeed: undefined, cache: new Map() })
  }
  return languages
}

/**
 * A TARGET LINE COUNTED RECORDED WHOSE OWN SLOT IS EMPTY (cs #661, Kai 2026-12-07). isLineRecorded
 * counts a line recorded when a take of its spoken words exists anywhere ("one recording for the
 * same words", job #198), but the learner hears only the slot. fry_for_eng S0056L02U04 lost its
 * link in cs #596·AQ (event f67b3bdb); Auke's take of the words is stored without the comma, so the
 * booth called the line done while the course would play nothing. The re-record card lists such a
 * line as 'no_recording' (booth-rerecord.cjs NO_RECORDING_COURSES). Empty means NO clip in the
 * slot: a slot holding another voice or other words is a different fact and is not this.
 */
function unlinkedSlot(line) {
  if (!line || !SEED_TARGET_ROLES.includes(line.role)) return false
  if (line.kind === 'seed') return Array.isArray(line.seedFilledBy) && line.seedFilledBy.some((v) => !v)
  if (line.kind === 'lego') return !!line.slotSilent
  return false
}

/**
 * Score a gender's lines against what this recordist has already recorded, and
 * shape them for the wire. Split out so buildQueue and buildCoverage share one
 * definition of `recorded`.
 */
async function finishQueue(db, recordist, mine, language, { includeRecorded = false, maskRejectedHistory = true, recordedKeys: knownKeys = null } = {}) {
  const recordedKeys = knownKeys || await recordedTextKeys(db, recordist)

  let recorded = 0
  const lines = []
  // Total and recorded per (course, kind, role, pod), counted over ALL of `mine` -- recorded
  // lines are not in `lines` unless includeRecorded, so a scoped queue (booth-actor-queue
  // scopeQueue) cannot recount its own total and recorded from `lines` alone.
  const tallyOf = new Map()
  for (const line of mine) {
    // ONE QUESTION, ONE PLACE. "Is this line recorded for this recordist" is
    // answered by take-selection.cjs and by nothing else on the estate: the slot
    // on any copy, or a stored take of the words, by this voice. Tom's ruling of
    // 2026-09-11 — a confirmed upload IS a recording, regardless of any want,
    // verdict, re-cast or in-flight state — is enforced there, so nothing in
    // this loop may re-open a recorded line.
    const hasTake = isLineRecorded(line, { recordedKeys, spellings: recordist.spellings })
    // THE ONE EXCEPTION, PER LINE AND NAMED: a re-queue grant on the serving
    // clip, for THIS reader (requeueGrant). Without one, a take is a recording.
    const requeued = hasTake && !!line.requeueFor && recordist.spellings.includes(line.requeueFor)
    const isRecorded = hasTake && !requeued
    // A WANT IS A MARK, NOT A STATE. `rerecordWanted` on a line that has a take
    // says our quality machinery would like a better read; it moves the line
    // neither in nor out of the outstanding set. The ARTIST's wire masks the
    // mark (Tom, 2026-09-02: they must not be shown a take we have ruled
    // against) and so sees a plain recorded line; Tom's coverage page passes
    // `maskRejectedHistory: false` and sees the mark, the reason and the clip.
    // The deliberate second pass is the booth's own re-read switch, never a
    // queue entry.
    const masked = maskRejectedHistory && (!!line.rerecordWanted || requeued)
    if (isRecorded) recorded += 1
    const tk = [line.courseCode, line.kind || 'pod', line.role || '', line.podSlug || '', line.podId || ''].join('|')
    let t = tallyOf.get(tk)
    if (!t) {
      t = { courseCode: line.courseCode || null, kind: line.kind || 'pod', role: line.role || null, podSlug: line.podSlug || null, podId: line.podId || null, total: 0, recorded: 0 }
      tallyOf.set(tk, t)
    }
    t.total += 1
    if (isRecorded) t.recorded += 1
    if (!isRecorded || includeRecorded) {
      lines.push({
        id: line.id,
        order: line.order,
        text: line.text,
        knownText: line.knownText,
        speaker: line.speaker,
        courseCode: line.courseCode,
        recorded: isRecorded,
        // Playback of the STORED bytes, never a local blob (route 3). Keyed off
        // hasTake, NOT isRecorded: a line queued for a re-record still has an
        // old take, and hearing it is the whole point of re-recording it.
        clipUrl: (hasTake && !masked) ? `/api/recording/voice/${encodeURIComponent(recordist.voiceId)}/line/${encodeURIComponent(line.id)}/clip` : null,
        // There is an existing take AND we are asking for it again. On an
        // ARTIST's wire this is always false — see `masked` above.
        rerecordWanted: !!(hasTake && line.rerecordWanted && !masked),
        // How many other pod lines, in any course of this language, this one
        // recording also fills.
        alsoFills: line.duplicateOf.length,
        // What KIND of thing this is to read. 'pod' is dialogue; 'rerecord' is
        // any other content type flagged as needing a new take — narration,
        // encouragement, instruction. The surface needs this because narration
        // text carries <src>/<tgt> markup that must be RENDERED, never read
        // aloud as tags, and because a re-record deserves to say why.
        kind: line.kind || 'pod',
        // THE BODY OF WORK, ON THE WIRE. Null on every line that has no pod --
        // a re-record want is a course_audio clip, a seed is a course sentence,
        // a quarry piece is a span -- and the surface treats a null pod as
        // "this kind is its own group", which is what it did for every line
        // before this existed.
        podId: line.podId || null,
        podSlug: line.podSlug || null,
        podTitle: line.podTitle || null,
        // The pod line's scene, carried through so the booth home can say where an unfinished
        // pod picks up ("Starts at scene 15", booth-home.cjs firstLeftOf, job #8·AA). Dropped
        // here until job #44·AA, so Dan's live card read "Starts at line 69 of 90" with no scene.
        scene: line.scene == null ? null : line.scene,
        role: line.role || null,
        rerecordReason: masked ? null : (line.rerecordReason || null),
        // RECORDED BY WORDS, SILENT IN THE COURSE (cs #661): see unlinkedSlot.
        unlinked: isRecorded && unlinkedSlot(line),
        // WHY A PINNED LINE IS BACK (Aran, 2026-12-07, cs #633·AQ: "Y"). Unlike rerecordReason this is NOT
        // masked on the artist's wire: Tom's 2026-09-02 mask hides a verdict on a take in passing, but a pin is
        // a deliberate ask to read the line again, and Aran ruled that the reader is told why. Pinned lines only.
        pinReason: line.kind === PINNED_KIND ? (line.pinReason || null) : null,
        pinnedAt: line.kind === PINNED_KIND ? (line.pinnedAt || null) : null,
        // Which seed sentence this is, for the surface to say so in words. Null
        // on every other kind of line.
        seedNumber: line.seedNumber || null,
        // True when this seed is already released in the course and only lacks
        // its whole-sentence take. Null on every other kind of line.
        seedExisting: line.kind === 'seed' ? !!line.seedExisting : null,
        // HOW THIS LINE IS READ. 'gapped' — naturally but slowly, with dead
        // space around the words so a cut lands in silence — or 'natural', a
        // whole sentence at speaking pace. The booth draws it AND acts on it:
        // a gapped read's pauses would otherwise trip auto-advance mid-piece.
        readStyle: line.readStyle || (line.kind === 'quarry' ? 'gapped' : 'natural'),
        // Which kind of quarry piece: a LEGO of the course, or a single word no
        // LEGO covers. Null on every other kind of line.
        quarrySource: line.quarrySource || null,
        // On a 'podswap' line (job #551): the words this line replaces in the pod once it is recorded.
        replacesText: line.kind === 'podswap' ? (line.replacesText || null) : null,
        // On a 'podknown' line (job #562): the gender of the character who speaks it — the booth names the card from it.
        speakerGender: line.kind === 'podknown' ? (line.speakerGender || null) : null,
        // The LEGO's own id (S0181L02) on a 'lego' line, so the booth can say
        // which piece of which seed it is. Null on every other kind.
        legoId: (line.kind === 'lego' || line.kind === introSentences.INTRO_SENTENCE_KIND) ? (line.legoId || null) : null,
        // An English LEGO prompt that still plays Aran's clone (cs #622): the booth names its card from this.
        cloneStandIn: line.kind === 'lego' ? !!line.cloneStandIn : null,
        // On an Introductions line: the OTHER course(s) whose card carries the same sentence (one take fills both).
        sharedWith: line.kind === introSentences.INTRO_SENTENCE_KIND ? (line.sharedWith || []) : null,
        // On an Introductions line: where it sits in its course — {legoN, seedPosition, belt} (job #584).
        coursePlace: line.kind === introSentences.INTRO_SENTENCE_KIND ? (line.coursePlace || null) : null,
        // A video voiceover line (job #572): which step of which video, and how long the take may run. Null elsewhere.
        voiceover: line.kind === 'voiceover' ? (line.voiceover || null) : null,
        // A Health scene line (cs #851): {scene, part: intro|piece|chain|build, build, en}. Null elsewhere.
        healthScene: line.kind === healthCard.HEALTH_SCENE_KIND ? (line.healthScene || null) : null,
        // An Encouragements line (job #104·AL): {set: 'In order'|'Random', n, why, was}. Null elsewhere.
        encouragement: line.kind === encouragementLines.ENCOURAGEMENT_KIND ? (line.encouragement || null) : null,
        // THE SEAMS THIS TAKE G MUST CARRY, in order — {target, known} per unit,
        // straight off the sentence's own atom_map_fine. On the wire because the
        // booth draws them as the pause marks, and because the aligner gates on
        // their COUNT: a take yielding a different number of voiced regions is a
        // re-record, never a chunk map to guess at. Null on every other kind.
        takeGChunks: line.takeGChunks || null,
        // May the recordist rewrite this line's text from the booth?
        //
        // A POD LINE: YES, live courses included (Tom, 2026-09-03 — Aran could
        // not fix a wrong Welsh line before reading it). A pod sentence is a row
        // of its own, it belongs to exactly one (dialect, gender) bucket and so
        // to exactly one artist, and the write migrates learner progress in the
        // same call — see the PATCH route in recordist-router.cjs.
        //
        // A SEED sentence: NO, and this is a floor rather than caution. A seed's
        // LEGOs must recompose it exactly; rewriting the sentence without
        // re-decomposing leaves the tiling silently wrong, and re-decomposing is
        // the course-builder's redo path (snapshot, wipe phrases + LEGOs, rebuild),
        // which is not a thing to fire from a phone with the mic live.
        //
        // A QUARRY piece is a SPAN of course content, not a line of its own:
        // editing it here would edit nothing.
        //
        // A RERECORD want is a course_audio clip, not a sentence: there is no
        // text row to rewrite.
        canEditText: (line.kind || 'pod') === 'pod',
        // THE EXCHANGE AROUND THIS LINE — {before:[{speaker,text,knownText}], after:[…]}
        // — so the booth can draw what is said either side of it. Null on every
        // kind that has no exchange: a seed, a quarry piece, a re-record want, a
        // Take G companion, and a solo-reader pod's line, whose neighbours are
        // unrelated seeds rather than a conversation. See exchangeContext.
        context: line.context || null,
        // The other sentence rows this ONE line stands for, collapsed by clip
        // identity. The artist sees one line and means one line, so an edit has
        // to move all of them together or the collapse quietly splits in two.
        // Server-side bookkeeping the booth never reads.
        duplicateSentenceIds: (line.kind || 'pod') === 'pod'
          ? (line.duplicateOf || []).map((d) => d.sentenceId).filter(Boolean)
          : [],
      })
    }
  }

  return {
    lines,
    tally: [...tallyOf.values()],
    total: mine.length,
    recorded,
    remaining: mine.length - recorded,
    // WORK OF THEIRS THAT IS REAL AND CANNOT BE READ YET, per pod, biggest
    // first. Never mixed into `total` or `remaining`: those two numbers are
    // about lines that can be read, and this is a different fact standing
    // beside them rather than inside them.
    notReady: [...(language.notReady && language.notReady.get(bucketKey(recordist.dialect, recordist.gender)) || new Map()).values()]
      .filter((p) => !Array.isArray(recordist.castCourses) || recordist.castCourses.includes(p.courseCode))
      .sort((a, b) => b.lines - a.lines),
    // LINES THEY READ THAT SOMEBODY ELSE NOW OWNS. Reported so a deliberate
    // recast cannot read as work they failed to do — and, like notReady, kept
    // out of `total` and `remaining`, because it is finished.
    handedOn: [...(language.handedOn && language.handedOn.get(bucketKey(recordist.dialect, recordist.gender)) || new Map()).values()]
      .filter((p) => !Array.isArray(recordist.castCourses) || recordist.castCourses.includes(p.courseCode))
      .sort((a, b) => b.lines - a.lines),
    uncast: language.uncast,
    duplicatesCollapsed: language.duplicatesCollapsed,
    takeGUnalignable: language.takeGUnalignable || 0,
    quarry: language.quarry || null,
    // The courses this queue serves: only the cast courses for a cast-only
    // (community) voice; for a policy voice, the courses of the language IN
    // ITS DIALECT - the only courses whose lines it can own (lineVoiceId), and
    // exactly the courses castingForEmail admits it to. It used to be every
    // course of the language, so the language-wide link's arrival
    // (recordist-router /voice/:voiceId, no ?course=) was checked against
    // sibling dialects the voice never reads and logged each as a REFUSED cast
    // artist - Aran (north) refused on cym_s_for_eng / cym_for_yor /
    // cym_anthem_for_jpn, the nightly red of 2026-09-13.
    courses: Array.isArray(recordist.castCourses)
      ? recordist.castCourses
      : language.courses.filter((code) => !language.courseDialects || language.courseDialects.get(code) === canonicalDialect(recordist.dialect)),
  }
}

/**
 * voice_id behind each of these clip ids, as Map<audioId, voiceId>.
 *
 * Chunked because PostgREST puts the id list in the URL. Ids that no longer
 * resolve are simply absent — a dangling FK means the slot is not filled.
 */
async function fetchClipVoices(db, audioIds) {
  const ids = [...new Set((audioIds || []).filter(Boolean))]
  const out = new Map()
  const CHUNK = 200
  // CONCURRENTLY, within the shared limit, for the same reasons as audioVoicesById: the ids are
  // all known up front and the chunks are independent.
  const chunks = []
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK))
  const results = await readBatches(chunks, (c) =>
    db.from('course_audio').select('id, voice_id').in('id', c))
  for (const { data, error } of results) {
    if (error) throw new Error(`clip voice lookup failed: ${error.message}`)
    for (const row of data || []) out.set(row.id, row.voice_id)
  }
  return out
}

/** Page through listening_pod_sentences — PostgREST caps a single read at 1000. */
async function fetchAllSentences(db, podIds) {
  try {
    return await pagedRead((from, to) => db
      .from('listening_pod_sentences')
      .select('id, pod_id, scene_number, global_order, speaker, target_text, known_text, target_audio_id, rerecord_wanted, atom_map_fine, takeg_audio_ids')
      .in('pod_id', podIds)
      .order('id')
      .range(from, to))
  } catch (err) {
    throw new Error(`pod sentence read failed: ${err.message}`)
  }
}

/**
 * Which of these texts this recordist has ALREADY recorded, as normalised keys.
 *
 * Matched on (language, voice_id) with the voice widened to every spelling
 * (see recordedSpellings), then reduced to normalised text keys in JS.
 * course_code is deliberately NOT part of this match: a Welsh line recorded
 * against cym_n_for_eng is recorded for Welsh.
 *
 * The filter is deliberately BROAD — the voice's whole body of work, not the
 * queue's texts. Asking `text_normalized IN (<every line>)` builds a query
 * string long enough to fail the request outright, and a human voice's clip
 * count is small by definition (this exists for languages we have no TTS for),
 * so one paged read is both cheaper and less brittle. Normalising each stored
 * key again on the way in makes the match reach both of the conventions that
 * column holds.
 */
async function recordedTextKeys(db, recordist) {
  const keys = new Set()
  const PAGE = 1000
  const page = (from) => db
    .from('course_audio')
    .select('text_normalized')
    .eq('language', recordist.language)
    .in('voice_id', recordist.spellings)
    .order('text_normalized')
    .range(from, from + PAGE - 1)

  for (let from = 0; ; from += PAGE) {
    let { data, error } = await page(from)
    // course_audio is ~2.5M rows and this read has been seen to lose a race
    // with the statement timeout on a cold cache (it plans at ~150ms warm).
    // One retry, because the failure mode otherwise is a recordist opening
    // their link to a broken page.
    if (error && /timeout/i.test(error.message || '')) {
      ;({ data, error } = await page(from))
    }
    if (error) throw new Error(`recorded lookup failed: ${error.message}`)
    for (const row of data || []) {
      // Audio keys AND the spoken-words key (take-selection wordKeys, job #198).
      for (const key of wordKeys(row.text_normalized)) keys.add(key)
    }
    if (!data || data.length < PAGE) break
  }
  return keys
}

/**
 * THIS VOICE'S STORED TAKES in the given courses, with the seed each was read for where its
 * provenance says (job #788: the re-record card pairs an edited line with the take of its old
 * words — booth-rerecord.cjs). Paged like recordedTextKeys. The seed number comes from the
 * take's recording_provenance row (keyed by the mastered object's uuid, the s3_key's basename),
 * read only for the takes `provenanceFor(take)` picks, in chunks, by primary key.
 */
async function voiceTakes(db, recordist, courseCodes, { provenanceFor = () => true } = {}) {
  if (!courseCodes || !courseCodes.length) return []
  const out = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('course_audio')
      .select('id, text, text_normalized, course_code, role, s3_key, created_at')
      .eq('language', recordist.language)
      .in('voice_id', recordist.spellings)
      .in('course_code', courseCodes)
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(`voice takes read failed: ${error.message}`)
    out.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  const uuidOf = (t) => {
    const m = String(t.s3_key || '').match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[a-z0-9]+$/i)
    return m ? m[1] : null
  }
  const wanted = out.filter(provenanceFor).map((t) => [t, uuidOf(t)]).filter(([, u]) => u)
  const byUuid = new Map()
  for (let i = 0; i < wanted.length; i += 100) {
    const ids = [...new Set(wanted.slice(i, i + 100).flatMap(([, u]) => [u, u.toUpperCase(), u.toLowerCase()]))]
    const { data, error } = await db.from('recording_provenance').select('audio_uuid, quality_notes').in('audio_uuid', ids)
    if (error) throw new Error(`take provenance read failed: ${error.message}`)
    for (const row of data || []) {
      let ctx = null
      try { ctx = typeof row.quality_notes === 'string' ? JSON.parse(row.quality_notes) : row.quality_notes } catch { ctx = null }
      if (ctx && ctx.seed_number != null) byUuid.set(String(row.audio_uuid).toLowerCase(), Number(ctx.seed_number))
    }
  }
  for (const [t, u] of wanted) {
    const n = byUuid.get(u.toLowerCase())
    if (n != null && Number.isFinite(n)) t.seedNumber = n
  }
  return out
}

/**
 * Per-language coverage for every human_only language: the bar Tom reads.
 * Built from the same derivation as the queues, so the numbers on the bar and
 * the numbers in a recordist's page can never disagree.
 */
/**
 * A line HAS A TAKE exactly when it is `recorded` — since 2026-09-11 there is no
 * narrower sense. `again` counts the recorded lines that also carry a want
 * MARK on Tom's (unmasked) wire: takes our own machinery would like improved,
 * still recorded, still served, never re-queued. `fresh` is what is actually
 * still to read.
 */
function takeTally(lines) {
  let withTake = 0
  let again = 0
  for (const l of lines) {
    if (l.recorded) withTake += 1
    if (l.recorded && l.rerecordWanted) again += 1
  }
  return { withTake, again, fresh: lines.length - withTake }
}

/** The same tally, split by the kind of work: pod / seed / quarry / rerecord. */
function kindTally(lines) {
  const byKind = new Map()
  for (const l of lines) {
    const k = l.kind || 'pod'
    if (!byKind.has(k)) byKind.set(k, [])
    byKind.get(k).push(l)
  }
  const out = {}
  for (const [k, rows] of byKind) out[k] = { total: rows.length, ...takeTally(rows) }
  return out
}

/**
 * EVERY VOICE THAT IS ASSIGNED TO SOMEONE, whether or not a policy row names it.
 *
 * Tom, 2026-10-08: "/admin/recording should show all recording that is assigned
 * to someone." The page was built from `language_recording_policy WHERE
 * human_only` and from nothing else, so a recordist who is assigned by the other
 * door — cast on a course in `voice_config.podCast` and named by no policy row
 * (Dan, South Welsh; Catalan's two community voices) — had a working booth and
 * no row on this page, and his 77 lines were counted as `unrouted` on Welsh. A
 * policy language that is not human_only but names a voice (German, Finnish) was
 * hidden for the same reason. Both are listed here.
 *
 * Returns `[{ language, policy|null }]`: every language with a human_only policy,
 * every language whose policy names a voice, and every language holding a cast
 * human voice. The cast voices themselves are resolved per language by
 * castOnlyVoicesFor, through the ONE resolver the booth link uses.
 */
async function assignedLanguages(db, { cache } = {}) {
  const policies = await loadPolicies(db, { cache })
  const byLang = new Map()
  for (const p of policies) {
    if (p.human_only || Object.keys(p.voices || {}).length) byLang.set(p.language, p)
  }
  const { data, error } = await memoRead(cache, 'courses:list', () => db
    .from('courses')
    .select('course_code, target_lang, known_lang, voice_config, dialect'))
  if (error) throw new Error(`course list failed: ${error.message}`)
  const castVoices = new Map() // voiceId -> language
  for (const c of data || []) {
    let language
    try { language = canonicalLanguage(c.target_lang) } catch { continue }
    for (const entry of Object.values((c.voice_config && c.voice_config.podCast) || {})) {
      if (!entry || typeof entry !== 'object' || !/^human_/.test(String(entry.voiceId || ''))) continue
      if (!castVoices.has(entry.voiceId)) castVoices.set(entry.voiceId, language)
    }
  }
  for (const language of new Set(castVoices.values())) {
    if (!byLang.has(language)) byLang.set(language, null)
  }
  return { languages: [...byLang.entries()].map(([language, policy]) => ({ language, policy })), castVoices }
}

async function buildCoverage(db, { oneAtATime = false } = {}) {
  // ONE cache for this request, discarded with it. See memoRead.
  const cache = new Map()
  const { languages: assigned, castVoices } = await assignedLanguages(db, { cache })

  // CONCURRENTLY, because this is Tom's dashboard and it was costing him the
  // page. Done language-by-language it took 7.7s cold against the live estate —
  // inside the estate's own 8s statement budget by a hair, which is to say it
  // failed for whoever loaded it first with a cold cache. The languages share no
  // state, so the wall clock should be the slowest ONE, not the sum of all of
  // them. Same reasoning for the two voices inside a language.
  // A SCRIPT is not that page (cs #857·BD): it takes one language, and one voice, at a time.
  const each = async (list, fn) => {
    if (!oneAtATime) return Promise.all(list.map(fn))
    const done = []
    for (const item of list) done.push(await fn(item))
    return done
  }
  const out = await each(assigned, async ({ language: langCode, policy }) => {
    const voices = (policy && policy.voices) || {}
    // ONE pass over the language's pods, whatever the cast size — and it runs
    // even when the language has no cast at all, which is the only way pdc's
    // and bre's uncast lines are visible rather than reported as a flat zero.
    const language = await cachedLanguageLines(db, langCode, { cache })

    const claimed = new Set()
    const seenVoices = new Set()
    const tallyVoice = async (recordist) => {
      if (!recordist || seenVoices.has(recordist.voiceId)) return null
      seenVoices.add(recordist.voiceId)
      for (const spelling of recordist.spellings) claimed.add(spelling)
      // TOM'S PAGE SEES EVERYTHING. The artist's wire masks rejected history
      // (finishQueue's `maskRejectedHistory`, default on); this one must not, or
      // the estate loses the only screen that says how much work was rejected
      // and why. `total` and `recorded` are identical either way — masking moves
      // no line in or out of the outstanding set — so the two pages still agree
      // about the work, and this one additionally shows the take/again split.
      const q = await finishQueue(db, recordist, linesForVoice(language, recordist), language,
        { includeRecorded: true, maskRejectedHistory: false })
      return {
        voiceId: recordist.voiceId,
        name: recordist.displayName,
        gender: recordist.gender,
        dialect: recordist.dialect,
        // Which door assigned them: a policy slot, or a course cast with no
        // policy row. The page says so, and lists the courses of a cast.
        assignedVia: recordist.slot ? 'policy' : 'cast',
        courses: Array.isArray(recordist.castCourses) ? recordist.castCourses : null,
        total: q.total,
        recorded: q.recorded,
        // ADDITIVE, AND IT IS WHY THIS FUNCTION CHANGED. `recorded` above is
        // "we are not asking for this again" — right for the remaining count,
        // and it told Tom's admin page Aran had done 26 of 441 when 71 of
        // Aran's lines carry a take he made. The recordist's own screen was
        // fixed the same night (POD-1 commit) to say both truths; two pages
        // disagreeing about how much work is outstanding is worse than either
        // being wrong alone, so the SAME two numbers are on the wire here.
        // Same definition, word for word, as RecordistRoster's takeCount /
        // againCount: a take exists = done OR asked for again.
        ...takeTally(q.lines),
        // The three-or-four jobs stacked inside one total, named as the booth
        // names them, so the admin page and the recordist page can be read
        // against each other line by line rather than only in aggregate.
        kinds: kindTally(q.lines),
      }
    }

    const policyVoices = await each(Object.keys(voices), async (slot) =>
      tallyVoice(await resolveRecordist(db, voices[slot].voiceId, { cache })))
    // The cast-only voices of THIS language, after the policy ones so a voice a
    // policy row also names is tallied once, as policy (seenVoices).
    const castVoiceIds = [...castVoices].filter(([, l]) => l === langCode).map(([id]) => id)
    const castTallies = await each(castVoiceIds, async (id) => {
      const recordist = await resolveRecordist(db, id, { cache })
      return recordist && recordist.language === langCode ? tallyVoice(recordist) : null
    })
    const perVoice = [...policyVoices, ...castTallies].filter(Boolean)

    // Ordered so the bar does not reshuffle between two loads. Dialect first,
    // because a two-dialect language reads as two pairs, not four voices.
    perVoice.sort((a, b) =>
      String(a.dialect).localeCompare(String(b.dialect)) ||
      String(a.gender).localeCompare(String(b.gender)) ||
      String(a.voiceId).localeCompare(String(b.voiceId)))

    // Lines NO LISTED VOICE OWNS: cast to a gender in a dialect this language
    // has no voice for (the Southern Welsh backlog), or owned by a community
    // voice that is cast nowhere. Counting them is what stops a fix from
    // hiding what it moved. They are NOT folded into `uncast`, which means
    // something different and narrower — no gender on the speaker at all.
    let unrouted = 0
    for (const lines of language.byBucket.values()) {
      for (const line of lines) if (!line.voiceId || !claimed.has(line.voiceId)) unrouted += 1
    }

    const total = perVoice.reduce((n, v) => n + v.total, 0)
    const recorded = perVoice.reduce((n, v) => n + v.recorded, 0)
    const withTake = perVoice.reduce((n, v) => n + v.withTake, 0)
    const again = perVoice.reduce((n, v) => n + v.again, 0)
    return {
      language: langCode,
      languageName: languageName(langCode),
      humanOnly: !!(policy && policy.human_only),
      total,
      recorded,
      // See takeTally: `recorded` is the narrow count, `withTake` is how much
      // has actually been read, `again` is the overlap between them.
      withTake,
      again,
      fresh: total - withTake,
      uncast: language.uncast,
      unrouted,
      pct: total ? Math.round((recorded / total) * 1000) / 10 : 0,
      voices: perVoice,
    }
  })

  // Stable order for the dashboard.
  out.sort((a, b) => a.language.localeCompare(b.language))
  return out
}

/**
 * After a take lands: fill the SAME line in every other course of this language.
 *
 * The queue collapsed those lines into one recording, so this is the other half
 * of that promise — without it, cym_s pods stay silent while their recordist is
 * told the work is done. One course_audio row per affected course (course_code
 * IS part of a stored clip's identity on this estate) pointing at the SAME s3
 * object: one read, no re-render, no duplicate bytes.
 *
 * MAKE BEFORE BREAK: the take is already stored and verified by the time this
 * runs, nothing old is deleted, and each sentence's previous audio id is
 * returned so the move is reversible.
 */
async function propagateTakeToDuplicates({ db, recordist, sentenceId, text, s3Key, durationMs = null, fileSizeBytes = null, role = 'target1', logger = console }) {
  const textNormalized = normalizeForDb(text)
  const courses = await coursesForLanguage(db, recordist.language)
  const byCourse = new Map(courses.map((c) => [c.course_code, c]))
  if (!byCourse.size) return { linked: [], failed: [], skipped: 0 }

  const { data: pods, error: podErr } = await db.from('listening_pods').select('id, course_code').in('course_code', [...byCourse.keys()])
  // A FAILED POD-LIST READ IS "EVERY DUPLICATE UNFILLED", never "no duplicates".
  // Swallowed, it returned an empty fill list; retirement then read that as
  // "nothing to keep" and erased the marks on copies this take never reached,
  // and the route said ok with no warning (Astra cold-check #595). Throwing
  // hands the caller its keep.allDuplicates path: every mark stays, the error
  // reaches the response, and the take itself is unaffected.
  if (podErr) throw new Error(`pod list read failed, no duplicate can be filled: ${podErr.message}`)
  const podById = new Map((pods || []).map((p) => [p.id, p]))
  if (!podById.size) return { linked: [], failed: [], skipped: 0 }

  const sentences = await fetchAllSentences(db, [...podById.keys()])
  // THE SAME KEY AS THE QUEUE: (language, voice, text). A copy of these words is
  // filled by this take if, and only if, the copy's own cast resolves to THIS
  // voice (lineVoiceId) -- never by gender, never by dialect, never by course.
  // Without it Bea's take on swa_for_eng was filed onto Zawadi's identical line
  // on swa_for_fra (job #336, 2026-09-12); with it a second voice of the same
  // gender in a language is simply a different key.
  const register = await voiceRegister(db, recordist.language)
  const targets = sentences.filter((s) => {
    if (s.id === sentenceId) return false
    if (normalizeForDb((s.target_text || '').trim()) !== textNormalized) return false
    const course = byCourse.get(podById.get(s.pod_id).course_code)
    const entry = castEntryFor(course.voice_config && course.voice_config.podCast, s.speaker, s.pod_id)
    const owner = lineVoiceId(entry, register, courseDialect(course))
    return !!owner && recordist.spellings.includes(owner)
  })

  // EVERY DUPLICATE IS ACCOUNTED FOR. A copy that could not be filled is
  // returned in `failed`, by id, so the caller can keep that line's re-record
  // mark instead of retiring it on the strength of a take it never received
  // (Astra cold-check #592: the two Senedd "Prynhawn da." rows — one take, one
  // failed link, both marks gone, the second still serving its old clip).
  const linked = []
  const failed = []
  for (const s of targets) {
    const courseCode = podById.get(s.pod_id).course_code
    const identity = {
      course_code: courseCode,
      text_normalized: textNormalized,
      language: recordist.language,
      role,
      voice_id: canonicalVoiceId(recordist.voiceId),
      text,
    }
    const insertRow = {
      course_code: courseCode,
      text: text,
      text_normalized: textNormalized,
      language: recordist.language,
      role,
      voice_id: identity.voice_id,
      origin: 'human',
      s3_key: s3Key,
      // Explicit: this write lands on the SAME clip identity as the take it
      // replaces, so an omitted column would leave the old row's want in place
      // and re-queue a line the recordist has just finished.
      rerecord_wanted: null,
    }
    if (durationMs) insertRow.duration_ms = durationMs
    if (fileSizeBytes) insertRow.file_size_bytes = fileSizeBytes
    // VERSIONED, NEVER A BARE UPSERT: the duplicate's clip row keeps its uuid
    // and gets audio_revision +1, because <uuid>.v<audio_revision> is what the
    // learner's phone caches (services/shared/audio-revision-swap.cjs). An
    // in-place s3_key repoint left cached listeners on the old take forever.
    let audioId
    try {
      const written = await writeOrSwapClip({
        supabase: db, identity, insertRow,
        swapPatch: { origin: 'human', text, rerecord_wanted: null },
        newS3Key: s3Key, durationMs: durationMs || null, fileSizeBytes: fileSizeBytes || null,
        source: 'pod-booth-take-propagation',
        acceptedBy: `recordist ${recordist.voiceId}`,
        reason: `duplicate of pod line ${sentenceId}`,
        logger,
      })
      audioId = written.audioId
    } catch (err) {
      logger.error(`[Recordist] propagation clip write failed for ${courseCode}/${s.id}: ${err.message}`)
      failed.push({ sentenceId: s.id, courseCode, stage: 'clip', error: err.message })
      continue
    }
    const previous = s.target_audio_id || null
    const { error: linkErr } = await db
      .from('listening_pod_sentences')
      .update({ target_audio_id: audioId })
      .eq('id', s.id)
    if (linkErr) {
      logger.error(`[Recordist] propagation link failed for ${s.id}: ${linkErr.message}`)
      failed.push({ sentenceId: s.id, courseCode, stage: 'link', error: linkErr.message })
      continue
    }
    linked.push({ sentenceId: s.id, courseCode, audioId, replacedAudioId: previous })
  }
  if (linked.length) {
    invalidateLanguageQueueCache(recordist.language)
    logger.log(`[Recordist] one take filled ${linked.length} duplicate line(s) in ${new Set(linked.map((l) => l.courseCode)).size} course(s)`)
  }
  if (failed.length) {
    logger.error(`[Recordist] ${failed.length} duplicate line(s) NOT filled — their re-record marks stay: ${failed.map((f) => f.sentenceId).join(', ')}`)
  }
  return { linked, failed, skipped: targets.length - linked.length }
}

/**
 * After a take lands: retire the wants it satisfies.
 *
 * The other half of rule 6. A want makes a line outstanding; without this the
 * line would stay outstanding forever, because the new take upserts onto the
 * SAME clip identity as the old one (propagateTakeToDuplicates' onConflict) and
 * would inherit its own re-record flag.
 *
 * Retired by CLIP IDENTITY, not by row id — the same reason the queue collapses
 * by identity in the first place. One take of a text satisfies every want on
 * that text across every course of the language, which is exactly what the
 * recordist was promised when the queue showed them the line once.
 *
 * MAKE BEFORE BREAK: called only after the take is stored and linked, and it
 * clears a flag rather than deleting anything. A failure here leaves a line
 * queued a second time — visible and harmless — so it never fails the take.
 */
/**
 * Point a seed's own audio slot at a take that ALREADY EXISTS -- and every
 * duplicate of that seed across the language, which is the other half of the
 * queue's collapse promise.
 *
 * MAKE-BEFORE-BREAK BY CONSTRUCTION. The course_audio row is filed by the upload
 * seam before this runs; nothing is deleted and nothing is unlinked. A slot
 * already pointing at ANOTHER voice's clip is left exactly as it is -- that
 * voice's course keeps working -- and only a slot that is empty, or already this
 * voice's own earlier take, moves.
 *
 * Why this is explicit rather than left to the audio_autolink trigger: the
 * trigger refuses to link when the course names no configured voice for the role
 * (audio_configured_voice), which is the case on cym_n_for_eng, where both
 * target slots are the empty string. Pod sentence FKs are re-pointed explicitly
 * for the same class of reason.
 *
 * @returns {Promise<{linked: Array<{seedId, courseCode, from}>}>}
 */
async function linkSeedTake({ db, recordist, seedId, role, audioId, logger = console }) {
  const out = { linked: [] }
  if (!audioId) return out

  const { data: seed, error: seedErr } = await db
    .from('course_seeds').select('id, course_code, known_text, target_text').eq('id', seedId).maybeSingle()
  if (seedErr) throw new Error(`seed read failed: ${seedErr.message}`)
  if (!seed) return out

  const text = String((role === 'known' ? seed.known_text : seed.target_text) || '').trim()
  if (!text) return out
  return linkSeedSlotsByWords({ db, recordist, role, text, audioId, logger })
}

/**
 * linkSeedTake's body, keyed by WORDS rather than by one seed (job #198): every seed slot `role`
 * of this voice's cast courses whose text says the same spoken words (shared/spoken-words.cjs) is
 * pointed at the take. `fillOnly` (the cross-kind fill: a LEGO or phrase take reaching seeds)
 * fills EMPTY slots only, by a conditional write, and moves nothing that holds a clip.
 */
async function linkSeedSlotsByWords({ db, recordist, role, text, audioId, fillOnly = false, logger = console }) {
  const out = { linked: [] }
  const key = spokenWordsKey(text)
  if (!audioId || !key) return out

  const courses = await coursesForLanguage(db, recordist.language)
  // THE KNOWN SIDE OF ANOTHER LANGUAGE'S COURSES, where a castOn names this
  // language's voice for it (castOnKnownSideCourses) — English takes reaching
  // the Welsh courses' known_audio_id. The fixture's known side is already in
  // `courses`, because a fixture's known line is read by its target voice.
  if (role === 'known') {
    const { known } = await castOnKnownSideCourses(db, recordist.language)
    const have = new Set(courses.map((c) => c.course_code))
    for (const [code, c] of known) if (!have.has(code)) courses.push(c)
  }
  // ONLY THE COURSES WHOSE SEED SLOT IS CAST TO THIS VOICE, by the same rule
  // that put them in the queue (seedCastEntry: the slot names a voice id).
  // Before this, a take was linked into EVERY course of the language holding
  // the same sentence, so a Northern Welsh take reached cym_s_for_eng's seed
  // slots -- a course cast to nobody, in the other dialect. Eight such rows
  // exist and are left alone; this stops the ninth.
  const { voices: policyVoices, spellings: policySpellings } =
    await policyVoicesForLanguage(db, recordist.language)
  const fillOnlyCourses = new Set()
  const mineCourses = courses.filter((c) => {
    const cast = seedCastEntry(c, policyVoices)[role]
    if (cast && cast.fillOnly) fillOnlyCourses.add(c.course_code)
    return !!cast && recordist.spellings.includes(cast.voiceId)
  })
  const siblings = await fetchSeeds(db, mineCourses.map((c) => c.course_code))
  const owners = new Map()
  const candidates = siblings.filter((row) => {
    const rowText = String((role === 'known' ? row.known_text : row.target_text) || '').trim()
    return rowText && spokenWordsKey(rowText) === key
  })
  const held = candidates.map((row) => row[`${role}_audio_id`]).filter(Boolean)
  if (held.length) {
    const voices = await clipFactsThroughTake(db, held, audioVoicesById)
    for (const [id, voice] of voices.entries()) owners.set(id, voice)
  }
  // A slot whose clip carries a re-queue grant for THIS reader asked for his new take (cs #896·AK).
  const granted = await clipsGrantedTo(db, held, recordist)

  for (const row of candidates) {
    const current = row[`${role}_audio_id`]
    if (current === audioId) continue
    // A STAND-IN (Aran's clone on the nv2/sv2 English known side, job #557) is the one filled slot a take
    // replaces even here — on a conditional write against that exact clip, the clone kept in course_audio.
    const standIn = !!current && isReplaceableStandIn({ courseCode: row.course_code, role, voiceId: owners.get(current) })
    const asked = !!current && granted.has(current)
    if (current && fillOnly && !standIn && !asked) continue
    // FILL-ONLY (castOnEntries): a policy-side cast fills empty slots and moves
    // nothing — not an imported clip, not a synthesised one, not anybody's.
    if (current && fillOnlyCourses.has(row.course_code) && !standIn && !asked) continue
    const holder = owners.get(current) || null
    if (current && !recordist.spellings.includes(holder)) {
      // ANOTHER RECORDIST'S CLIP IS NOT OURS TO MOVE, and that is still the
      // rule -- but only when the holder IS another recordist. A slot held by
      // an imported or synthesised clip is precisely what this artist was asked
      // to replace: the queue lists the line BECAUSE the slot is not theirs, so
      // refusing to move it here is the queue asking for a take it will then
      // decline to accept, forever. Six of Aran's 2026-09-03 seed takes landed
      // in exactly that loop, every one of them behind a `legacy_import` clip.
      //
      // Make-before-break is untouched: the take is already filed and stored
      // before this runs, and the displaced clip is only unlinked, never
      // deleted -- it stays in course_audio and stays retrievable.
      if (policySpellings.has(holder)) {
        logger.warn(`[Recordist] seed ${row.id} ${role} already holds ${holder} -- left alone`)
        continue
      }
      logger.log(`[Recordist] seed ${row.id} ${role} held by ${holder || 'an unknown voice'} -- replaced by ${recordist.voiceId}'s take (old clip kept)`)
    }
    let upd = db.from('course_seeds').update({ [`${role}_audio_id`]: audioId }).eq('id', row.id)
    // A cross-kind fill is conditional on the slot still being empty: a take landing at the same
    // moment is never overwritten.
    const conditional = fillOnly || standIn || asked
    if (standIn || asked) upd = upd.eq(`${role}_audio_id`, current).select('id')
    else if (fillOnly) upd = upd.is(`${role}_audio_id`, null).select('id')
    const { data, error } = await upd
    if (error) { logger.error(`[Recordist] seed link failed for ${row.id}: ${error.message}`); continue }
    if (conditional && !(data && data.length)) continue // filled (or re-filled) by somebody else meanwhile
    out.linked.push({ seedId: row.id, courseCode: row.course_code, from: current || null })
  }
  if (out.linked.length) invalidateLanguageQueueCache(recordist.language)
  return out
}

/**
 * Point every EMPTY `role` slot of this LEGO's text, in the LEGO-queue courses
 * cast to this recordist for that role, at a new take (job #366) — and, since
 * job #791, every slot still holding THIS recordist's own earlier take of it.
 * By a conditional update (`slot IS NULL`, or still the clip that was read), so
 * a slot that gained any other clip since is never overwritten, and nothing is
 * deleted (the old take stays in course_audio). Sets `role`'s slot and no other — a
 * target1 take never reaches target2, nor the presentation clip. The take is
 * already filed (with its provenance) by the upload seam before this runs.
 */
async function linkLegoTake({ db, recordist, legoRowId, role, audioId, logger = console }) {
  const out = { linked: [] }
  if (!audioId || !SEED_TARGET_ROLES.includes(role)) return out
  const { data: lego, error } = await db.from('course_legos')
    .select('id, course_code, target_text').eq('id', legoRowId).maybeSingle()
  if (error) throw new Error(`lego read failed: ${error.message}`)
  if (!lego || !isLegoQueueCourse(lego.course_code)) return out
  return linkLegoSlotsByWords({ db, recordist, role, text: lego.target_text, audioId, inCourse: lego.course_code, logger })
}

/**
 * linkLegoTake's body, keyed by WORDS (job #198): every LEGO slot `role` of this voice's cast
 * LEGO-queue courses whose text says the same spoken words is pointed at the take. `inCourse`
 * (the LEGO's own take) refuses unless that course is cast to this voice; `fillOnly` (a seed or
 * phrase take reaching LEGOs) fills EMPTY slots only and never moves his own earlier LEGO take.
 */
/** Every LEGO row's English side on these courses: id, lego_id, known text and clip (cs #622). Paged, course order. */
async function fetchLegoKnownRows(db, codes) {
  return pagedRead((from, to) => db.from('course_legos')
    .select('id, course_code, seed_number, lego_index, lego_id, known_text, known_audio_id')
    .in('course_code', codes).order('course_code').order('seed_number').order('lego_index').range(from, to))
}

/**
 * HIS TAKE REPLACES THE CLONE IN A LEGO'S ENGLISH PROMPT (Aran, 2026-12-10, cs #622). On the stand-in courses (nv2/sv2,
 * shared/aran-clone-standin.cjs) every LEGO whose English is these spoken words and whose known slot is EMPTY or holds the
 * clone (isReplaceableStandIn) is pointed at the take, by a write conditional on what it held. Any other clip — his own
 * earlier take included — is left alone. The clone clip stays in course_audio (make-before-break).
 */
async function linkLegoKnownStandIns({ db, recordist, text, audioId, logger = console }) {
  const out = { linked: [] }
  const key = spokenWordsKey(String(text || '').trim())
  const codes = englishLegos.standInLegoCoursesFor(recordist)
  if (!audioId || !key || !codes.length) return out
  const same = (await fetchLegoKnownRows(db, codes)).filter((r) => r.known_audio_id !== audioId && spokenWordsKey(String(r.known_text || '').trim()) === key)
  if (!same.length) return out
  const heldVoice = await clipFactsThroughTake(db, same.map((r) => r.known_audio_id), audioVoicesById)
  for (const row of same) {
    const held = row.known_audio_id
    if (held && !isReplaceableStandIn({ courseCode: row.course_code, role: 'known', voiceId: heldVoice.get(held) })) continue
    let upd = db.from('course_legos').update({ known_audio_id: audioId }).eq('id', row.id)
    upd = held ? upd.eq('known_audio_id', held) : upd.is('known_audio_id', null)
    const { data, error } = await upd.select('id, course_code')
    if (error) { logger.error(`[Recordist] lego known link failed for ${row.id}: ${error.message}`); continue }
    for (const r of data || []) out.linked.push({ legoRowId: r.id, courseCode: r.course_code })
  }
  if (out.linked.length) { invalidateLanguageQueueCache(recordist.language); englishLegoInputCache.clear() }
  return out
}

async function linkLegoSlotsByWords({ db, recordist, role, text, audioId, inCourse = null, fillOnly = false, logger = console }) {
  const out = { linked: [] }
  if (!audioId || !SEED_TARGET_ROLES.includes(role)) return out
  const key = spokenWordsKey(String(text || '').trim())
  if (!key) return out

  const courses = await coursesForLanguage(db, recordist.language)
  const { voices: policyVoices } = await policyVoicesForLanguage(db, recordist.language)
  const mine = courses.filter((c) => {
    if (!isLegoQueueCourse(c.course_code)) return false
    const cast = seedCastEntry(c, policyVoices)[role]
    return !!cast && recordist.spellings.includes(cast.voiceId)
  }).map((c) => c.course_code)
  if (inCourse && !mine.includes(inCourse)) return out
  if (!mine.length) return out

  const col = `${role}_audio_id`
  const sameText = (await fetchLegos(db, mine))
    .filter((r) => r[col] !== audioId && spokenWordsKey(String(r.target_text || '').trim()) === key)
  // A RE-READ MOVES THIS VOICE'S OWN SLOT (job #791). A LEGO he has recorded now
  // stays on his list as recorded, with Again on it; a fill-only link would file
  // the new take and leave the slot on the old one, so Again would change nothing
  // the learner hears. A slot held by anybody else's clip is still never moved,
  // and the update is conditional on the slot still holding what was read.
  const heldVoice = fillOnly ? new Map() : await clipFactsThroughTake(db, sameText.map((r) => r[col]), audioVoicesById)
  // ...and a slot whose clip carries a re-queue grant for this reader, fill-only or not (cs #896·AK).
  const granted = await clipsGrantedTo(db, sameText.map((r) => r[col]), recordist)
  const copies = sameText.filter((r) => !r[col] || granted.has(r[col]) || (!fillOnly && recordist.spellings.includes(heldVoice.get(r[col]))))
  for (const row of copies) {
    let upd = db.from('course_legos').update({ [col]: audioId }).eq('id', row.id)
    upd = row[col] ? upd.eq(col, row[col]) : upd.is(col, null)
    const { data, error: upErr } = await upd.select('id, course_code')
    if (upErr) { logger.error(`[Recordist] lego link failed for ${row.id}: ${upErr.message}`); continue }
    for (const r of data || []) out.linked.push({ legoRowId: r.id, courseCode: r.course_code })
  }
  if (out.linked.length) invalidateLanguageQueueCache(recordist.language)
  return out
}

/**
 * Every clip of this reader's own voice whose want carries a re-queue grant for them (cs #445). Small:
 * a grant is a deliberate act, so the read is language + voice + want-present, never the whole library.
 */
async function phraseGrantedClips(db, recordist) {
  const { data, error } = await db.from('course_audio').select('id, rerecord_wanted')
    .eq('language', recordist.language).in('voice_id', recordist.spellings)
    .not('rerecord_wanted', 'is', null).limit(10000)
  if (error) throw new Error(`re-queue grant read failed: ${error.message}`)
  return new Set((data || []).filter((r) => {
    const g = requeueGrant(r.rerecord_wanted)
    return !!g && recordist.spellings.includes(g.voiceId)
  }).map((r) => r.id))
}

/** The clip ids among `ids` whose want carries a re-queue grant (requeueGrant) for this reader. */
async function clipsGrantedTo(db, ids, recordist) {
  const want = [...new Set((ids || []).filter(Boolean).map(String))]
  if (!want.length) return new Set()
  const { data, error } = await db.from('course_audio').select('id, rerecord_wanted')
    .in('id', want).not('rerecord_wanted', 'is', null)
  if (error) throw new Error(`re-queue grant read failed: ${error.message}`)
  return new Set((data || []).filter((r) => {
    const g = requeueGrant(r.rerecord_wanted)
    return !!g && recordist.spellings.includes(g.voiceId)
  }).map((r) => r.id))
}

// Every target slot a granted clip can be serving from. A seed/LEGO/phrase take never
// touches pod lines (fillSameWordsSlots) or other phrase rows, so a pod-1 line or a practice
// phrase still pointing at the old clip must KEEP its grant -- archiving it would leave that
// line playing the faulty take under an archived voice, off the reader's list (review dd7634f9).
const GRANT_SLOT_TABLES = [
  ['course_seeds', ['target1_audio_id', 'target2_audio_id']],
  ['course_legos', ['target1_audio_id', 'target2_audio_id']],
  ['course_practice_phrases', ['target1_audio_id', 'target2_audio_id']],
  ['listening_pod_sentences', ['target_audio_id']],
]

/**
 * RETIRE A SEED / LEGO RE-QUEUE GRANT once the reader's new take has landed (cs #896·AK, Kai
 * 23 Nov: "just delete them and add the phrases back to Dan's queue" -- delete meaning the bad
 * take serves until the new one exists, then is archived, never destroyed).
 *
 * Run after the take is stored and linked. For every clip of this voice and these words whose
 * want grants a re-queue to this reader:
 *   - the take IS that clip (the script-take seam swapped it in place; course_audio_revisions
 *     keeps the old object): the grant is cleared, and that is all -- every slot already plays it;
 *   - the take is another clip and NO target slot (seed, LEGO, phrase, pod line) points at the old one: the
 *     old clip is archived as Re-record all archives (recordist-rerecord-all.cjs: voice_id tagged
 *     'human_archived-<id>-<voice>', row and bytes kept) and its grant cleared;
 *   - a slot still points at it: the grant STAYS, so the line stays on the list. Never forced.
 * Never fails the take: an error is logged and the grants are left in place.
 */
async function retireRequeueGrants({ db, recordist, text, audioId, logger = console }) {
  const out = { cleared: [], archived: [], kept: [] }
  const keys = audioKeyCandidates(String(text || '').trim())
  if (!audioId || !keys.length) return out
  try {
    const { data: clips, error } = await db.from('course_audio')
      .select('id, voice_id, rerecord_wanted')
      .eq('language', recordist.language)
      .in('voice_id', recordist.spellings)
      .in('text_normalized', keys)
      .not('rerecord_wanted', 'is', null)
    if (error) throw new Error(`grant lookup failed: ${error.message}`)
    const mine = (clips || []).filter((c) => { const g = requeueGrant(c.rerecord_wanted); return !!g && recordist.spellings.includes(g.voiceId) })
    if (!mine.length) return out
    const others = mine.filter((c) => c.id !== audioId).map((c) => c.id)
    const stillHeld = new Set()
    for (const [table, cols] of GRANT_SLOT_TABLES) {
      for (const col of cols) {
        if (!others.length) continue
        const { data, error: refErr } = await db.from(table).select(col).in(col, others)
        if (refErr) throw new Error(`${table}.${col} read failed: ${refErr.message}`)
        for (const r of data || []) stillHeld.add(r[col])
      }
    }
    for (const c of mine) {
      if (c.id !== audioId && stillHeld.has(c.id)) { out.kept.push(c.id); continue }
      const set = { rerecord_wanted: null }
      if (c.id !== audioId) set.voice_id = `human_archived-${String(c.id).slice(0, 8)}-${c.voice_id}`
      const { error: upErr } = await db.from('course_audio').update(set).eq('id', c.id).eq('voice_id', c.voice_id)
      if (upErr) { logger.error(`[Recordist] re-queue grant on ${c.id} not retired: ${upErr.message}`); out.kept.push(c.id); continue }
      if (c.id === audioId) out.cleared.push(c.id); else out.archived.push(c.id)
    }
  } catch (err) {
    logger.error(`[Recordist] re-queue grant retirement failed (take is stored; grants kept): ${err.message}`)
  }
  if (out.cleared.length || out.archived.length) {
    invalidateLanguageQueueCache(recordist.language)
    logger.log(`[Recordist] re-queue grants retired for ${recordist.voiceId}: ${out.cleared.length} swapped in place, ${out.archived.length} archived, ${out.kept.length} kept`)
  }
  return out
}

/**
 * `keep` is the propagation's failure list, and it is what makes retirement
 * CONDITIONAL: a want is retired only on a line the take actually reached.
 *   keep.sentenceIds   — pod lines whose target want must stay (un-propagated
 *                        duplicates); their marks are the only record that the
 *                        take never landed there.
 *   keep.courseCodes   — courses whose clip-level wants must stay, for the same
 *                        reason: the clip row in that course was never swapped.
 *   keep.allDuplicates — propagation as a whole blew up before it could say
 *                        which copies it reached, so ONLY the source line (and
 *                        its own course's clip row, via sourceCourseCode) is retired.
 */
async function clearRerecordWants({ db, recordist, text, sentenceId = null, keep = null, sourceCourseCode = null, logger = console }) {
  const keepSentenceIds = new Set((keep && keep.sentenceIds) || [])
  const keepCourseCodes = new Set((keep && keep.courseCodes) || [])
  const keepAllDuplicates = !!(keep && keep.allDuplicates)
  const keys = audioKeyCandidates(String(text || '').trim())
  // keptSentences is COUNTED FROM WHAT WAS ACTUALLY HELD: a marked copy of
  // this line, cast to this voice, that `keep` told us not to retire. The
  // route reports it as wantsKept; deriving that from the propagation failure
  // list instead reported 0 on a wholesale failure that kept every mark (#595).
  const cleared = { clips: 0, sentences: 0, keptClips: 0, keptSentences: 0 }
  if (!keys.length) return cleared

  // 1. The clip flag, for every course of this language and every spelling of
  //    this voice — the widened read, narrow write rule.
  const { data: clips, error: clipErr } = await db
    .from('course_audio')
    .select('id, course_code')
    .eq('language', recordist.language)
    .in('voice_id', recordist.spellings)
    .in('text_normalized', keys)
    .not('rerecord_wanted', 'is', null)
  if (clipErr) {
    // Same "unknown, never a fabricated 0" rule as the pods read below: this
    // read failing tells us nothing about how many clip marks were held.
    logger.error(`[Recordist] want lookup failed, clip marks kept but keptClips is unknown: ${clipErr.message}`)
    cleared.keptClips = null
  } else if (clips && clips.length) {
    const retire = clips.filter((c) => {
      if (keepCourseCodes.has(c.course_code)) return false
      if (keepAllDuplicates && sourceCourseCode && c.course_code !== sourceCourseCode) return false
      return true
    })
    if (retire.length) {
      const { error } = await db
        .from('course_audio')
        .update({ rerecord_wanted: null })
        .in('id', retire.map((c) => c.id))
      if (error) logger.error(`[Recordist] clip want clear failed: ${error.message}`)
      else cleared.clips = retire.length
    }
    cleared.keptClips = clips.length - retire.length
  }

  // 2. The pod line's own flag, on every copy of this line THIS VOICE fills --
  //    the same (language, voice, text) key as propagateTakeToDuplicates, so a
  //    want on a copy cast to another voice of the same gender stays open for
  //    that voice. Only the 'target' key is dropped: a want on the known track
  //    belongs to the known-language (English) queue cast under __explainer__
  //    and is not this recordist's to retire.
  const courses = await coursesForLanguage(db, recordist.language)
  const byCourse = new Map(courses.map((c) => [c.course_code, c]))
  const { data: pods, error: podsErr } = await db
    .from('listening_pods').select('id, course_code').in('course_code', courses.map((c) => c.course_code))
  if (podsErr) {
    // A failed read here is not "no pods" -- it is "we cannot tell which
    // sentence marks were held". Left silent, it read as podById.size===0,
    // which is indistinguishable from a course with no pods at all, so
    // keptSentences reported 0 on a wholesale read failure exactly as the
    // clip-side keptClips could (Astra cold-check finding, 2026-09-16).
    // UNKNOWN, never a fabricated 0: the marks themselves are untouched
    // either way (nothing below runs when podById is empty).
    logger.error(`[Recordist] pod list read failed, sentence marks kept but keptSentences is unknown: ${podsErr.message}`)
    cleared.keptSentences = null
  }
  const podById = new Map((pods || []).map((p) => [p.id, p]))
  if (podById.size) {
    const normalized = new Set(keys)
    const register = await voiceRegister(db, recordist.language)
    const sentences = await fetchAllSentences(db, [...podById.keys()])
    const mine = sentences.filter((s) => {
      if (!s.rerecord_wanted || !s.rerecord_wanted.target) return false
      if (s.id !== sentenceId && !audioKeyCandidates((s.target_text || '').trim()).some((k) => normalized.has(k))) return false
      const course = byCourse.get((podById.get(s.pod_id) || {}).course_code)
      if (!course) return false
      const entry = castEntryFor(course.voice_config && course.voice_config.podCast, s.speaker, s.pod_id)
      const owner = lineVoiceId(entry, register, courseDialect(course))
      return !!owner && recordist.spellings.includes(owner)
    })
    const held = (s) => s.id !== sentenceId && (keepSentenceIds.has(s.id) || keepAllDuplicates)
    const hits = mine.filter((s) => !held(s))
    cleared.keptSentences = mine.length - hits.length
    for (const s of hits) {
      const { target: _retired, ...rest } = s.rerecord_wanted
      const next = Object.keys(rest).length ? rest : null
      const { error } = await db
        .from('listening_pod_sentences').update({ rerecord_wanted: next }).eq('id', s.id)
      if (error) logger.error(`[Recordist] line want clear failed for ${s.id}: ${error.message}`)
      else cleared.sentences += 1
    }
  }

  if (cleared.clips || cleared.sentences) {
    invalidateLanguageQueueCache(recordist.language)
    logger.log(`[Recordist] retired re-record wants: ${cleared.clips} clip(s), ${cleared.sentences} line(s)`)
  }
  return cleared
}

module.exports = {
  requeueGrant,
  applyVoiceoverGrants,
  // Exported for the wire-shape test (recordist-queue-scene-wire.test.cjs).
  finishQueue,
  peekPhrasePlan,
  // The Introductions card's reads (job #587).
  fetchIntroSentenceInputs,
  invalidateIntroSentenceInputs,
  assignedLanguages,
  voiceTakes,
  clearRerecordWants,
  retireRequeueGrants,
  isTestFixtureCourse,
  takeGLineId,
  parseTakeGLineId,
  takeGChunks,
  takeGChunksDetail,
  alignChunksToSentence,
  takeGBare,
  TAKEG_SEAM,

  quarryLineId,
  parseQuarryLineId,
  targetRerecordWanted,
  languageName,
  loadPolicies,
  loadAliasMap,
  coursesForLanguage,
  resolveRecordist,
  seedBucketFor,
  voicesForEmail,
  recordedSpellings,
  castEntryFor,
  buildLanguageLines,
  invalidateLanguageQueueCache,
  linkSeedTake,
  // LEGO lines (job #366).
  LEGO_QUEUE_COURSES,
  isLegoQueueCourse,
  legoLineId,
  parseLegoLineId,
  linkLegoTake,
  // One take, every slot of the same spoken words (job #198).
  linkSeedSlotsByWords,
  linkLegoSlotsByWords,
  linkPhraseSlotsByWords,
  fillSameWordsSlots,
  sameWordsGaps,
  legoClipSaysText,
  seedCastEntry,
  castOnEntries,
  castOnKnownSideCourses,
  fetchPodEnglishInputs,
  fetchPodCastByCourse,
  linkPodEnglishSlotsByWords,
  replaceSyntheticPodEnglish,
  replaceSyntheticPodEnglishNow,
  cutPodEnglishSplits,
  cutPodEnglishSplitsNow,
  sweepPodEnglishAtBoot,
  fetchPodSwapInputs,
  applyPodTextSwaps,
  podTextSwapReport,
  policyVoicesForLanguage,
  isRecordableSeed,
  seedPosition,
  policyVoiceList,
  parseSeedLineId,
  seedLineId,
  SEED_LINE_PREFIX,
  buildQueue,
  warmLanguageQueues,
  buildCoverage,
  // Exported for the coverage-count test: this is the one definition of
  // "recorded" that Tom's admin page and a recordist's own screen share.
  takeTally,
  kindTally,
  recordedTextKeys,
  compareQueueLines,
  propagateTakeToDuplicates,
  tryCanonicalVoiceId,
  // The one propagation key, exported so a test can assert it directly.
  lineVoiceId,
  clipVoiceId,
  wantVoiceId,
  voiceTextKey,
  voiceRegister,
  linesForVoice,
  audioOriginsById,
  SYNTHETIC_MODES,
  // Practice phrases (job #619).
  invalidatePhrasePlan,
  afterCourseContentEdit,
  withPhraseBatch,
  buildPhrasePlan,
  getPhrasePlan,
  linkPhraseTake,
  phraseLineRecorded,
}
