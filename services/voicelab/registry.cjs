/**
 * VOICELAB REGISTRY — the per-LANGUAGE view of the estate's voices.
 *
 * Tom, 2026-08-28: "essentially we've got a single place to check configured
 * voices per language … each language needs 2 voices, 1 male and 1 female as
 * standard, with backups in case for whatever reason there's a problem …
 * human voices will also be configured here as well".
 *
 * ── WHY PER LANGUAGE, NOT PER COURSE ────────────────────────────────────────
 * A course inherits its voices from its language; the language is the unit the
 * casting decision is actually made in. There are ~70 target languages on live
 * courses and far more courses, so a per-course screen shows the same decision
 * many times and hides how many languages have nobody cast at all.
 *
 * ── EVERY ROW IS LIVE DATA ──────────────────────────────────────────────────
 * Languages come from `courses.target_lang` (what the estate actually teaches),
 * voices from the `voices` table, casting from `voice_language_roles`, and
 * Cartesia coverage from services/shared/tts-provider-policy.cjs — the same
 * module the production render path reads, so this screen cannot drift from
 * what a render will actually do. Nothing here is a hardcoded language list.
 *
 * ── THE THREE KINDS OF "NO VOICE", WHICH ARE NOT THE SAME PROBLEM ───────────
 * Collapsing them would make the screen lie, so each has its own status:
 *
 *   human    — the language is human-recorded ONLY (Welsh, Breton, PDC). Its
 *              empty synthetic slots are NOT a gap: a human recording wins
 *              wherever it exists, and its gaps are a recording worklist for
 *              its recordists. Rendering Welsh as a red "no Cartesia voice"
 *              would be the screen misreporting a deliberate ruling as a
 *              defect.
 *   uncast   — a synthetic provider COULD speak this language, but nobody has
 *              been cast into the slot. This is the estate's real live blocker
 *              and the thing this screen exists to surface.
 *   nocover  — Cartesia does not publish this language at all, so the ladder
 *              falls to Azure. Honest amber, not red: it is covered, just not
 *              by the default provider.
 *
 * ── THE THIRD KIND OF AUDIO: THE GUIDE VOICE ────────────────────────────────
 * Tom, 2026-08-29: the instructions and encouragements "are not linked to a
 * course per se - they are linked to every course with the same known language,
 * because these are messages to the learner". So beside the male/female PHRASE
 * slots each language carries a GUIDE slot, cast against the language as a
 * KNOWN language. Two facts about it that this module is careful with:
 *
 *   It NEVER touches completeness. `statusFor`, `filled` and `required` count
 *   the two primary phrase voices and nothing else — Tom's 2026-08-28 ruling,
 *   unchanged. Only twelve of the estate's sixty-eight languages are ever a
 *   known language, so letting an uncast guide count would turn the whole
 *   screen amber overnight and stop it saying anything.
 *
 *   It shows WHO SPEAKS TODAY beside the empty slot, read from the
 *   `voice_guide_in_use` view (a GROUP BY over course_audio). The estate has
 *   been doing the right thing by hand for a long time — one voice per known
 *   language already — so casting is confirming a fact, not making a choice
 *   from nothing.
 *
 * ── WHAT THIS MODULE WILL NEVER DO ──────────────────────────────────────────
 * It writes `voice_language_roles` and nothing else. It does not write
 * `course_audio`, `algorithm_config` or any course's `voice_config` — the Voice
 * Lab exports a config and a human applies it, which is the lab's standing rule
 * and survives this rework untouched.
 */

const { effectivePaceRatio, playbackSpeed, isHumanVoicedLanguage } = require('../shared/voice-pace.cjs')
const fs = require('fs')
const path = require('path')
const policy = require('../shared/tts-provider-policy.cjs')
const { isHumanVoiceLang } = require('../shared/human-voice-courses.cjs')
const { humanRecordedForLanguage, loadHumanRecordedRoles } = require('../shared/human-recorded-roles.cjs')
const { localesForVariety, orderForVariety } = require('../shared/variety-locales.cjs')
const { targetCastEntities, targetCastKey, knownCastKey, baseLanguageOfCastKey, isDialectCastKey, COURSE_CAST_FIELDS } = require('../shared/cast-language-key.cjs')
const consent = require('./consent.cjs')
const { tryCanonicalVoiceId, PROVIDER_ALIASES } = require('../shared/clip-identity.cjs')

/**
 * How many ranks are TRACKED (and shown) per (language, gender) slot — primary
 * plus however many backups the estate wants visible.
 *
 * THREE PER GENDER SINCE 2026-09-20 (Tom: "I think we should probably have a
 * space for up to 3 male/female voices - for the future of when PODS have more
 * voices - we may as well have those as optional"). Three is CAPACITY, not a
 * worklist: the two extra ranks are optional and quiet, and COMPLETE_RANKS
 * below is untouched, so a language with four empty extra slots reads exactly
 * as complete as it did with two. The `voice_language_roles` rank check allows
 * 0..5, so this needs no migration.
 */
const REQUIRED_RANKS = Number(process.env.VOICELAB_REQUIRED_RANKS || 3)

/**
 * The GUIDE slot keeps TWO ranks, deliberately, and does not follow the phrase
 * slots to three. A guide is one voice speaking instructions to a learner; the
 * pod cast is what wanted room for three, and multiplying guide backups would
 * add four empty rows per language for a decision nobody is making.
 */
const GUIDE_RANKS = Number(process.env.VOICELAB_GUIDE_RANKS || 2)

/**
 * How many of those ranks make a language COMPLETE.
 *
 * Tom's ruling, 2026-08-28, read as written: "each language needs 2 voices, 1
 * male and 1 female as standard, with backups in case for whatever reason
 * there is a problem." Two (one male, one female) is what makes a language
 * complete — rank 0, primary, per gender. Backups are insurance, not part of
 * completeness: a missing backup is a quieter flag (see `hasBackup` below),
 * never red, never counted toward "incomplete".
 */
const COMPLETE_RANKS = 1

/** The genders every language is expected to carry. Matches voices.gender. */
const GENDERS = Object.freeze(['m', 'f'])

/**
 * ── OUR OWN CLONES ARE ALWAYS FINDABLE (Tom's standing rule, 2026-09-20) ────
 *
 *   "our own clones should be always findable - prioritised above any other
 *    filter … at the moment I can't select Aran's voice as the guide"
 *
 * A voice this estate CLONED — Tom's, Aran's, any voice made with our own
 * Cartesia key — appears in every picker this screen draws, for every slot
 * including the guide, ahead of everything else, and is never removed by a
 * language filter, the 80-item cap, the registered/unregistered split or the
 * `voiceById` dedupe.
 *
 * WHY IT BROKE THE SECOND TIME. The 2026-08-29 fix put owned CATALOGUE voices
 * ahead of the cap, and that half still works. What it could not do was say
 * anything about a clone that ALSO has a `voices` row — and by 2026-09-20 all
 * four English clones did. Those rows came down the registered path, which
 * never carried the `owner` flag, so `owned` was undefined on every candidate
 * in the estate: nothing sorted them up, nothing badged them, and Aran's clone
 * sat at position 18 of 28 in the guide list under the plain name
 * `aran_english_003`. Ownership is therefore read from the catalogue ONCE and
 * stamped on every candidate, whichever path built it.
 *
 * THE ONE FILTER OWNERSHIP DOES NOT BEAT is `is_active`. Retiring a voice
 * (see the retire mode on DELETE /api/voicelab/voices/:voiceId) is how Tom
 * deletes a clone he no longer wants while its rendered clips keep playing —
 * so a retired clone must stay out of the pickers, or "delete" would not
 * delete anything he can see.
 */
function ownedCloneIds (catalogue) {
  const ids = new Set()
  for (const list of Object.values(catalogue || {})) {
    for (const v of list || []) if (v && v.owner) ids.add(`cartesia_${v.id}`)
  }
  return ids
}

/**
 * RETIRED VOICES STAY GONE, even the owned ones.
 *
 * Retiring a clone (DELETE /api/voicelab/voices/:voiceId?mode=retire) sets
 * `voices.is_active = false` and touches no audio — it is how Tom removes a
 * clone he no longer wants while its rendered clips keep playing exactly as
 * they are. The registered candidate list already drops an inactive row, but
 * an owned CLONE also exists in Cartesia's own catalogue, so without this it
 * would walk straight back into the picker as "this estate's Cartesia clone"
 * — and now at the TOP of the list, because owned sorts first. Retiring has to
 * beat ownership or it deletes nothing anybody can see.
 */
function dropRetired (candidates, voices) {
  const retired = new Set((voices || []).filter((v) => v.is_active === false).map((v) => v.voice_id))
  if (!retired.size) return candidates
  return candidates.filter((c) => !retired.has(c.voiceId))
}

/**
 * Stable: owned first, everything else in the order it was already in. Never
 * re-orders the rest, because the existing order is deliberate elsewhere
 * (in-use guide voices before stock, registered before catalogue).
 */
function ownedFirst (candidates) {
  const owned = candidates.filter((c) => c.owned)
  if (!owned.length) return candidates
  return [...owned, ...candidates.filter((c) => !c.owned)]
}

/** Human-readable rank names, so the UI never has to invent them. */
function rankName (rank) {
  if (rank === 0) return 'primary'
  if (rank === 1) return 'backup'
  return `backup ${rank}`
}

/**
 * Build the whole per-language view.
 *
 * @param {object} db   a Supabase client (services/supabase-client.cjs getClient())
 * @returns {Promise<{languages: object[], summary: object, notes: object}>}
 */
/**
 * The pace facts about a cast voice, for the screen.
 *
 * Tom, 2026-08-29: "maybe we have settings in the voice lab that should/could
 * be then read by the player?" This is that reading surface. `effective` is the
 * one number anything downstream should use — the measurement times the human's
 * nudge — and it is null, never 1.0, for a voice nobody has measured, because
 * "typical for its language" and "we have not looked" are different claims that
 * happen to share a digit.
 *
 * `easy` and `fast` are THE NUMBERS THE PLAYER WILL ACTUALLY USE on the target
 * language under the role+mode rule (Tom, 2026-08-29 — the belt ramp is
 * retired). They are shown rather than left to be derived, because a raw ratio
 * is not a thing anyone can judge by ear and a playback speed is.
 */
function paceOf (voice, language = null) {
  if (!voice) return null
  // A human-voiced language (Welsh) plays every clip at 1.0, never slowed (Tom, 2026-10-18):
  // the lab must show the number the player uses, not the flat 0.8/0.9 of everything else.
  const course = isHumanVoicedLanguage(language) ? 'cym_nv2_for_eng' : undefined
  const ratio = voice.natural_pace_ratio === null || voice.natural_pace_ratio === undefined
    ? null : Number(voice.natural_pace_ratio)
  const nudge = voice.natural_pace_nudge === null || voice.natural_pace_nudge === undefined
    ? null : Number(voice.natural_pace_nudge)
  const easy = playbackSpeed(voice, 'target', 'easy', course)
  const fast = playbackSpeed(voice, 'target', 'fast', course)
  return {
    ratio,
    nudge,
    effective: effectivePaceRatio(voice),
    // Target-language playback only: known and listening are 1.0 flat by the
    // rule, with no per-voice correction, so there is no number to show.
    easy: easy.speed,
    fast: fast.speed,
    easyClamped: easy.clamped,
    fastClamped: fast.clamped,
    cps: voice.natural_pace_cps === null || voice.natural_pace_cps === undefined ? null : Number(voice.natural_pace_cps),
    samples: voice.natural_pace_samples ?? null,
    measuredAt: voice.natural_pace_measured_at || null,
    nudgeNote: voice.natural_pace_nudge_note || null,
  }
}

/**
 * THE PER-LANGUAGE REFERENCE PACE — the thing every voice ratio is measured
 * against, and without which a ratio is a number nobody can check.
 *
 * Read from tools/voice/provider-pace-reference.json, the artifact
 * tools/voice/measure-provider-pace.cjs writes: the sentence every voice in
 * that language spoke, how long the reference read took, and how many voices
 * are behind it. Missing file = no reference shown, never a broken screen.
 */
function paceReference () {
  try {
    const file = path.join(__dirname, '..', '..', 'tools', 'voice', 'provider-pace-reference.json')
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return { languages: {} }
  }
}

async function build (db, opts = {}) {
  // Cartesia's live catalogue, keyed by two-letter code (params.cjs fetches it).
  // Merged in as UNREGISTERED candidates so a language with no Cartesia voice in
  // `voices` can still be cast from this screen — otherwise the estate's default
  // provider would be the one provider you could not choose. Casting one
  // registers it; see router.cjs.
  const catalogue = opts.cartesiaCatalogue || {}
  const [courses, voices, roles, guideInUse] = await Promise.all([
    all(db, 'courses', `${COURSE_CAST_FIELDS}, display_name, status, voice_config`),
    // The consent columns ride along on the SAME read as everything else: the
    // fact has to travel with the voice everywhere the voice appears (Tom,
    // 2026-08-31), and a second query for it is a second query that can be
    // forgotten on one of the three lists.
    all(db, 'voices', `voice_id, type, tts_engine, display_name, human_name, languages, gender, is_active, notes, natural_pace_ratio, natural_pace_cps, natural_pace_samples, natural_pace_measured_at, natural_pace_nudge, natural_pace_nudge_note, metadata_source, ${consent.COLUMNS.replace('type, metadata_source, ', '')}`),
    all(db, 'voice_language_roles', 'language, gender, rank, voice_id, notes, assigned_by, slot'),
    // Who ACTUALLY speaks the instructions today, per known language. About a
    // dozen rows: the GROUP BY is the view's, not this module's, because doing
    // it here would mean paging ~6,300 course_audio rows on every page load.
    // A view that has not been created yet must degrade to "unknown", never to
    // a broken screen — see allSoft.
    allSoft(db, 'voice_guide_in_use', 'known_lang, role, voice_id, clips, courses'),
  ])

  // ── WHICH SLOTS HOLD REAL RECORDINGS (Tom's ruling, 2026-08-31) ───────────
  // Tens of rows, grouped by the view rather than here for the same reason
  // voice_guide_in_use is: paging 42,388 human clips on every page load to
  // count them would be absurd. Read SOFTLY — with no view the policy and
  // stored-config halves of the signal still stand, so Welsh is still labelled.
  const humanRows = await loadHumanRecordedRoles(db)

  const voiceById = new Map(voices.map((v) => [v.voice_id, v]))

  // ── GROUPED BY CAST ENTITY, NOT BY BASE LANGUAGE ──────────────────────────
  // Tom, 2026-08-31: "dialects are different LANGUAGES in this product —
  // different text and different voices". So Austrian German is its own row
  // with its own slots, not a fold of the German one, and a cast made here
  // reaches exactly the courses that entity teaches. The key comes from
  // services/shared/cast-language-key.cjs — the same module the render path
  // resolves with, so this screen cannot offer a row nothing reads.
  //
  // This used to group on `courses.target_lang`, which carries the BASE tag for
  // every regional course, so deu_at_for_eng and deu_for_eng shared one set of
  // slots and there was no way to say anything different about them.
  const entities = targetCastEntities(courses)
  const byLang = new Map([...entities.entries()].map(([key, e]) => [key, e.courses]))

  const rolesByLang = new Map()
  for (const r of roles) {
    if (!rolesByLang.has(r.language)) rolesByLang.set(r.language, [])
    rolesByLang.get(r.language).push(r)
  }

  // ── LANGUAGES NOBODY TEACHES BUT SOMEBODY LEARNS FROM ─────────────────────
  // Six of the estate's twenty-five known languages (aze, guj, pan, sin, tam,
  // urd) are the known side of a course and the target side of none, so they
  // had no row on this screen at all — and therefore no way to cast the guide
  // voice their learners already hear. sin and tam have real instruction clips
  // today. They get a row with zero teaching courses and the status
  // 'knownonly', which is deliberately NOT a gap: nothing teaches them, so
  // asking for a male and a female phrase voice would be the screen inventing a
  // worklist. Every other language's status is untouched by this.
  //
  // Keyed on the KNOWN CAST KEY, not on `known_lang` — the same reason the
  // target side is. `courses.known_dialect` (2026-08-31) states which Welsh the
  // nine *_for_cym courses are taught FROM, and the resolver keys their known
  // and guide roles on 'cym_north' as a result. Grouping this screen on 'cym'
  // would offer a guide slot that reaches none of them.
  for (const c of courses) {
    const k = knownCastKey(c) || ''
    if (k && !byLang.has(k)) byLang.set(k, [])
  }

  // How many courses use each entity as their KNOWN language. This is what
  // makes a guide slot make sense on the row of a language nobody teaches from:
  // twelve languages carry a real number here and fifty-six carry zero.
  const knownCounts = new Map()
  for (const c of courses) {
    const k = knownCastKey(c) || ''
    if (!k) continue
    knownCounts.set(k, (knownCounts.get(k) || 0) + 1)
  }

  // The measured in-use guide voices, biggest first.
  //
  // Keyed on the BASE known language, deliberately, because that is what the
  // `voice_guide_in_use` view actually measures: it counts clips by
  // `courses.known_lang`, which carries the base tag and cannot distinguish one
  // Welsh from another. Reading it as if it were a cast key would silently
  // report zero in-use guides for every known-side dialect row. A MEASUREMENT
  // is asked of the base; a DECISION is asked of the entity — the same split
  // the target side already makes for provider coverage.
  const inUseByLang = new Map()
  for (const g of guideInUse) {
    const k = String(g.known_lang || '').trim()
    if (!k) continue
    if (!inUseByLang.has(k)) inUseByLang.set(k, [])
    inUseByLang.get(k).push(g)
  }

  const reference = paceReference()
  // Read ONCE from the catalogue and carried onto every candidate, registered
  // or not — see ownedCloneIds above.
  const ownedIds = ownedCloneIds(catalogue)

  const languages = [...byLang.entries()]
    .map(([code, langCourses]) => describeLanguage({
      code,
      // Everything a PROVIDER knows is asked of the base language: which voices
      // declare it, whether Cartesia covers it, whether it is human-voiced,
      // what pace it reads at. A dialect is its own language for WHO speaks it,
      // and the same language for WHAT can speak it — asking Cartesia about
      // 'deu_at' would answer "no coverage" about a language with plenty.
      baseCode: baseLanguageOfCastKey(code),
      dialectOf: isDialectCastKey(code) ? baseLanguageOfCastKey(code) : null,
      castKeySource: (entities.get(code) || {}).source || null,
      paceReference: (reference.languages || {})[baseLanguageOfCastKey(code)] || null,
      langCourses,
      roles: rolesByLang.get(code) || [],
      voiceById,
      voices,
      catalogue,
      ownedIds,
      knownCourses: knownCounts.get(code) || 0,
      guideInUse: inUseByLang.get(baseLanguageOfCastKey(code)) || [],
      courses,
      humanRows,
    }))
    .sort((a, b) => {
      // LIVE COURSES FIRST, THEN COURSE COUNT, THEN THE LANGUAGE'S NAME.
      //
      // Tom's ruling, 2026-08-29, looking at the live page: "the order of
      // languages is weird on the main page - doesn't seem to follow any
      // discernible logic". Two things were wrong with the old order. It sorted
      // by STATUS first (worst first), which is a defensible order but not the
      // one he wants to read; and its final tiebreak was the three-letter CODE,
      // which is not a sort key he can see, so the tail of the list read as
      // noise. The status chips, colours and filters are untouched — a gap
      // still reads as a gap — but the ROW ORDER is his, not the status's.
      //
      // The name leg cannot be done here: the estate's one code-to-name lookup
      // (src/utils/languageNames.js) is a front-end module that fetches a CSV
      // asynchronously, and dragging it server-side to sort a list would be a
      // second answer to a question that already has one. So this emits the
      // first two legs plus a stable code tiebreak, and the final ordering by
      // NAME happens in LanguagesPanel.vue's `rows`, where the lookup already
      // lives and is already used for search.
      const live = (l) => (l.released > 0 ? 0 : 1)
      return live(a) - live(b) || b.courses - a.courses || a.code.localeCompare(b.code)
    })

  return { languages, summary: summarise(languages), notes: notes() }
}

/**
 * ── WHAT A COURSE ACTUALLY HAS, AS OPPOSED TO WHAT A RENDER WOULD PICK ──────
 *
 * `defaultProvider` above answers "what would a NEW render choose?", asked of
 * the policy. That is a real question and a useful one, but it is NOT what the
 * estate is running on: it answers 'azure' for every language, which hid the 29
 * courses that are on xAI today — the exact fact this screen exists to surface
 * while xAI is being deprecated (Tom, 2026-08-29).
 *
 * The stored answer lives in `courses.voice_config.voices.<role>.provider`,
 * one object per role (known / target1 / target2 / presentation, and a course
 * may carry others).
 *
 * THE TRAP: `voice_config` ALSO carries a top-level `providers` block —
 * {"xai":{"enabled":true},"azure":{"enabled":true},"elevenlabs":{…}} — which is
 * boilerplate copied into nearly every course and says nothing about what the
 * course uses. Read it and every course looks like an xAI course. It is
 * deliberately never read here; only the per-role objects are.
 *
 * Resolution order, and it never guesses into azure:
 *   1. the role's own explicit `provider` key, through the estate's existing
 *      PROVIDER_ALIASES table;
 *   2. failing that, the SHAPE of the voice id, through the estate's existing
 *      `canonicalVoiceId` — which already knows that `en-GB-SoniaNeural` is
 *      Azure and that the bare names `eve, leo, ara, sal, rex, gfzdpspr5fdp,
 *      bedd6226` are xAI;
 *   3. a role with neither a provider nor a voice id is `unset`, and anything
 *      else that will not resolve is `unknown`. Both are rendered as themselves.
 * There is no third answer to "which provider is this id?" invented here —
 * two answers to one question is how a screen starts lying about the system it
 * describes.
 */
function providerOfRole (role) {
  if (!role || typeof role !== 'object') return null
  const declared = String(role.provider || '').trim().toLowerCase()
  if (declared && PROVIDER_ALIASES[declared]) return PROVIDER_ALIASES[declared]
  const id = role.voiceId || role.voice_id
  if (!id) return declared ? 'unknown' : 'unset'
  const canon = tryCanonicalVoiceId(id)
  if (canon) return canon.split('_')[0]
  return 'unknown'
}

/**
 * Per-language tally of the providers the language's COURSES actually store.
 *
 * Courses are the headline number — "4 courses on xAI" is what a person acts
 * on; role slots are the detail underneath. A course counts once per distinct
 * provider it carries, so a course that mixes Azure and xAI appears in both.
 * xAI sorts first wherever it is present: it is the thing the screen is for.
 */
function providersInUse (langCourses) {
  const byProvider = new Map()
  let configured = 0
  for (const c of langCourses) {
    const voices = c.voice_config && c.voice_config.voices
    if (!voices || typeof voices !== 'object' || !Object.keys(voices).length) continue
    let any = false
    const seen = new Set()
    for (const role of Object.values(voices)) {
      const p = providerOfRole(role)
      if (!p) continue
      any = true
      if (!byProvider.has(p)) byProvider.set(p, { provider: p, courses: 0, roles: 0 })
      byProvider.get(p).roles += 1
      seen.add(p)
    }
    for (const p of seen) byProvider.get(p).courses += 1
    if (any) configured += 1
  }
  const list = [...byProvider.values()].sort((a, b) => {
    if (a.provider === 'xai') return -1
    if (b.provider === 'xai') return 1
    return b.courses - a.courses || a.provider.localeCompare(b.provider)
  })
  const xai = byProvider.get('xai')
  return {
    providersInUse: list,
    xaiCourses: xai ? xai.courses : 0,
    xaiRoles: xai ? xai.roles : 0,
    configuredCourses: configured,
    unconfiguredCourses: langCourses.length - configured,
  }
}

/**
 * The name a DIALECT row is shown under, taken from the courses themselves.
 *
 * Every regional course already carries a display_name that names the dialect
 * in plain English — "Austrian German for English Speakers", "Mexican Spanish
 * for English Speakers", "North Welsh for English Speakers" — so the label is
 * READ rather than assembled from a table of region codes that would have to be
 * invented and then maintained. Cut at " for ", because the part after it names
 * the known side, which is a fact about the course and not about the dialect.
 *
 * Deterministic: the most common label across the entity's courses, ties broken
 * alphabetically. Null when nothing usable is stated, and the UI falls back to
 * the ordinary language name.
 */
function dialectLabel (langCourses) {
  const counts = new Map()
  for (const c of langCourses || []) {
    const raw = String(c.display_name || '').trim()
    if (!raw) continue
    const cut = raw.split(/\s+for\s+/i)[0].trim()
    if (!cut) continue
    counts.set(cut, (counts.get(cut) || 0) + 1)
  }
  if (!counts.size) return null
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
}

/** One language's row. */
function describeLanguage ({ code, baseCode = null, dialectOf = null, castKeySource = null, langCourses, roles, voiceById, voices, catalogue = {}, ownedIds = null, knownCourses = 0, guideInUse = [], paceReference = null, courses = [], humanRows = [] }) {
  // `code` is the CAST key — what a slot is written against. `base` is the
  // language a provider knows about. For a non-dialect row they are the same
  // string, so every question below is unchanged for the 60-odd plain rows.
  const base = baseCode || code
  // A caller that did not compute the owned set gets it derived here, so no
  // path through this module can silently lose ownership.
  const owned = ownedIds || ownedCloneIds(catalogue)
  const human = isHumanVoiceLang(base)
  const cartesiaCovers = policy.cartesiaCoversLanguage(base)
  // Asked once, here, so the row's provider, cause and reason cannot disagree.
  const defaultRender = providerDefaultFor(base)
  // No course teaches this language; it only ever appears on the known side.
  // Its phrase slots are not a gap, and `statusFor` is told so.
  const knownOnly = langCourses.length === 0
  const inUse = providersInUse(langCourses)

  // A row with no `slot` is a PHRASE row: the column arrived on 2026-08-29 with
  // a 'phrase' default, and reading a missing value as anything else would let
  // an old row silently become a guide.
  const isGuide = (r) => r.slot === 'guide'
  // ONLY phrase rows are phrase rows. This used to be "everything that is not
  // a guide", which silently read a `presentation` row (Tom, 2026-09-10) and,
  // from 2026-09-23, a `known` row as a phrase slot — the eng/f/rank0 tile
  // would have shown Charlotte (the known-side voice) in Gemma's place.
  const phraseRoles = roles.filter((r) => (r.slot || 'phrase') === 'phrase')
  const guideRoles = roles.filter(isGuide)
  // The KNOWN slot: the phrase voice this language uses when it is a course's
  // KNOWN side. Read by services/shared/language-voice-cast.cjs for the
  // `known` role ahead of the phrase slot; empty means "same as phrase".
  // (Deborah + Kai, 2026-09-23 12:30Z, cast Charlotte here and Gemma in the
  // phrase slot; Kai's 14:16Z ruling the same day made English Charlotte
  // EVERYWHERE, so for eng/f both rows now say Charlotte — job #863.)
  const knownRoles = roles.filter((r) => r.slot === 'known')

  const slots = {}
  for (const g of GENDERS) {
    slots[g] = []
    for (let rank = 0; rank < REQUIRED_RANKS; rank += 1) {
      const role = phraseRoles.find((r) => r.gender === g && r.rank === rank)
      const voice = role ? voiceById.get(role.voice_id) : null
      slots[g].push({
        rank,
        rankName: rankName(rank),
        filled: Boolean(voice),
        // A cast slot whose voice row has since been deactivated is reported as
        // cast-but-broken rather than silently counted as filled.
        active: voice ? voice.is_active !== false : null,
        voiceId: role ? role.voice_id : null,
        voiceName: voice ? (voice.display_name || voice.human_name || voice.voice_id) : null,
        kind: voice ? voiceKind(voice) : null,
        engine: voice ? (voice.tts_engine || null) : null,
        pace: paceOf(voice, code),
        // Consent travels onto the CAST slot too, not only onto the candidate
        // list. A voice that reaches learners is exactly where the question
        // "who authorised this?" has to be answerable at a glance.
        consent: voice ? consent.describe(voice) : null,
        notes: role ? role.notes : null,
        assignedBy: role ? role.assigned_by : null,
        ...(role ? catalogueFactsById(role.voice_id, catalogue) : {}),
      })
    }
  }

  // Completeness counts PRIMARY slots only (rank < COMPLETE_RANKS) — Tom's
  // ruling: two working voices, one male one female, is complete, full stop.
  const filled = GENDERS.flatMap((g) => slots[g].slice(0, COMPLETE_RANKS)).filter((s) => s.filled && s.active !== false).length
  const required = GENDERS.length * COMPLETE_RANKS

  // Backup insurance is tracked separately and never affects `status`. A
  // gender is "backed up" if any of its ranks beyond the primary is filled and
  // active. Reported per-language so the view can show a quiet "no fallback"
  // flag without ever turning a complete language red.
  const backedUpGenders = GENDERS.filter((g) => slots[g].slice(COMPLETE_RANKS).some((s) => s.filled && s.active !== false))
  const hasFullBackup = backedUpGenders.length === GENDERS.length

  // ── THE KNOWN SLOT ────────────────────────────────────────────────────────
  // Gendered like the phrase slots, primary rank only, and NEVER part of
  // completeness: an empty known slot means the phrase voice prompts too.
  const knownSlots = {}
  for (const g of GENDERS) {
    const role = knownRoles.find((r) => r.gender === g && r.rank === 0)
    const voice = role ? voiceById.get(role.voice_id) : null
    knownSlots[g] = {
      rank: 0,
      filled: Boolean(voice),
      active: voice ? voice.is_active !== false : null,
      voiceId: role ? role.voice_id : null,
      voiceName: voice ? (voice.display_name || voice.human_name || voice.voice_id) : null,
      engine: voice ? (voice.tts_engine || null) : null,
      notes: role ? role.notes : null,
      assignedBy: role ? role.assigned_by : null,
    }
  }

  // ── THE GUIDE SLOT ────────────────────────────────────────────────────────
  // One voice per language, not a pair: ranks only, no gender axis. `gender` on
  // a guide row records the voice's own gender and is passed through untouched
  // so the writer can round-trip it; nothing reads it to make a decision.
  const guideSlots = []
  for (let rank = 0; rank < GUIDE_RANKS; rank += 1) {
    const role = guideRoles.find((r) => r.rank === rank)
    const voice = role ? voiceById.get(role.voice_id) : null
    guideSlots.push({
      rank,
      rankName: rankName(rank),
      filled: Boolean(voice),
      active: voice ? voice.is_active !== false : null,
      voiceId: role ? role.voice_id : null,
      voiceName: voice ? (voice.display_name || voice.human_name || voice.voice_id) : null,
      kind: voice ? voiceKind(voice) : null,
      engine: voice ? (voice.tts_engine || null) : null,
      gender: role ? role.gender : null,
      pace: paceOf(voice, code),
      consent: voice ? consent.describe(voice) : null,
      notes: role ? role.notes : null,
      assignedBy: role ? role.assigned_by : null,
    })
  }

  // ── THE HUMAN RECORDINGS THIS LANGUAGE'S CAST WOULD REACH ────────────────
  // Named per SLOT, because a phrase cast and a guide cast reach different
  // courses and different roles. This is what the screen must be able to say
  // BEFORE the tap — "Welsh has 3 human-recorded courses" is a label, not an
  // error message after the fact (Tom, 2026-08-31).
  const humanPhrase = humanRecordedForLanguage({ language: code, slot: 'phrase', courses, humanRows })
  const humanGuide = humanRecordedForLanguage({ language: code, slot: 'guide', courses, humanRows })
  // Every course a PHRASE cast on this language would touch at all — the
  // denominator that decides whether a cast is partly refused or wholly
  // pointless. `known` slots on courses taught FROM this language count too.
  // Cast keys on both sides, not raw language tags: a 'deu' cast does not reach
  // deu_at_for_eng and a 'cym' cast does not reach the *_for_cym courses, so
  // counting them here would overstate the reach of both.
  const phraseReach = courses.filter((c) => targetCastKey(c) === code || knownCastKey(c) === code).length

  return {
    code,
    // The base language this row's voices are drawn from. Equal to `code` for a
    // plain language; 'deu' on the 'deu_at' row.
    baseCode: base,
    // Non-null ONLY on a dialect entity: the parent it is NOT cast with. The UI
    // shows this so a dialect row cannot be mistaken for a duplicate.
    dialectOf,
    // Which column stated the dialect — 'voice_pool_key' or 'dialect'.
    castKeySource,
    // The dialect's own name, read from its courses. Null on a plain row, where
    // the UI's ordinary code-to-name lookup already has the answer.
    dialectName: dialectOf ? dialectLabel(langCourses) : null,
    regionLocales: dialectOf ? localesForVariety(code) : [],
    courses: langCourses.length,
    released: langCourses.filter((c) => c.status === 'released').length,
    // The pace every voice in this language is compared against, and the exact
    // sentence it was measured on. Null for a language nobody has measured.
    paceReference,
    human,
    // The MEASURED human signal, per slot: which courses a cast here would not
    // speak over, and why. `blocked` means every course this cast could reach
    // is human-recorded, so the cast is refused outright rather than written as
    // a decision nothing can act on.
    humanRecorded: {
      phrase: humanPhrase,
      guide: humanGuide,
      phraseReach,
      blocked: phraseReach > 0 && humanPhrase.total >= phraseReach,
    },
    cartesiaCovers,
    // The provider a NEW render would actually use, asked of the same module
    // production asks, so this cannot claim something the render path denies.
    // This is a HYPOTHETICAL, and the UI labels it as one ("If re-rendered").
    // The CAUSE rides with it: "azure" alone reads as an estate policy, when
    // what it actually reports is an unfilled Cartesia cast.
    defaultProvider: defaultRender.provider,
    defaultProviderCause: defaultRender.cause,
    defaultProviderReason: defaultRender.reason,
    defaultProviderRung: defaultRender.rung,
    // What the language's courses actually have stored, right now. The fact
    // the "If re-rendered" column cannot tell you.
    ...inUse,
    slots,
    filled,
    required,
    hasFullBackup,
    backedUpGenders,
    // DELIBERATELY computed from the PHRASE slots alone. An uncast guide is an
    // empty slot on the row, never a status regression — only twelve languages
    // are ever a known language, and letting the guide count would turn 68 rows
    // amber and stop the screen saying anything (Tom's completeness ruling,
    // 2026-08-28, survives this change untouched).
    knownOnly,
    status: statusFor({ human, cartesiaCovers, filled, required, knownOnly }),
    // ── The guide voice, cast against this language as a KNOWN language ─────
    // `knownCourses` is what makes the slot legible on the row of a language
    // nobody teaches from: 0 means nobody hears instructions in it.
    knownCourses,
    known: {
      slots: knownSlots,
      cast: GENDERS.some((g) => knownSlots[g].filled && knownSlots[g].active !== false),
    },
    guide: {
      slots: guideSlots,
      cast: guideSlots.some((s) => s.filled && s.active !== false),
      // What the estate's existing clips actually use, measured, biggest first.
      // "eng is currently Aran, uncast" is the whole point: casting confirms a
      // fact rather than inventing one.
      inUse: guideVoicesInUse(guideInUse, voiceById),
      // Any active castable voice that declares this language. NOT filtered by
      // gender — a guide is one voice, and the male/female split is a property
      // of the phrase slots only.
      candidates: guideCandidates({ code: base, voices, guideRoles, voiceById, inUse: guideInUse, catalogue, ownedIds: owned }),
    },
    // Voices that CAN speak this language and are not yet cast — the candidate
    // list, so casting is a click rather than a search.
    //
    // ONE ROW PER VOICE. A voice cloned from this page is in BOTH sources: the
    // `voices` row the clone route writes, and Cartesia's own owner catalogue.
    // Before the dedupe below, every clone made here appeared twice in its own
    // language — once registered, once as "this estate's Cartesia clone", same
    // id — which reads as two voices to choose between and invites casting the
    // copy that says it is not registered. Measured live 2026-08-30 on a clone
    // created through the deployed route. `guideCandidates` already took this
    // posture; the phrase-slot list did not.
    // OWNED FIRST, THEN THE CAP. The sort happens BEFORE the slice, which is
    // what makes "always findable" true rather than merely intended: an owned
    // clone cannot be the 81st row of an English list of 431.
    // A variety's own regional voices lead (variety-locales.cjs), BEFORE the cap, so a
    // fr-CA voice cannot be the 81st row of a French list.
    candidates: orderForVariety(ownedFirst(dedupeByVoiceId(voices
      .filter((v) => v.is_active !== false)
      .filter((v) => castable(v))
      .filter((v) => (v.languages || []).some((l) => sameLang(l, base)))
      // EVERY CAST VOICE STAYS LISTED (Tom, 2026-09-30: Charlotte was cast
      // Female but absent from the Cartesia list). This used to drop every
      // non-owned voice once it held a role; a cast voice vanishing from the
      // list it was cast from is the bug. The screen marks which slot holds it.
      // `pace` rides along on the candidate too, so the numbers are visible on
      // a language nobody has cast yet — which, until casting is populated, is
      // every language.
      .map((v) => ({ voiceId: v.voice_id, name: v.display_name || v.human_name || v.voice_id, kind: voiceKind(v), engine: v.tts_engine || null, gender: v.gender || null, registered: true, owned: owned.has(v.voice_id), pace: paceOf(v, code), consent: consent.describe(v), ...catalogueFactsById(v.voice_id, catalogue) }))
      .concat(dropRetired(cartesiaCandidates(base, catalogue, roles), voices)))), code)
      .slice(0, 80),
  }
}

/**
 * The guide voices this language's clips ACTUALLY use today.
 *
 * Read from the `voice_guide_in_use` view, folded across the two guide roles so
 * the screen says "Aran, 2,688 clips" rather than listing instruction and
 * encouragement separately — they are the same decision and, measured on
 * 2026-08-29, always the same voice.
 *
 * `human_recording` is reported like any other voice and MUST be: 765 English
 * instruction clips are human-recorded, and hiding that would invite somebody
 * to cast a synthetic voice over a human recording.
 */
function guideVoicesInUse (rows, voiceById) {
  const byVoice = new Map()
  for (const r of rows || []) {
    const id = r.voice_id
    if (!id) continue
    if (!byVoice.has(id)) byVoice.set(id, { voiceId: id, clips: 0, roles: [] })
    const e = byVoice.get(id)
    e.clips += Number(r.clips || 0)
    if (r.role && !e.roles.includes(r.role)) e.roles.push(r.role)
  }
  return [...byVoice.values()]
    .map((e) => {
      const v = voiceById.get(e.voiceId)
      return {
        ...e,
        human: e.voiceId === 'human_recording' || (v && v.type === 'human'),
        name: v ? (v.display_name || v.human_name || v.voiceId) : e.voiceId,
        kind: v ? voiceKind(v) : (e.voiceId === 'human_recording' ? 'human' : providerOfVoiceId(e.voiceId)),
        // A voice with no `voices` row cannot be cast until it has one: the
        // slot table carries a foreign key. Eleven of the twelve known
        // languages' guide voices are in this state, so the flag is what tells
        // the UI to offer "cast the voice already in use" rather than nothing.
        registered: Boolean(v),
      }
    })
    .sort((a, b) => b.clips - a.clips)
}

/** The provider a voice id's SHAPE implies, with no `voices` row to ask. */
function providerOfVoiceId (id) {
  const canon = tryCanonicalVoiceId(id)
  return canon ? canon.split('_')[0] : 'unknown'
}

/**
 * Voices offerable for this language's GUIDE slot.
 *
 * Two sources, and the second is what makes casting one click rather than an
 * archaeology exercise:
 *   1. registered, active, castable voices that declare the language — NOT
 *      filtered by gender, because a guide is one voice and the male/female
 *      split belongs to the phrase slots alone;
 *   2. the voice the language's clips ALREADY use, even when it has no `voices`
 *      row yet. Eleven of the twelve known languages are in that state. It is
 *      offered with `registered: false` and `inUse: true`, and the cast route
 *      registers it before writing the slot.
 *
 * `human_recording` is never offered: it is a marker on a clip, not a voice
 * anything can render with, and casting it would fill a slot with something
 * that cannot speak.
 */
function guideCandidates ({ code, voices, guideRoles, voiceById, inUse, catalogue = {}, ownedIds = null }) {
  const owned = ownedIds || ownedCloneIds(catalogue)
  const taken = new Set((guideRoles || []).map((r) => r.voice_id))
  const registered = voices
    .filter((v) => v.is_active !== false)
    .filter((v) => castable(v))
    .filter((v) => (v.languages || []).some((l) => sameLang(l, code)))
    .filter((v) => !taken.has(v.voice_id))
    .map((v) => ({
      voiceId: v.voice_id,
      name: v.display_name || v.human_name || v.voice_id,
      kind: voiceKind(v),
      engine: v.tts_engine || null,
      gender: v.gender || null,
      registered: true,
      owned: owned.has(v.voice_id),
      inUse: false,
      consent: consent.describe(v),
    }))
  const seen = new Set(registered.map((c) => c.voiceId))
  const unregistered = [...new Set((inUse || []).map((r) => r.voice_id))]
    .filter((id) => id && id !== 'human_recording')
    .filter((id) => !taken.has(id) && !seen.has(id) && !voiceById.has(id))
    .map((id) => ({
      voiceId: id,
      name: `${id} — already speaking this language`,
      kind: providerOfVoiceId(id),
      engine: providerOfVoiceId(id),
      gender: null,
      registered: false,
      inUse: true,
    }))
  // The estate's OWN Cartesia clones, and only those. The whole Cartesia
  // catalogue is deliberately NOT offered here — 419 stock English voices would
  // bury the dozen voices this list exists to choose between — but a voice this
  // estate cloned is exactly the kind of voice a guide slot is cast from, and
  // it had no way onto this list at all (Tom, 2026-08-29: he could not see his
  // own clone among English's voices). Offered, never auto-assigned.
  const ownedClones = dropRetired(cartesiaCandidates(code, catalogue, guideRoles || []), voices)
    .filter((c) => c.owned)
    .filter((c) => !taken.has(c.voiceId) && !seen.has(c.voiceId) && !voiceById.has(c.voiceId))
    .map((c) => ({ ...c, inUse: false }))
  // Owned first — a clone that has a `voices` row arrives through `registered`
  // and would otherwise sit wherever the database happened to return it.
  return ownedFirst([...unregistered, ...ownedClones, ...registered]).slice(0, 80)
}

/**
 * Keep the FIRST entry for each voice id. The registered `voices` row is built
 * first deliberately: it is the one carrying gender and pace, and it is the one
 * the cast route needs no extra step for.
 */
function dedupeByVoiceId (candidates) {
  const seen = new Set()
  return candidates.filter((c) => {
    if (seen.has(c.voiceId)) return false
    seen.add(c.voiceId)
    return true
  })
}

/**
 * Cartesia catalogue voices for a language that are not already cast.
 *
 * Reported with `registered: false` so the UI can say plainly that choosing one
 * also adds it to the estate's voice list. The id is spelled `cartesia_…`,
 * matching how the estate spells provider-scoped ids, and it is that spelling
 * the cast route uses to decide whether it needs to register the voice first.
 */
function cartesiaCandidates (code, catalogue, roles) {
  const iso1 = policy.toCartesiaLangCode(code)
  if (!iso1) return []
  // THE ESTATE'S OWN CLONES COME FIRST, and this is not cosmetic ordering.
  //
  // Tom, 2026-08-29: "I can't see MY own Cartesia clone voice in the list of
  // available voices for English." Cartesia publishes 419 English voices in an
  // order nobody here chose; his clone came back at position 210 of them and
  // Aran's at 209, while `describeLanguage` caps the candidate list at 80. So
  // the two voices the estate actually owns were the two it could never offer,
  // and every other language stayed fine only because it has fewer voices than
  // the cap. Sorting by `owner` — the flag Cartesia itself sets — fixes it for
  // any clone this estate makes later, without naming a single voice id here.
  const owned = (v) => (v.owner ? 0 : 1)
  return (catalogue[iso1] || [])
    .slice()
    .sort((a, b) => owned(a) - owned(b))
    .map((v) => ({
      voiceId: `cartesia_${v.id}`,
      name: v.owner ? `${v.name} — this estate's Cartesia clone` : `${v.name} — Cartesia`,
      kind: 'cartesia',
      engine: 'cartesia',
      gender: v.gender || null,
      registered: false,
      owned: Boolean(v.owner),
      ...catalogueFacts(v),
    }))
}

/**
 * WHAT THE PICKER FILTERS ON (Tom, 2026-09-19: "I really need to be able to
 * select from Cartesia by Language + gender + accent").
 *
 * params.cjs already lifts these off Cartesia's /voices — the native accent,
 * its locale, the country, the vendor's own description and tagline, and the
 * non-native accents the voice can be steered into. Until now the registry
 * dropped all of it on the way to the screen, which is why forty rows of
 * "Skylar, Daniel, Gemma" could not be chosen between. Carried through as
 * facts, never interpreted here: a null stays a null and the screen says
 * "accent not listed" rather than guessing.
 */
function catalogueFacts (v) {
  if (!v) return {}
  return {
    accent: v.accent || null,
    accentLocale: v.accentLocale || null,
    country: v.country || null,
    description: v.description || null,
    tagline: v.tagline || null,
    otherAccents: Array.isArray(v.otherAccents) ? v.otherAccents : [],
  }
}

/**
 * The same facts for a REGISTERED Cartesia voice (a `voices` row), looked up
 * by id across the catalogue. A voice already cast into a slot is a `voices`
 * row, not a catalogue entry, so without this the cast voice is the one row
 * on the screen with no accent beside it.
 */
function catalogueFactsById (voiceId, catalogue) {
  const bare = String(voiceId || '').replace(/^cartesia_/, '')
  if (!bare || !catalogue) return {}
  for (const list of Object.values(catalogue)) {
    const hit = (list || []).find((v) => v.id === bare)
    if (hit) return catalogueFacts(hit)
  }
  return {}
}

/**
 * `voices.languages` may hold iso3, iso1 or a locale. Compare on the two-letter
 * code both sides normalise to, so 'spa' matches 'es' and 'es-ES'.
 */
function sameLang (a, b) {
  const norm = (x) => policy.toCartesiaLangCode(x) || String(x || '').toLowerCase().split(/[-_]/)[0]
  return norm(a) === norm(b)
}

/**
 * May this voice be cast into a slot at all?
 *
 * A human voice always may — rung 1 of the ladder, and the whole point of part
 * 4. A synthetic voice may only if a NEW render could actually choose it, which
 * rules out the 106 xAI rows: xAI is retired from selection, so casting one
 * would fill a slot with a voice that 403s the moment anything tries to use it,
 * and the language would read as covered while being unrenderable. That is
 * precisely the false green this screen exists to prevent.
 *
 * Retirement is from SELECTION only — those rows stay in `voices`, their
 * historic clips keep playing, and nothing here deletes anything.
 */
function castable (v) {
  if (v.type === 'human') return true
  const engine = String(v.tts_engine || '').toLowerCase()
  if (!engine) return false                        // nothing to render with
  if (policy.RETIRED_PROVIDERS.has(engine)) return false
  if (engine === 'legacy') return false            // not a provider we can call
  return true
}

/** Human, or synthetic-by-engine. The kind Tom asked to see alongside the rest. */
function voiceKind (v) {
  if (v.type === 'human') return 'human'
  if (v.type === 'synthetic' && !v.tts_engine) return 'synthetic'
  return v.tts_engine || v.type || 'unknown'
}

/**
 * What a new render for this language would choose, AND WHY.
 *
 * Asked of the policy rather than reasoned about here — two answers to one
 * question is how a screen starts lying about the system it describes. The
 * `reason` is the policy's own sentence, carried through untouched.
 *
 * THE CAUSE IS THE POINT (Tom, 2026-09-04: the column "reads as an estate
 * policy statement when it is actually a consequence of an unfilled cast").
 * A bare "azure" in a column headed "If re-rendered" reads as a decision the
 * estate has made. It is not: the ladder tries Cartesia first and falls to
 * Azure because no Cartesia voice is CAST for the language. Saying which of
 * those two it is turns the column from a verdict into a worklist.
 *
 * `cause` is the short form for the cell; `reason` is the policy's full
 * sentence, for the hover. Both are derived from the same call — there is no
 * second opinion in here.
 */
function providerDefaultFor (code) {
  let result
  try {
    result = policy.selectProvider({ language: code })
  } catch (e) {
    // The policy throws for human-voice content. That is a real answer, not a
    // failure, so it is reported as one.
    if (e && e.code === 'HUMAN_VOICE') {
      return { provider: 'human', rung: null, cause: 'human-recorded — no TTS', reason: e.message }
    }
    return { provider: null, rung: null, cause: null, reason: e ? e.message : null }
  }
  const covered = policy.cartesiaCoversLanguage(code)
  // SHORT ENOUGH TO SIT ON ONE LINE. The cause repeats on ~80 rows, so a
  // sentence here costs three lines of row height eighty times over and buries
  // the table. The full policy sentence rides along in `reason`, on the hover.
  const cause = result.provider === 'cartesia'
    ? 'a Cartesia voice is cast'
    : covered
      ? 'no Cartesia voice cast'
      : 'Cartesia does not cover it'
  return { provider: result.provider, rung: result.rung ?? null, cause, reason: result.reason || null }
}

function statusFor ({ human, cartesiaCovers, filled, required, knownOnly = false }) {
  // A language nothing teaches has no phrase-voice worklist to report. It is on
  // the screen so its GUIDE can be cast — the voice its learners hear
  // instructions in — and calling that "uncast" would invent a casting job the
  // estate does not have (2026-08-29).
  if (knownOnly) return 'knownonly'
  // Human first and unconditionally: a human-voiced language's empty synthetic
  // slots are a recording worklist, never a casting gap.
  if (human) return 'human'
  if (filled >= required) return 'complete'
  if (filled > 0) return 'partial'
  return cartesiaCovers ? 'uncast' : 'nocover'
}

function summarise (languages) {
  const count = (s) => languages.filter((l) => l.status === s).length
  return {
    languages: languages.length,
    complete: count('complete'),
    partial: count('partial'),
    uncast: count('uncast'),
    nocover: count('nocover'),
    human: count('human'),
    knownonly: count('knownonly'),
    // Quiet insurance flag, never a completeness count: complete languages
    // that would lose a voice with no fallback cast.
    noBackup: languages.filter((l) => l.status === 'complete' && !l.hasFullBackup).length,
    // ── WHAT THE ESTATE IS ACTUALLY RUNNING ON ─────────────────────────────
    // Read from the courses' own stored voice_config, never from the provider
    // policy: xAI is being deprecated and these are the courses that would go
    // silent with it. A course counts once per distinct provider it stores, so
    // a course mixing Azure and xAI is in both totals and they need not sum to
    // the estate's course count.
    xaiLanguages: languages.filter((l) => l.xaiCourses > 0).length,
    xaiCourses: languages.reduce((n, l) => n + (l.xaiCourses || 0), 0),
    xaiRoles: languages.reduce((n, l) => n + (l.xaiRoles || 0), 0),
    providerTotals: providerTotals(languages),
    requiredPerLanguage: GENDERS.length * COMPLETE_RANKS,
    requiredRanks: COMPLETE_RANKS,
    trackedRanks: REQUIRED_RANKS,
  }
}

/** Estate-wide course/role counts per stored provider, biggest first, xAI first. */
function providerTotals (languages) {
  const tot = new Map()
  for (const l of languages) {
    for (const p of l.providersInUse || []) {
      if (!tot.has(p.provider)) tot.set(p.provider, { provider: p.provider, courses: 0, roles: 0 })
      tot.get(p.provider).courses += p.courses
      tot.get(p.provider).roles += p.roles
    }
  }
  return [...tot.values()].sort((a, b) => {
    if (a.provider === 'xai') return -1
    if (b.provider === 'xai') return 1
    return b.courses - a.courses || a.provider.localeCompare(b.provider)
  })
}

function notes () {
  return {
    completeness: `A language is complete when both genders have a primary voice cast (${GENDERS.length * COMPLETE_RANKS} voices: one male, one female). Backups are tracked up to ${REQUIRED_RANKS} ranks per gender but are insurance, not part of completeness — a missing backup shows as a quiet flag, never red. Tom's ruling, 2026-08-28.`,
    knownonly: 'A few languages are the KNOWN side of a course and the target side of none — nothing teaches them, so they have no phrase-voice worklist and are reported as "known only", never as a gap. They are on this screen so their guide voice can be cast: their learners hear instructions today, and without a row there was no way to cast who speaks them.',
    dialects: 'A DIALECT IS ITS OWN LANGUAGE HERE (Tom, 2026-08-31): different text, different voices. Austrian German, Mexican Spanish, Northern Welsh and the rest hold their own castable row, and a voice cast on the parent code does not reach them — that would be a defect, not an inheritance. A course earns its own row by STATING its region in courses.voice_pool_key or courses.dialect; the course code is never read, because a code segment is not a statement. A regional course that states neither is cast with its parent and is a data gap, fixed by one column write.',
    human: 'Human-voiced languages (Welsh, Breton, PDC) are reported as "human", never as a gap. A human recording wins wherever it exists and no TTS provider may ever be selected for them.',
    nocover: 'Cartesia does not publish every language. Where it does not, the ladder falls to Azure — that is "nocover", which is covered, just not by the default provider. Welsh is NOT in Cartesia\'s published list, which is why the flagship courses could never have been Cartesia-only.',
    writes: 'This screen writes voice_language_roles and nothing else. It never writes course_audio, algorithm_config or any course voice_config.',
    inUse: 'The "In use now" column is read from each course\'s own stored voice_config — the per-role provider, never the boilerplate `providers` block every course carries. "If re-rendered" is a different and hypothetical thing: what the provider policy would choose for a NEW render today. A language can be entirely on xAI now and say Azure there.',
    guide: 'The GUIDE slot is the instruction and encouragement voice, and it is cast against the language as a KNOWN language — those clips are messages to the learner, shared by every course with the same known language, not course material (Tom, 2026-08-29). It is one voice, not a male/female pair, and it NEVER counts toward completeness: only twelve of the estate\'s languages are ever a known language. "In use now" beside the slot is measured from the clips that exist, so casting confirms who already speaks rather than choosing from nothing.',
    castable: `Retired and unrenderable voices are not offered for casting: ${[...policy.RETIRED_PROVIDERS].join(', ')} plus rows with no engine. Their clips still play — retirement is from selection only — but a slot filled with a voice that cannot render would read as covered while being broken.`,
  }
}

/**
 * `all`, but a missing relation is an empty list rather than a 500.
 *
 * Used for `voice_guide_in_use`, whose migration may not have run on a given
 * environment yet. A screen that cannot say who speaks today is degraded; a
 * screen that will not load at all is broken, and the guide slot is an addition
 * to this page rather than its reason for existing.
 */
async function allSoft (db, table, columns) {
  try { return await all(db, table, columns) } catch (e) { return [] }
}

/** Page through PostgREST's 1000-row default so a 70-language estate is not truncated. */
async function all (db, table, columns) {
  const out = []
  const page = 1000
  for (let from = 0; ; from += page) {
    const { data, error } = await db.from(table).select(columns).range(from, from + page - 1)
    if (error) throw Object.assign(new Error(`${table}: ${error.message}`), { status: 500 })
    out.push(...(data || []))
    if (!data || data.length < page) return out
  }
}

// ── THE BUILT VIEW, HELD (Tom's ruling, 2026-08-31) ─────────────────────────
//
// "why is the page load so slow when getting all the voice for languages
// information - this really does NOT change very often". He is right, and the
// measurement agrees: five queries, ~0.5s, rebuilt in full on every open of a
// screen whose answer only moves when somebody casts a voice or a course
// changes. So the whole payload is held in the process and handed back until
// something makes it wrong.
//
// Deliberately NOT a cache layer: one object, one timestamp, one function to
// forget it. Three things clear it —
//   1. any write through the lab's own router (see router.cjs's invalidator),
//   2. the Refresh button already on the page, which sends ?refresh=1,
//   3. a TTL, as the backstop for changes made OUTSIDE the lab (a course going
//      live, a voice registered by a tool), which no in-process hook can see.
// Staleness is therefore bounded by the TTL and escapable in one click, and
// `builtAt` travels with the payload so the screen can never lie about how old
// its answer is.
const CACHE_TTL_MS = Number(process.env.VOICELAB_REGISTRY_TTL_MS || 10 * 60 * 1000)

// ── THE VERSION STAMP (Tom, 2026-10-12) ─────────────────────────────────────
// "I dont like the way the voice lab refreshes the page every time I visit it,
// AND it takes freaking ages to load." The TTL alone was both a staleness bug
// (a cast written by direct SQL sat invisible for up to 10 minutes) and a speed
// bug (every 10 minutes one unlucky visit paid the whole rebuild). A stamp is
// the cheap question "has anything the build READS changed?": row count plus
// newest updated_at of each source table, one light request each, in parallel.
// A changed stamp (a deletion moves the count, an edit moves updated_at) forces
// a rebuild whoever wrote it — this router, a tool, or SQL by hand. The TTL is
// now only the backstop for sources the stamp cannot see (the guide-in-use
// view, human clip counts), and it is served stale-while-revalidate so nobody
// ever waits on it.
// A source whose updated_at is touched by unrelated traffic (courses: something
// is always writing counters to it) cannot be stamped by the newest timestamp —
// the stamp would move on every look. Those are stamped by a hash of the
// columns the build actually reads instead.
const STAMP_BY_CONTENT = {
  courses: () => `${COURSE_CAST_FIELDS}, display_name, status, voice_config`,
  listening_pods: () => 'id, course_code, slug, pod_type, visibility, speakers',
}
const STAMP_TABLES = ['courses', 'voices', 'voice_language_roles']
const STAMP_CHECK_EVERY_MS = Number(process.env.VOICELAB_STAMP_CHECK_MS || 3000)

/** A string that changes when any source row is added, removed or edited. */
async function readStamp (db, tables = STAMP_TABLES) {
  const parts = await Promise.all(tables.map(async (t) => {
    if (STAMP_BY_CONTENT[t]) {
      // Paging is unordered, so sort before hashing or the stamp flaps.
      const rows = (await all(db, t, STAMP_BY_CONTENT[t]())).map((r) => JSON.stringify(r)).sort()
      const h = require('crypto').createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 16)
      return `${t}:${rows.length}:${h}`
    }
    const { data, error, count } = await db.from(t).select('updated_at', { count: 'exact' })
      .order('updated_at', { ascending: false, nullsFirst: false }).limit(1)
    if (error) throw new Error(`stamp ${t}: ${error.message}`)
    return `${t}:${count ?? ''}:${(data && data[0] && data[0].updated_at) || ''}`
  }))
  return parts.join('|')
}

/**
 * Hold a built view with a version stamp; shared by this registry and the pod
 * voices lane so both obey one rule. `build()` makes the value, `stamp()` asks
 * if the sources moved.
 */
function makeHold ({ build, stamp, ttlMs, checkEveryMs = STAMP_CHECK_EVERY_MS }) {
  let held = null
  let inflight = null
  // Bumped by invalidate(): a build that started before a write must not
  // become the post-write view, nor be joined by a GET that follows the write.
  let generation = 0
  const rebuild = () => {
    if (inflight) return inflight
    const gen = generation
    const run = (async () => {
      // Stamp BEFORE the build: a write landing mid-build then shows as a
      // different stamp next check, never as a stale view stamped as fresh.
      const st = await stamp().catch(() => null)
      const value = await build()
      const now = Date.now()
      const fresh = { value, stamp: st, builtAtMs: now, builtAt: new Date(now).toISOString(), checkedAtMs: now }
      if (gen === generation) held = fresh // else: pre-write data, answer the caller but do not keep it
      return fresh
    })().finally(() => { if (inflight === run) inflight = null })
    inflight = run
    return run
  }
  return {
    invalidate () { held = null; inflight = null; generation++ },
    peek () { return held },
    async get ({ refresh = false } = {}) {
      const h = held
      if (refresh || !h) {
        const f = await rebuild()
        return { ...f, cached: false, ageMs: 0 }
      }
      const now = Date.now()
      if (now - h.checkedAtMs >= checkEveryMs) {
        const st = await stamp().catch(() => h.stamp)
        h.checkedAtMs = now // h, not held: invalidate() may have cleared held during the await
        if (st !== h.stamp || held !== h) {
          try {
            const f = await rebuild()
            return { ...f, cached: false, ageMs: 0 }
          } catch (e) {
            // A failed rebuild keeps the old list, unless a write has dropped it (cs #283).
            if (held !== h) throw e
            console.warn(`[voicelab] rebuild failed, still serving the list built ${h.builtAt}: ${e.message}`)
          }
        }
      }
      const age = now - h.builtAtMs
      // Past the backstop: answer now with what we hold, rebuild behind it.
      if (age >= ttlMs) rebuild().catch(() => {})
      return { ...h, cached: true, ageMs: age }
    },
  }
}

let registryHold = null
let latest = null

/** Forget the held view. Called by every write path in the lab's router. */
function invalidate () { if (registryHold) registryHold.invalidate() }

/**
 * `build`, but served from the held view when one is fresh.
 *
 * @param {object} db
 * @param {object} [opts]           passed straight to build() on a miss
 * @param {boolean} [opts.refresh]  force a rebuild (the Refresh button)
 */
async function cachedBuild (db, opts = {}) {
  const { refresh = false, ...buildOpts } = opts
  // `latest` is what a background rebuild uses: the newest db and catalogue
  // any caller handed us, never the ones from the first call.
  latest = { db, buildOpts }
  if (!registryHold) {
    registryHold = makeHold({
      build: () => build(latest.db, latest.buildOpts),
      stamp: () => readStamp(latest.db),
      ttlMs: CACHE_TTL_MS,
    })
  }
  const h = await registryHold.get({ refresh })
  return { ...h.value, builtAt: h.builtAt, cached: h.cached, ageMs: h.ageMs, etag: `"${h.builtAtMs}"` }
}

/**
 * The casting slots this registry knows about. 'phrase' is the default in the
 * DB; 'known' is the phrase voice for a language standing on a course's KNOWN
 * side (2026-09-23), gendered like 'phrase'. 'presentation' exists in the DB
 * check constraint but is written by its own route, not the slot endpoint.
 */
const SLOTS = Object.freeze(['phrase', 'known', 'guide'])

module.exports = { build, cachedBuild, invalidate, makeHold, readStamp, CACHE_TTL_MS, paceOf, describeLanguage, catalogueFacts, catalogueFactsById, providerOfRole, providersInUse, providerDefaultFor, statusFor, rankName, sameLang, voiceKind, castable, cartesiaCandidates, guideCandidates, ownedCloneIds, ownedFirst, dropRetired, guideVoicesInUse, REQUIRED_RANKS, GUIDE_RANKS, COMPLETE_RANKS, GENDERS, SLOTS }
