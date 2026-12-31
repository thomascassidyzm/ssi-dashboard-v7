/**
 * Phase 8: Audio Generation Service (v13)
 *
 * IMPORTANT: DATABASE-ONLY ARCHITECTURE (January 2026)
 * =====================================================
 * This service reads course data from Supabase and writes audio records
 * directly to the course_audio table (flat, course-owned).
 *
 * Data Sources (all from Supabase):
 * - courses: Course metadata and voice configuration
 * - course_legos: LEGO definitions to generate audio for
 * - course_practice_phrases: Practice phrases to generate audio for
 *
 * JSON files are NOT read. Audio metadata is written to Supabase.
 * Audio files are stored in S3 (ssi-audio-stage bucket).
 *
 * @version 13.0.0
 * @port 3465
 */

require('dotenv').config()
// Every live DB call from this process goes through the adaptive load governor (cs #835; Tom's ruling
// r-2026-11-18-no-watson-or-worker-any-owner). Must stay above anything that builds a Supabase or pg client.
require('../shared/db-load-gate.cjs').install('popty-phase8-audio')

const express = require('express')
const cors = require('cors')
const { createClient } = require('@supabase/supabase-js')
const { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3')
const { v4: uuidv4 } = require('uuid')
const { AUDIO_CACHE_CONTROL } = require('../shared/audio-cache-control.cjs')
const { swapClipInPlace, writeOrSwapClip } = require('../shared/audio-revision-swap.cjs')
const fs = require('fs-extra')
const path = require('path')
const os = require('os')
const { bumpCourseVersion, bumpCourseRevalidation } = require('../shared/course-version.cjs')
const { normalizeForAudio, audioKeyCandidates } = require('../shared/text-normalize.cjs')
const clipIndex = require('../shared/clip-index.cjs')
const pronunciationReuseGuard = require('../shared/pronunciation-reuse-guard.cjs')
const voicingPolicy = require('../shared/voicing-policy.cjs')
const trialMode = require('../shared/audio-trial-mode.cjs')
const introSplice = require('../shared/intro-splice.cjs')
const humanIntro = require('../shared/human-intro-splice.cjs')
const { voiceSpellings } = require('../shared/clip-identity-lookup.cjs')
const auditWriteLog = require('../shared/audio-write-log.cjs') // an edit-log entry for every course write the render route and the bulk filler make
const { attachRendered } = require('../shared/attach-rendered-clip.cjs')
const { renderClip, rerecordPatch, roleNativeLanguage, RenderRequestError } = require('../shared/audio-render-entry.cjs')
const drillCutGuard = require('../shared/drill-cut-guard.cjs')
const { phraseRenderDoor, PHRASE_REUSE_LOOKUP } = require('../shared/phrase-render-door.cjs')
const chainContext = require('../shared/chain-context.cjs')
const courseVoiceConfig = require('../shared/course-voice-config.cjs')
const { pickPreferredAudioRow } = require('../shared/audio-link-preference.cjs')
const { readAllPages } = require('../shared/paged-read.cjs')
const { decideCopy } = require('../shared/clone-copy-match.cjs')
const { buildSourceIndex } = require('../shared/clone-copy-index.cjs')
const createLogger = require('../shared/logger.cjs')
const { identity: buildIdentity } = require('../shared/build-identity.cjs')
const ttsService = require('../tts-service.cjs')
const { toWordTimingsColumn, shiftWordTimings } = require('../shared/word-timings.cjs')
const { isRetiredPod } = require('../../tools/pods/serving-slug.cjs')
// The language cast reader. phase8 does not go through loadVoiceConfig — it
// reads course.voice_config off its own select — so it resolves explicitly.
const voiceConfigService = require('../voice-config-service.cjs')
const { toBcp47 } = require('../voice-discovery-service.cjs')
const audioProcessor = require('../audio-processor.cjs')
const paidWrite = require('../shared/paid-write.cjs')
// The loudness BAND is read from the gate tier, never restated here — one band,
// one place, so a course's declared config governs both what is rendered and
// what is allowed in (see the tier's header).
const loudnessTier = require('../audio-intelligence/tiers/loudness.cjs')
const genderService = require('../gender-expansion-service.cjs')
const genderHaikuService = require('../gender-haiku-service.cjs')

// Memoised gender map for the single-clip regeneration routes below. They ask per
// role, and the map is a whole-course read; without this a three-role repair would
// pull every expansion row three times. 30s is long enough for one repair, short
// enough that a freshly written pairing is picked up by the next one.
const _GMAP_TTL_MS = 30_000
let _gmapMemo = { courseCode: null, at: 0, map: null }
async function loadGenderMapMemo(courseCode, supabase) {
  if (_gmapMemo.courseCode === courseCode && Date.now() - _gmapMemo.at < _GMAP_TTL_MS) return _gmapMemo.map
  const map = await genderHaikuService.loadGenderMap(courseCode, supabase)
  _gmapMemo = { courseCode, at: Date.now(), map }
  return map
}
const veracity = require('../audio-veracity.cjs')

const { claudeChat, HAIKU_MODEL } = require('../shared/claude-cli.cjs')
const presentationAuthor = require('./presentation-author.cjs')
const { planPresentationRefresh, newestRenderedPresentation } = require('./presentation-refresh-plan.cjs')
// Human-authored presentation lines (Kai's ruling 2026-09-21, job #506): keyed to
// the LEGO, never template-overwritten, never silently skipped, maintained by an
// agent when the LEGO moves, escalated to Kai only on a concept break.
const humanAuthored = require('../shared/human-authored-presentations.cjs')
const introAuthorship = require('../shared/intro-authorship.cjs')  // the SOFT guard on hand-written intros (job #247·AH)
const { emitProgress } = require('../shared/emit-progress.cjs')
const { fulfillAudioPassRequests, queueAudioPass } = require('../shared/audio-pass-queue.cjs')
// Kai's relink voice-match ruling, 2026-08-19 — a relink may only ever land a
// clip whose voice matches the course voice config for that role.
const { resolveVoices, isRelinkAllowed, RelinkRefusalLedger, bareVoiceId } = require('../shared/relink-voice-guard.cjs')
// GENDERED KNOWN LANGUAGES (Kai's design, 2026-09-23; #883·H). When a course's
// voice_config gives the known (or presentation) role a `byGender` block, the
// voice a known-side TEXT renders on is a function of that text: bound to its
// grammar where course_gender_expansions holds a speaker-gender pair for it,
// hash-split otherwise. Rule and shape: services/shared/known-voice-gender.cjs.
// Inert on every course without byGender — the context below is null there
// and every call site falls through to the role voice exactly as before.
const knownVoiceGender = require('../shared/known-voice-gender.cjs')
const _knownGenderCtxMemo = new Map() // courseCode -> { at, ctx }
const KNOWN_GENDER_CTX_TTL_MS = 60_000
/**
 * The per-course context the gendered-known rule needs, or null when the
 * course has not opted in (no byGender on known or presentation). Loads the
 * stored known-side pairs and, for presentation, the LEGO known texts; the
 * rule itself is knownVoiceGender.buildKnownGenderContext. Memoised briefly —
 * a /generate run asks per item.
 */
async function knownGenderContextFor(courseCode, voices) {
  const wantsKnown = knownVoiceGender.roleHasGenderedVoices(voices, 'known')
  const wantsPres = knownVoiceGender.roleHasGenderedVoices(voices, 'presentation')
  if (!wantsKnown && !wantsPres) return null
  const hit = _knownGenderCtxMemo.get(courseCode)
  if (hit && Date.now() - hit.at < KNOWN_GENDER_CTX_TTL_MS) return { ...hit.ctx, voices }
  const pairs = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('course_gender_expansions')
      .select('expanded_m, expanded_f').eq('course_code', courseCode).eq('text_side', 'known').range(from, from + 999)
    if (error) throw new Error(`course_gender_expansions (known side): ${error.message}`)
    pairs.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  // LEGO and seed known texts are anchored female (the split is for practice
  // phrases only — Kai, 2026-09-23), and a presentation follows its LEGO.
  const legos = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('course_legos').select('lego_id, known_text').eq('course_code', courseCode).range(from, from + 999)
    if (error) throw new Error(`course_legos (known texts for the gendered-known rule): ${error.message}`)
    legos.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  const seeds = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('course_seeds').select('known_text').eq('course_code', courseCode).range(from, from + 999)
    if (error) throw new Error(`course_seeds (known texts for the gendered-known rule): ${error.message}`)
    seeds.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  const ctx = knownVoiceGender.buildKnownGenderContext({ courseCode, voices, pairs, legos, seeds })
  _knownGenderCtxMemo.set(courseCode, { at: Date.now(), ctx })
  return { ...ctx, voices }
}
const knownVoiceEntryForClip = knownVoiceGender.knownVoiceEntryForClip
const knownVoiceIdForClip = knownVoiceGender.knownVoiceIdForClip
const { knownGenderVoiceId } = require('../shared/render-known-gender-voice.cjs')
const { podLineVoice, clipColumnFor, castFor, englishPodKnownVoice } = require('../shared/pod-line-voice.cjs')
const aranCloneStandIn = require('../shared/aran-clone-standin.cjs') // pod stand-in voices (job #334·AN)
const { EXPECTED_ENGLISH_TARGET } = require('../shared/resolve-voice.cjs')
const { characterSex } = require('../shared/pod-character-voice.cjs')
const { declaredCastEntry } = require('../voice-engine/pod-declared-cast.cjs')
const { isWelshCourse } = require('../shared/welsh-no-tom-clone.cjs')

/**
 * THE CHARACTER A POD LINE BELONGS TO (job #932, shared/pod-character-voice.cjs): its speaker within the pod and that speaker's
 * sex, read from the human Welsh voices of ALL the speaker's lines (the cast map only when none is known). Reads by id and by
 * (pod_id, speaker) — one pod's handful of rows. null when the line does not exist.
 */
async function loadPodCharacter(supabase, podSentenceId) {
  const { data: line, error } = await supabase.from('listening_pod_sentences').select('id, pod_id, speaker, target_audio_id').eq('id', podSentenceId).maybeSingle()
  if (error) throw new Error(`listening_pod_sentences unreadable: ${error.message}`)
  if (!line) return null
  const [{ data: pod, error: podErr }, { data: sibs, error: sibErr }] = await Promise.all([
    supabase.from('listening_pods').select('id, course_code, speakers').eq('id', line.pod_id).maybeSingle(),
    supabase.from('listening_pod_sentences').select('id, target_audio_id').eq('pod_id', line.pod_id).eq('speaker', line.speaker),
  ])
  if (podErr) throw new Error(`listening_pods unreadable: ${podErr.message}`)
  if (sibErr) throw new Error(`listening_pod_sentences unreadable: ${sibErr.message}`)
  const ids = [...new Set((sibs || []).map((r) => r.target_audio_id).filter(Boolean))]
  const { data: clips, error: clipErr } = ids.length ? await supabase.from('course_audio').select('id, voice_id').in('id', ids) : { data: [], error: null }
  if (clipErr) throw new Error(`course_audio unreadable: ${clipErr.message}`)
  const voiceOf = new Map((clips || []).map((c) => [c.id, c.voice_id]))
  const cs = characterSex({
    lineWelshVoice: voiceOf.get(line.target_audio_id) || null,
    characterWelshVoices: (sibs || []).map((r) => voiceOf.get(r.target_audio_id)).filter(Boolean),
    castGender: (castFor(pod && pod.speakers, line.speaker) || {}).gender || null,
    recastGender: (declaredCastEntry(line.pod_id, line.speaker) || {}).gender || null, // cs #864·AN: a recast character
  })
  return { podId: line.pod_id, courseCode: pod && pod.course_code, speaker: line.speaker, ...cs }
}
const { selectProvider } = require('../shared/tts-provider-policy.cjs')

/**
 * WHICH PROVIDER RENDERS THIS LINE — asked, not decided here.
 *
 * Every one of the provider if/else chains below used to open with its own
 * `voiceSettings.provider || 'azure'`, five-plus copies of one default, each
 * free to drift from the others. They now all call this, which calls the one
 * ladder in services/shared/tts-provider-policy.cjs: human recording wins
 * (a stop, never a substitution), then Cartesia, then Azure, with ElevenLabs
 * reachable only when a caller names it and xAI retired from selection
 * entirely (Tom, 2026-08-27/28).
 *
 * WHY THIS RETURNS A PROVIDER AND NOT A VOICE, which is the deliberate limit.
 * The ladder can in principle answer "Cartesia, using voice X" — a provider
 * swap that also swaps the voice id. The call sites below cannot act on that:
 * each threads its own voiceId into an inline config AND into
 * canonicalClipVoiceId, so a voice changed here and not there would write a
 * clip under one identity while rendering another — a silent corruption of
 * clip identity, which is the one thing in this file worth being timid about.
 * Collapsing those sites into a single buildProviderTTSConfig is the real fix
 * (proposed in docs/tts-bakeoff/cartesia-forward-only-integration-proposal-2026-08-27.md
 * §2c) and is deliberately NOT done here, because refactoring the live
 * generation path is a bigger blast radius than this policy change needs.
 *
 * So instead of swapping silently, a decision that REQUIRES a different voice
 * throws. Today that never fires — the ladder only offers a Cartesia voice when
 * one is already configured or cast, and nothing is cast yet — so this is inert
 * on every current render. It exists so that the day somebody casts the first
 * Cartesia voice per language, they get a loud, readable error pointing at the
 * collapse, instead of a run of clips filed under the wrong voice.
 */
function decideProvider(voiceSettings = {}, { courseCode, language, role, explicitProvider } = {}) {
  const held = voiceSettings.voiceId || voiceSettings.voice_id
  const decision = selectProvider({
    courseCode,
    language,
    role,
    voiceId: held,
    configuredProvider: voiceSettings.provider,
    explicitProvider,
  })
  if (held && decision.voiceId && decision.voiceId !== held) {
    throw new Error(
      `[provider-policy] ${decision.provider} for ${courseCode || '?'}/${role || '?'} needs voice ` +
      `${decision.voiceId}, but this call site is wired to render ${held} — a voice swap here would ` +
      `write the clip under a different identity than it rendered. Collapse the provider chains into ` +
      `one buildProviderTTSConfig first (integration proposal §2c). Reason: ${decision.reason}`
    )
  }
  if (held && !decision.voiceId) {
    throw new Error(
      `[provider-policy] the configured voice "${held}" (provider "${voiceSettings.provider}") cannot ` +
      `be carried onto ${decision.provider} for ${courseCode || '?'}/${role || '?'}. Re-cast this ` +
      `role's voice in voice_config. Reason: ${decision.reason}`
    )
  }
  return decision.provider
}
const welshKnownLine = require('../shared/welsh-known-line.cjs')
const { isHumanVoiceCourse, isHumanVoiceSlotBlocked, isKnownSideRenderRouteOnly, hasRenderableSlot, HUMAN_VOICE_TARGET_LANGS } = require('../shared/human-voice-courses.cjs')
const logger = createLogger('Phase8-Audio-v13')
const { bulkGetRegenerationCounts } = require('../supabase-client.cjs')
const { toIso3, getName: getLangEnglishName, databaseToManifest, getAzureLocale } = require('../language-code-service.cjs')
const {
  canonicalLanguage,
  canonicalVoiceId,
  tryCanonicalLanguage,
  tryCanonicalVoiceId,
  PROVIDER_ALIASES,
} = require('../shared/clip-identity.cjs')
const { pickCastVoice, providerOfVoice, castVoiceForLanguage } = require('../shared/language-voice-cast.cjs')
const castGate = require('../shared/voice-cast-gate.cjs')
const { courseEnglishVoice } = require('../shared/course-english-voice.cjs')
const { resolveVoice, sameVoice: sameResolvedVoice, loadCast: loadResolvedCast, COURSE_FIELDS: COURSE_FIELDS_FOR_CAST } = require('../shared/resolve-voice.cjs')
const { slotVoiceException, namedVoiceGrant } = require('../shared/slot-voice-exceptions.cjs')
const { mayReplace: mayReplaceHumanTake, isHumanClip } = require('../shared/human-take-guard.cjs')
const { providerForVoice } = require('../shared/render-voice-provider.cjs')
const { castKeyForCourse } = require('../shared/cast-language-key.cjs')
// The BCP-47 steer a TARGET-side render sends. courses.target_lang carries the
// BASE tag for every regional course ('deu' for deu_at_for_eng), so computing
// the steer from it asked Cartesia for plain German on an Austrian course.
// See services/shared/tts-locale-steer.cjs.
const { ttsLocaleForRole } = require('../shared/tts-locale-steer.cjs')

// How many candidate rows one sibling lookup may page in. Was 200 while the
// query still filtered on `role` in SQL; dropping role from the key (A-137)
// widens every group, so the page is widened with it and a full page is
// reported rather than silently read as "no sibling".
const SIBLING_LOOKUP_LIMIT = Math.max(200, Math.min(5000,
  parseInt(process.env.SIBLING_LOOKUP_LIMIT, 10) || 2000))

const app = express()
app.use(cors())
app.use(express.json())
app.use(chainContext.middleware)   // every phase8 request is inside the one audio chain (job #702)

const PORT = process.env.PHASE8_PORT || 3465  // Always use PHASE8_PORT, not generic PORT
// Bind loopback-only by default. watson-1 has a public IP, so a bare listen()
// (all interfaces) puts this service straight on the internet. Set BIND_HOST
// explicitly if a service ever needs to be reachable off-box — and put it
// behind the tailscale proxy rather than 0.0.0.0.
const HOST = process.env.BIND_HOST || '127.0.0.1'

// =============================================================================
// CLIENTS
// =============================================================================

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  { auth: { persistSession: false } }
)

// S3 uploads were the REAL source of the bulk-pod ECONNRESET cascade (2026-06-08):
// the bare client uses Node's https.globalAgent (keepAlive:true but
// maxSockets:Infinity), so a concurrent fan-out opens unbounded TLS connections
// that flood the router NAT table → resets (provider-agnostic, same family as the
// 2026-06-07 TTS windows). Bound the socket pool + reuse connections, and let the
// SDK retry transient network errors (ECONNRESET) instead of failing the clip.
const https = require('https')
const { NodeHttpHandler } = require('@smithy/node-http-handler')
const s3KeepAliveAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: Number(process.env.S3_MAX_SOCKETS) > 0 ? Math.floor(Number(process.env.S3_MAX_SOCKETS)) : 16,
  maxFreeSockets: 8,
})
// Every audio write here (renders, replace, repair via p8.s3, the render route) obeys AUDIO_STORE:
// R2 `ssi-audio` first, then S3, while dual — services/shared/audio-store.cjs (r-2026-11-06).
const s3 = require('../shared/audio-store.cjs').wrapAudioClient(new S3Client({
  region: process.env.AWS_REGION || 'eu-west-1',
  maxAttempts: Number(process.env.S3_MAX_ATTEMPTS) > 0 ? Math.floor(Number(process.env.S3_MAX_ATTEMPTS)) : 6,
  requestHandler: new NodeHttpHandler({
    httpsAgent: s3KeepAliveAgent,
    connectionTimeout: 6000,
    requestTimeout: 60000,
  }),
}))

/**
 * Get the effective release target for a course.
 * Rule: if a seed has been decomposed (has LEGOs), it needs audio.
 * Uses the actual max decomposed seed_number, not a configured value.
 */
async function getEffectiveReleaseTarget(courseCode, courseSeedCount) {
  const { data } = await supabase
    .from('course_legos')
    .select('seed_number')
    .eq('course_code', courseCode)
    .order('seed_number', { ascending: false })
    .limit(1)
  const maxDecomposed = data?.[0]?.seed_number || 0
  // Use the higher of: actual decomposed seeds vs configured seed_count vs 260 fallback
  return Math.max(maxDecomposed, courseSeedCount || 0, 260)
}
const S3_BUCKET = process.env.S3_BUCKET || 'ssi-audio-stage'

/**
 * Is the object really in the bucket? A course_audio row is a claim about
 * audio; only storage settles it. Returns true/false, and `null` when the
 * bucket could not be asked at all (network/permissions) — callers must not
 * read a failed question as a missing file.
 */
async function s3ObjectExists(s3Key) {
  if (!s3Key || s3Key.startsWith('pending/')) return false
  try {
    await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }))
    return true
  } catch (e) {
    const status = e?.$metadata?.httpStatusCode
    if (status === 404 || e?.name === 'NotFound' || e?.name === 'NoSuchKey') return false
    logger.warn(`s3ObjectExists(${s3Key}): could not verify (${e?.name || e?.message}) — not treated as missing`)
    return null
  }
}

// =============================================================================
// LANGUAGE NAMES (for presentation templates)
// =============================================================================

// Get the target language name localised into the known language.
// Uses Intl.DisplayNames (488 languages via CLDR) with language-code-service fallback.
// No hardcoded maps — adding a new language Just Works.
// Lives in presentation-author now, so the Script Viewer's edit affordance and
// the audio pipeline name a language identically. Kept as a local alias because
// this file calls it from five places.
const getLocalisedLangName = presentationAuthor.localisedLangName

// Canonical text normalization — see services/shared/text-normalize.cjs
const normalizeText = normalizeForAudio

// ─── clip identity: one spelling for language and voice ──────────────────────
//
// A clip's identity is (language, text_normalized, voice_id)
// (docs/architecture/AUDIO_PIPELINE_CONTENT_ADDRESSED_DESIGN-2026-08-06.md), and
// it only dedups if the same clip is always SPELT the same. Two rules run
// through everything below:
//
//   1. The value that goes to the PROVIDER stays raw. Azure wants
//      'en-GB-SoniaNeural' in its SSML, xAI wants 'leo' — handing either a
//      canonical 'azure_…'/'xai_…' id breaks the render. Only the value that
//      goes into a DB column is canonicalised.
//   2. Reads compare canonical to canonical. Live data still holds both
//      spellings, so a read cannot filter on one of them in SQL and be honest;
//      it fetches the candidates on the drift-free part of the key
//      (course/text/role) and matches the two drifting columns in JS.

/** True when the id already carries a provider prefix clip-identity recognises. */
function hasProviderPrefix(voiceId) {
  const m = String(voiceId == null ? '' : voiceId).trim().match(/^([A-Za-z0-9]+)[_:]/)
  return !!(m && PROVIDER_ALIASES[m[1].toLowerCase()])
}

/**
 * Canonical voice id for a DB write, given a voice from course config.
 *
 * The id's own prefix always wins: a config that carries BOTH a prefixed id
 * and a `provider` key (or a defaulted one — getCourseContext defaults
 * 'azure') would otherwise make canonicalVoiceId throw on the disagreement.
 * The provider hint is only offered when there is no prefix to read.
 *
 * Composites keep their own namespace and are composed part-by-part, never
 * handed in whole: 'comp:<a>+<b>' is a splice recipe, and a spliced explainer
 * must never collapse onto a plain single-voice render of the same text.
 */
function canonicalClipVoiceId(voiceId, provider) {
  const raw = String(voiceId == null ? '' : voiceId).trim()
  if (/^comp:/i.test(raw)) {
    const parts = raw.slice(5).split('+').map(p => p.trim()).filter(Boolean)
    if (!parts.length) throw new Error(`cannot canonicalise voice_id ${JSON.stringify(voiceId)}: composite with no parts`)
    return 'comp:' + parts.map(p => canonicalClipVoiceId(p, provider)).join('+')
  }
  return hasProviderPrefix(raw)
    ? canonicalVoiceId(raw)
    : canonicalVoiceId(raw, { provider })
}

/** Non-throwing canonicalClipVoiceId — null when the value cannot be resolved. */
function tryCanonicalClipVoiceId(voiceId, provider) {
  try {
    return canonicalClipVoiceId(voiceId, provider)
  } catch (_) {
    return null
  }
}

/**
 * Does a stored row's language/voice mean the same clip as the one we are
 * about to render?
 *
 * `permissive` is for the PRECIOUS-AUDIO guard ONLY. There, a stored value we
 * cannot canonicalise ('legacy_import', 'auto', a bare 'human') counts as a
 * match, because the two errors are not symmetric: a false positive costs one
 * skipped TTS render, a false negative writes a TTS twin of a human recording.
 * Dedup reads never pass it — a false positive there links the WRONG audio.
 */
function identityFieldMatches(requested, stored, canon, permissive = false) {
  if (requested === stored) return true
  const cs = canon(stored)
  if (cs == null) return !!permissive
  const cr = canon(requested)
  if (cr == null) return false
  return cr === cs
}

const sameLanguage = (requested, stored, permissive) =>
  identityFieldMatches(requested, stored, tryCanonicalLanguage, permissive)
const sameVoice = (requested, stored, permissive) =>
  identityFieldMatches(requested, stored, v => tryCanonicalClipVoiceId(v), permissive)

/**
 * Get or generate presentation template for a known language.
 * Looks up presentation_templates first; if none exists, uses Haiku to
 * generate one in the known language and caches it for future use.
 *
 * @param {string} knownLang - ISO 639-3 language code for the known language
 * @returns {Promise<string>} The presentation template string
 */
// Presentation template lookup/creation lives in presentation-author.cjs now
// (shared with the one-button authoring path). Same behaviour, same cache.
const getOrCreatePresentationTemplate = (knownLang) =>
  presentationAuthor.getOrCreatePresentationTemplate(supabase, knownLang, getLocalisedLangName(knownLang, 'eng'))

// Punctuation-only filter (single source of truth, shared with production-api)
const { isPunctuationOnly } = require('../shared/text-classification.cjs')

// =============================================================================
// CONCURRENCY SETTINGS
// =============================================================================

// Azure TTS S0 (Standard) tier limits:
// - 200 transactions per second (TPS)
// - 20 concurrent connections max
// Default 20 = max concurrency for paid tier
const CONCURRENCY = parseInt(process.env.AUDIO_CONCURRENCY, 10) || 20

// ===========================================================================
// COMPONENTS ARE NEVER INTRODUCED — Tom's ruling, 2026-08-06
// ===========================================================================
// "All the components are now being introduced in the new M-LEGO
//  introductions. Components do NOT get introduced."
//
// Only LEGOs get introductions. An M-LEGO's components are tiling parts of
// one whole thought: the learner absorbs them inside the carrier, and a
// component debut hands the learner no producible intention. The M-LEGO's
// OWN introduction may name its pieces inline ("'x' means y") — that is the
// LEGO's introduction and is fine. A separate per-component introduction is
// not, and this service used to author, TTS and link exactly that.
//
// The `introduce` flag on component rows is NOT the gate. It is not a licence
// to introduce the `true` ones; the ruling is unconditional. Any branch that
// consults `introduce` to decide whether to emit a component introduction is
// the bug, not the flag's value.
//
// Every presentation-authoring path below refuses component rows outright.
// Component known/target clips are still generated — they are tile data, not
// introductions.
const COMPONENTS_NEVER_INTRODUCED =
  'Components are never introduced (Tom, 2026-08-06). Only LEGOs get presentation audio; ' +
  'component rows are tiling parts absorbed inside their carrier M-LEGO.'

/**
 * Hard refusal for any code path that tries to author, generate or link a
 * presentation clip for a `phrase_role = 'component'` row. Throws — a guard
 * that refuses beats a comment asking nicely.
 */
function refuseComponentPresentation(where) {
  throw new Error(`[${where}] ${COMPONENTS_NEVER_INTRODUCED}`)
}

/**
 * Fetch ALL existing audio for a course from course_audio, PAGED — a single
 * select is silently capped at PostgREST's 60,000 rows (see shared/paged-read.cjs).
 * @param {string} courseCode
 * @returns {Set} Set of "normalizedText|language|role" keys for existing audio
 */
async function getExistingAudioSet(courseCode) {
  // Fetch raw `text` column so we can normalize it ourselves — text_normalized
  // may have been written by old code that stripped ?! (we now preserve them)
  const data = await readAllPages(() => supabase
    .from('course_audio')
    .select('id, text, language, role, s3_key, voice_id')
    .eq('course_code', courseCode)
    .not('s3_key', 'like', 'pending/%'))

  // Exact matching only. "emin misin?" and "emin misin" are DIFFERENT audio files
  // because ? changes TTS intonation (question vs statement).
  // normalizeForAudio no longer strips trailing ? — so keys are exact.
  // key -> s3_key of the row that satisfies it. Kept alongside the membership
  // set so a caller can ask storage whether that object is actually there —
  // a DB row is a claim about audio, not proof of it.
  // key → [{ s3_key, voice_id }]. `has(key, wantedVoice)` with a wanted voice
  // answers "is there a clip of this text IN THAT VOICE" — the question a
  // gendered known side has to ask (a male-form line with only a female-voice
  // clip is NOT linkable, it is missing). Without a wanted voice the answer is
  // voice-blind, exactly as before.
  const innerSet = new Map()
  for (const a of (data || [])) {
    const norm = normalizeText(a.text)
    const key = `${norm}|${a.language}|${a.role}`
    if (!innerSet.has(key)) innerSet.set(key, [])
    innerSet.get(key).push({ s3_key: a.s3_key, voice_id: a.voice_id || null })
  }
  const sameVoice = (a, b) => a && b && bareVoiceId(a) === bareVoiceId(b)
  const pick = (key, wantedVoice) => {
    const list = innerSet.get(key)
    if (!list || !list.length) return null
    if (!wantedVoice) return list[0]
    return list.find(c => sameVoice(c.voice_id, wantedVoice)) || null
  }

  const existingSet = {
    has(key, wantedVoice) { return !!pick(key, wantedVoice) },
    s3KeyFor(key, wantedVoice) { const c = pick(key, wantedVoice); return c ? c.s3_key : null },
    get size() { return innerSet.size }
  }
  logger.info(`getExistingAudioSet(${courseCode}): ${data?.length || 0} rows, ${innerSet.size} unique keys`)
  return existingSet
}

// =============================================================================
// PRECIOUS-AUDIO GUARD: origin='human' rows are irreplaceable recordings.
// Every TTS write path must check the upsert conflict key
// (course_code,text_normalized,language,role,voice_id) BEFORE writing — a
// human row must never have its s3_key/origin/voice_id overwritten by TTS.
// (A re-recorded row keeps its original — often TTS — voice_id, so the
// conflict key CAN collide with human audio.) Throws on query failure so a
// transient DB error fails the clip instead of silently clobbering (fail-closed).
// Returns the human row if one occupies the key, else null.
// =============================================================================
// Callers pass normalizeForAudio(text). That is NOT how the row is stored: the
// DB trigger rewrites text_normalized with normalize_text(), which also strips
// a trailing '?'. So an .eq() on the JS form could not see any question-ending
// human recording written since March 2026 — 5,090 of them as of 2026-08-06 —
// and the guard returned null, letting the upsert below flip a human take to
// TTS. The guard now matches EITHER stored convention (see
// services/shared/text-normalize.cjs). Widening what the guard can see is
// strictly more protective: a false positive only skips a TTS render.
//
// 2026-08-06, same reasoning applied to the other two key columns: the guard
// used to .eq() ONE spelling of the language and ONE of the voice, so a human
// take registered under 'en-GB'/'en-GB-SoniaNeural' was invisible to a render
// dispatched as 'eng'/'azure_en-GB-SoniaNeural'. Both predicates now leave SQL
// and are compared canonically in JS, permissively — see identityFieldMatches.
async function humanRowAtAudioKey(courseCode, textNormalized, language, role, voiceId) {
  const keys = audioKeyCandidates(textNormalized)
  // Transient undici "TypeError: fetch failed" blips during 8-hour batch runs
  // were failing ~0.04% of clips AFTER the TTS money was already spent
  // (2026-07-28 batch audit). Retry the read a few times before failing the
  // clip; a persistent error still throws (fail-closed, never clobber).
  let lastError
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { data, error } = await supabase
        .from('course_audio')
        .select('*')
        .eq('course_code', courseCode)
        .in('text_normalized', keys)
        .eq('role', role)
        .eq('origin', 'human')
      if (error) throw new Error(error.message)
      // Both conventions can hold a row for the same text, so this is a list,
      // not maybeSingle(). Any human row here means "precious audio occupies
      // this key" — pick deterministically for a stable log line and rebind.
      const matches = (data || []).filter(row =>
        sameLanguage(language, row.language, true) && sameVoice(voiceId, row.voice_id, true))
      if (!matches.length) return null
      return matches.reduce((best, row) => pickPreferredAudioRow(best, row), null)
    } catch (e) {
      lastError = e
      if (attempt < 3) await new Promise(r => setTimeout(r, attempt * 500))
    }
  }
  throw new Error(`precious-audio guard query failed: ${lastError.message}`)
}

/**
 * Cross-course reuse: a rendered clip of this exact text and language, in ANY
 * voice, in ANY other course, whose S3 object we can point a new row at instead
 * of paying to render it again.
 *
 * ── VOICE-BOUND NOW (Tom, 2026-10-31; 9 Oct: Alessandra's female clips filled Lorenzo's male Italian slots, ~3,400 slots).
 * The paragraph below is the 2026-09-26 any-voice rule, SUPERSEDED: this lookup answers a slot only with a clip whose voice
 * IS the slot's voice, and callers label the new row with the slot's voice, never the clip's. No clip in that voice = a miss,
 * and a miss falls through to rendering via the single route. The veracity_pass filter below is unchanged.
 *
 * ── ANY VOICE (SUPERSEDED, Tom, 2026-09-26 21:31Z, r-2026-09-26-a-recast-applies-to-new-content)
 * A recast applies to NEW content only: if these words exist in this language
 * in any voice anywhere, that clip answers; the cast voice (`voiceId`) is only
 * a preference among hits and the voice of a render when nothing exists. This
 * supersedes the voice-identity key (E1). The same rule runs in the TTS door
 * (services/shared/clip-library.cjs). `opts.voiceBound` restores the old
 * same-voice match for a caller whose speakers are told apart by voice. This is the query the content-addressed design is built
 * on — every miss is a duplicate paid render.
 *
 * It used to .eq() one spelling of language and one of voice, so it could not
 * see a sibling stored under the other spelling; and .limit(1).single() turned
 * "drift produced two rows" into an error the caller discarded as "no sibling",
 * falling straight through to TTS. Both predicates are now canonical JS matches
 * over a small candidate set, and more than one candidate is normal, not fatal.
 *
 * ── NO ROLE (Tom, 2026-09-26 21:45Z) ────────────────────────────────────────
 * "target and known voices are not distinguished AT ALL — a voice's phrase is
 * matched to the voice and the text and the language and NO ROLE; the app
 * plays the voices at different speeds." A clip recorded as known in one course
 * answers a target slot in another, and vice versa. This function takes no role
 * and reads no row's role; the only tie-break is the preferred voice (then this
 * course's own row, which writes nothing, then id). The crossRole switch and
 * the Azure baked-speed gate (isSpeedTrustedVoice) are gone with it. The one
 * exception is keyed on the SLOT, not the row: an intro slot passes
 * `ownCourseOnly` (Tom, 2026-08-07, intros rendered fresh).
 *
 * Strict matching (no permissive branch): a false positive here would link the
 * WRONG audio to a learner-facing slot.
 *
 * @param {object} [opts]
 * @param {string[]} [opts.excludeS3Keys]  objects this caller must not be handed
 *                                         back — the repair paths pass the bytes
 *                                         they are replacing, so a re-render
 *                                         request can never be answered with the
 *                                         very clip it was asked to replace.
 */
async function findSiblingCourseClip(courseCode, text, language, voiceId, opts = {}) {
  const { excludeS3Keys = [], includeOwnCourse = false, ownCourseOnly = false, readOnly = false } = opts
  // VOICE-BOUND, ALWAYS (Tom, 2026-10-31). There is no opts.voiceBound: a clip answers a slot only when its voice IS the slot's voice.
  // Normalise ONCE. `audioKeyCandidates(normalizeForAudio(text))` collapsed
  // internal whitespace before handing the text to normalizeForDb, whose whole
  // job is to be byte-identical to SQL normalize_text() — which does NOT
  // collapse it. So a row stored with a double space was unreachable by the
  // DB-convention candidate. Measured blast radius when found: 94 rows.
  //
  // includeOwnCourse (job #383): recordings are per LANGUAGE, the course only
  // points at them, so the course asking is just one more course that may
  // already hold the line. Excluding it is what let the eng_for_hin fill loop
  // (job #382) re-render 19,225 of its OWN clips 265,957 times: this lookup
  // could not see them, the 60k-capped linker could not see them either, and
  // every pass paid Cartesia for words already in storage. The fill paths
  // (/generate, /generate-components) ask with it on; the /regenerate-* paths
  // keep the old other-courses-only question.
  // THE CLIP INDEX (services/shared/clip-index.cjs, job #391): one keyed read of
  // public.clip_index for (language, words) across the estate, plus this
  // course's own rows; the paged course_audio question runs only when the index
  // cannot answer in the preferred voice, and what it finds is written through.
  // No per-course scan and no row cap on the hit path. The pick rule below is
  // unchanged — the index only decides which rows are fetched.
  const excluded = new Set(excludeS3Keys.filter(Boolean))
  // The WORDS must match as the linker keys them (normalizeForAudio keeps ?/!):
  // text_normalized's SQL convention strips a trailing '?', so without this a
  // question could be answered with a statement's intonation.
  const want = normalizeForAudio(text)
  const pick = rows => {
    const usable = rows.filter(row =>
      row.s3_key &&
      !String(row.s3_key).startsWith('pending/') &&
      !excluded.has(row.s3_key) &&
      // A clip a check marked failed (veracity_pass false — the tail-click audit marks its failures this way, job #574) is never
      // reused; unchecked (null) and passed clips behave as before. clip-library usableClips and clip-index indexEntryFor say the same.
      row.veracity_pass !== false &&
      (ownCourseOnly ? row.course_code === courseCode : (includeOwnCourse || row.course_code !== courseCode)) &&
      row.text != null && normalizeForAudio(row.text) === want &&
      sameLanguage(language, row.language) &&
      sameVoice(voiceId, row.voice_id))
    // The preferred voice first; then this course's own row (it IS the slot's
    // clip, pointing at it writes nothing); then id, so the answer is stable.
    const rank = row => [sameVoice(voiceId, row.voice_id) ? 0 : 1, row.course_code === courseCode ? 0 : 1]
    usable.sort((a, b) => {
      const ra = rank(a), rb = rank(b)
      return (ra[0] - rb[0]) || (ra[1] - rb[1]) || String(a.id).localeCompare(String(b.id))
    })
    return usable[0] || null
  }
  if (!clipSource) clipSource = clipIndex.supabaseClipSource(supabase, { log: logger, indexedBy: 'phase8:write-through' })
  return clipIndex.resolveClip(clipSource, { text, language, voiceId, courseCode, includeOwnCourse: true, ownCourseOnly, readOnly }, pick)
}
let clipSource = null
/** Tests point phase8's clip lookup at a memory source. */
function useClipSource(source) { clipSource = source }

/**
 * findSiblingCourseClip with the failure mode separated from the miss.
 *
 * Every live caller used to wrap the lookup in `catch {}` and fall straight
 * through to paid TTS, so a broken lookup — a DB blip, a bad canonicalisation,
 * a truncated page — was INDISTINGUISHABLE from "no sibling exists". At estate
 * scale that is the difference between reuse working and reuse having silently
 * stopped working months ago with nothing to see. Falling through to TTS is
 * still the right recovery (you cannot fail a render because a cache lookup
 * broke) but it is now logged, counted and reported.
 *
 * @returns {Promise<{status: 'hit'|'miss'|'error', clip: object|null, error: string|null}>}
 */
const siblingLookupStats = { hits: 0, misses: 0, errors: 0, lastError: null, lastErrorAt: null }

async function lookupSiblingClip(courseCode, text, language, voiceId, opts = {}) {
  try {
    const clip = await findSiblingCourseClip(courseCode, text, language, voiceId, opts)
    if (clip) { siblingLookupStats.hits++; return { status: 'hit', clip, error: null } }
    siblingLookupStats.misses++
    return { status: 'miss', clip: null, error: null }
  } catch (e) {
    siblingLookupStats.errors++
    siblingLookupStats.lastError = e.message
    siblingLookupStats.lastErrorAt = new Date().toISOString()
    logger.error(`[Reuse] LOOKUP FAILED — rendering instead of reusing (${courseCode} "${String(text).slice(0, 40)}"): ${e.message}`)
    return { status: 'error', clip: null, error: e.message }
  }
}

/**
 * The render budget of one fill pass: RUN_SPEND_FACTOR x the characters it
 * planned to render, floored so a tiny pass survives a veracity re-render.
 * charge() is called immediately before every provider call and throws once
 * the budget would be exceeded — the money is never spent. A healthy pass
 * never gets near it; the #382 loop's shape (rendering what already exists,
 * pass after pass) cannot happen inside one pass once reuse holds, so this is
 * the backstop for the render path misbehaving in a way nobody has named yet.
 */
const RUN_SPEND_FACTOR = 1.5
const RUN_SPEND_FLOOR = 2000
/**
 * RENDER-TO-ATTACH BREAKER (job #425). A render exists to fill a slot; one
 * clip usually fills one or more. Past RATIO_WARMUP provider calls, a pass
 * whose calls outnumber the slots it has filled by more than
 * RENDER_ATTACH_RATIO is paying for audio nothing will play — #382's passes
 * 2-37 ran at ~60 renders per slot filled — and it stops. The warm-up absorbs
 * the first batches, whose attaches land after their renders.
 */
const RENDER_ATTACH_RATIO = Number(process.env.PHASE8_RENDER_ATTACH_RATIO) || 1.2
const RATIO_WARMUP = Number(process.env.PHASE8_RATIO_WARMUP) || 64
function runSpendCap(plannedItems, { ceilingChars = Infinity, ratio = RENDER_ATTACH_RATIO, warmup = RATIO_WARMUP } = {}) {
  const planned = (plannedItems || []).reduce((n, i) => n + String(i.text || '').length, 0)
  const ceiling = Number(ceilingChars) > 0 ? Number(ceilingChars) : Infinity
  const cap = { planned, budget: Math.min(ceiling, Math.max(RUN_SPEND_FLOOR, Math.ceil(RUN_SPEND_FACTOR * planned))), spent: 0, renders: 0, tripped: null, tripKind: null }
  cap.charge = (text) => {
    const chars = String(text || '').length
    if (cap.tripped || cap.spent + chars > cap.budget) {
      if (!cap.tripped) { cap.tripKind = 'budget'; cap.tripped = `render budget reached: planned ${planned} chars, spent ${cap.spent}, budget ${cap.budget} (${Number.isFinite(ceiling) && cap.budget === ceiling ? 'caller ceiling' : `${RUN_SPEND_FACTOR}x`})` }
      throw new Error(`spend cap: ${cap.tripped}`)
    }
    cap.spent += chars
    cap.renders++
  }
  // Whether checkProgress(attached) would trip. The route asks this first so it
  // can confirm against a measured count before stopping a pass (job #221·AH).
  cap.wouldTrip = (attached) => !cap.tripped && cap.renders >= warmup && cap.renders > ratio * Math.max(0, attached || 0)
  // Call after each batch with every slot the pass has filled so far.
  cap.checkProgress = (attached) => {
    if (cap.tripped || cap.renders < warmup) return
    if (cap.renders > ratio * Math.max(0, attached || 0)) {
      cap.tripKind = 'render-attach'
      cap.tripped = `render/attach breaker: ${cap.renders} provider calls have filled ${attached || 0} slots (limit ${ratio}x) — this pass is rendering audio nothing points at`
    }
  }
  // A door refusal (services/shared/tts-spend-guard.cjs) stops the whole pass:
  // every later item would be refused too, and the reason is a human's to read.
  cap.noteGuardRefusal = (message) => {
    if (cap.tripped) return
    cap.tripKind = 'spend-guard'
    cap.tripped = `door spend guard refused: ${String(message).slice(0, 300)}`
  }
  return cap
}
/**
 * NO BUDGET, NO PAID PASS (job #430). #425 let /generate run with budgetChars
 * absent, and absent meant Infinity — the caller who forgot was the caller
 * with no bound at all. Now a pass that would send more than
 * SMALL_PASS_BUDGET_CHARS to a provider is refused (400 BUDGET_REQUIRED) unless
 * the caller names its budget; a pass that small (a handful of re-renders from
 * the dashboard) runs under that small budget, and says so in its response.
 * The default is capped in code so an env var cannot turn it back into
 * "unbounded".
 */
const SMALL_PASS_BUDGET_CHARS = Math.min(20000, Number(process.env.PHASE8_SMALL_PASS_BUDGET_CHARS) || 5000)
function resolvePassBudget(requested, plannedChars) {
  const n = Number(requested)
  if (requested !== undefined && requested !== null && requested !== '') {
    if (!(n > 0) || !Number.isFinite(n)) return { ok: false, error: `budgetChars must be a positive number of characters (got ${JSON.stringify(requested)})` }
    return { ok: true, budgetChars: Math.floor(n), defaulted: false }
  }
  if (plannedChars <= SMALL_PASS_BUDGET_CHARS) return { ok: true, budgetChars: SMALL_PASS_BUDGET_CHARS, defaulted: true }
  return { ok: false, error: `this pass would send up to ${plannedChars} characters to a TTS provider and no budgetChars was given — every paid pass above ${SMALL_PASS_BUDGET_CHARS} characters needs an explicit budget (use tools/render-driver.cjs, or POST budgetChars)` }
}
const isSpendGuardRefusal = (err) => /TTS spend guard \(402\)/.test(String(err?.message || err))

// role → [table, text column, FK column] for every text-keyed slot.
const TEXT_SLOT_COLUMNS = {
  known:   [['course_practice_phrases', 'known_text', 'known_audio_id'], ['course_legos', 'known_text', 'known_audio_id'], ['course_seeds', 'known_text', 'known_audio_id']],
  target1: [['course_practice_phrases', 'target_text', 'target1_audio_id'], ['course_legos', 'target_text', 'target1_audio_id'], ['course_seeds', 'target_text', 'target1_audio_id']],
  target2: [['course_practice_phrases', 'target_text', 'target2_audio_id'], ['course_legos', 'target_text', 'target2_audio_id'], ['course_seeds', 'target_text', 'target2_audio_id']],
}

/**
 * MEASURED FILLS (job #221·AH, 2026-11-11). The render/attach breaker's own
 * tally is attributed: each render counts the slots attachClipToNullSlots can
 * tie to its clip by EXACT text. Slots filled any other way — the
 * audio_autolink trigger matching on normalize_text (a spelling variant of the
 * line), a sibling clip of the same normalised words, the paged linker — are
 * filled but not attributed. On ara_eg/ara_lb (prod warm-up 400) every pass
 * stopped at exactly 400 calls with 68–88 slots attributed while the course
 * really was filling. So before the breaker stops a pass it MEASURES: the
 * course's empty text slots in the pass's roles, now vs at pass start. The
 * count is course-wide, so a concurrent edit that ADDS empty rows (or nulls
 * links) can only make it read low (the safe direction). The UNSAFE direction
 * is another writer FILLING or DELETING empty slots on the same course
 * mid-pass (a second /generate on that course — the route has no busy guard —
 * a link-clip, a phrase batch-delete): those read as this pass's fills and can
 * hold the breaker open on a pass that attaches nothing. In that case only the
 * run budget (runSpendCap.charge) stops the pass. It is only taken when the
 * breaker is about to trip, so a healthy pass pays nothing for it. Returns
 * null if any count fails — the breaker then falls back to its attributed
 * tally, unchanged (it trips as before).
 */
async function countEmptyTextSlots(courseCode, roles) {
  let total = 0
  for (const role of new Set(roles || [])) {
    for (const [table, , audioCol] of (TEXT_SLOT_COLUMNS[role] || [])) {
      const { count, error } = await supabase.from(table).select(audioCol, { count: 'exact', head: true }).eq('course_code', courseCode).is(audioCol, null)
      if (error || typeof count !== 'number') return null
      total += count
    }
  }
  return total
}

/**
 * Attach an existing clip to every still-NULL slot carrying exactly this text in
 * this role. Direct, so the attach never depends on a later whole-course linker
 * pass being able to see the clip. Rows spelt differently but normalising to
 * the same key are left to the (paged) linker that closes every pass.
 * Returns the number of slots filled. Never overwrites a filled slot.
 */
async function attachClipToNullSlots(courseCode, text, role, audioId) {
  let attached = 0
  for (const [table, textCol, audioCol] of (TEXT_SLOT_COLUMNS[role] || [])) {
    const { data, error } = await supabase
      .from(table)
      .update({ [audioCol]: audioId })
      .eq('course_code', courseCode)
      .eq(textCol, text)
      .is(audioCol, null)
      .select(audioCol)
    if (error) { logger.warn(`[ReuseGuard] attach ${table}.${audioCol} failed: ${error.message}`); continue }
    attached += (data || []).length
  }
  // THE audio_autolink TRIGGER (AFTER INSERT ON course_audio) has usually filled
  // the slots in the very statement that inserted the clip, so the NULL-only
  // update above finds nothing left to fill. That is a slot FILLED, not a
  // render nothing points at: count the slots already pointing at this clip.
  // Without this the render/attach breaker read 402 calls vs 209 slots on
  // por_for_eng (job #355, 2026-10-09) while every one of the clips was
  // referenced, and stopped healthy passes.
  if (attached === 0) {
    for (const [table, textCol, audioCol] of (TEXT_SLOT_COLUMNS[role] || [])) {
      const { data, error } = await supabase.from(table).select(audioCol).eq('course_code', courseCode).eq(textCol, text).eq(audioCol, audioId)
      if (!error) attached += (data || []).length
    }
  }
  return attached
}

/**
 * Whether an existing clip already IS this slot's row, so pointing at it writes
 * nothing. This is about the WRITE, not the lookup: the clip was chosen with no
 * regard to role, and a clip another slot type recorded still answers — it just
 * gets a pointer row filed under the slot being filled (course_audio's unique
 * key carries the slot, so it cannot be the same row).
 */
function isThisSlotsOwnRow(clip, courseCode, slot) {
  return clip.course_code === courseCode && clip.role === slot
}

/**
 * Per-request reuse switches, honoured identically by every render path.
 *
 *   reuse: false      render fresh, ask the store nothing. The escape hatch for
 *                     "I want NEW bytes", e.g. an operator who believes every
 *                     existing take of this line is bad.
 *
 * There is no role switch: known and target are not told apart (Tom,
 * 2026-09-26 21:45Z), so the old `crossRole: false` escape hatch is gone and a
 * body that still sends it is ignored.
 *
 * Default ON, because a cache miss is the only reason to occupy the xAI
 * queue and that is the whole point of A-137.
 */
function reuseOptsFromRequest(req) {
  const body = (req && req.body) || {}
  return { enabled: body.reuse !== false }
}

/**
 * The counters every render path reports, so "reuse is working" is a number and
 * not a belief. `lookupErrors` is the one that used to be invisible.
 */
function newReuseCounters() {
  // ownCourse: items answered by this course's own existing row — no render, no write (job #383).
  return { reused: 0, lookupErrors: 0, linkErrors: 0, ownCourse: 0 }
}

/**
 * ONE clip's A-137 reuse step, shared by every render path that is not the bulk
 * generator: ask the store for (language, text, voice) across every other
 * course, and if it is there, point this course's row at the SAME S3 object
 * instead of occupying the xAI queue to make an identical one.
 *
 * Physical sharing is already the estate's doctrine, not an invention here —
 * services/shared/clone-copy-index.cjs: "logical ownership is per-course …
 * PHYSICAL storage is shared", safe because canonical mastered/<uuid>.mp3
 * objects are write-once.
 *
 * The verdict travels with the bytes. A reused clip is the SAME object the
 * veracity gate already passed in the source course, so its veracity_* columns
 * are copied rather than cleared or re-asserted — the alternative is a row
 * carrying its OLD bytes' verdict next to new bytes, which is worse than none.
 *
 * @param {object} a
 * @param {string[]} [a.excludeS3Keys]  bytes this caller is replacing. A repair
 *        must never be answered with the very object it was asked to replace.
 * @param {string} [a.updateRowId]  update this existing row in place instead of
 *        upserting a new one (the repair/revoice shape).
 * @returns {Promise<null|object>} the linked row info, or null to render —
 *          null covers miss, disabled, lookup failure AND link failure, all of
 *          which are counted on `counters` and logged before returning.
 */
async function reuseSiblingIntoCourse({
  courseCode, text, language, role, voiceId,
  legoId = null, updateRowId = null, excludeS3Keys = [],
  counters = null, opts = {}, label = 'Reuse', extraColumns = null,
  lookupOpts = null, readOnly = false,
}) {
  if (opts.enabled === false) return null
  if (!voiceId || !text) return null

  const lookup = await lookupSiblingClip(courseCode, text, language, voiceId, {
    excludeS3Keys,
    ownCourseOnly: role === 'presentation',
    ...(lookupOpts || {}),
    readOnly,
  })
  if (lookup.status === 'error') { if (counters) counters.lookupErrors++; return null }
  const sibling = lookup.clip
  if (!sibling?.s3_key) return null

  // The route's own-course hit: the slot's row already points at this clip, so
  // there is nothing to write. readOnly (a dry run) never writes either.
  const isOwnSlot = sibling.course_code === courseCode && sibling.role === role && sibling.id
  if (readOnly || isOwnSlot) {
    return { audioId: sibling.id || null, s3Key: sibling.s3_key, durationMs: sibling.duration_ms, wordBoundaries: sibling.word_boundaries || null, fromRole: sibling.role, crossedRole: sibling.role !== role, voiceId, written: false }
  }

  const payload = {
    // The slot's voice. Reuse is voice-bound, so the clip's voice IS this voice; never copy a label off the clip.
    voice_id: tryCanonicalClipVoiceId(voiceId) || voiceId,
    origin: 'tts',
    s3_key: sibling.s3_key,
    duration_ms: sibling.duration_ms,
    word_boundaries: sibling.word_boundaries || null,
    veracity_checked_at: sibling.veracity_checked_at ?? null,
    veracity_pass: sibling.veracity_pass ?? null,
    veracity_reason: sibling.veracity_reason ?? null,
    veracity_cer: sibling.veracity_cer ?? null,
    veracity_attempts: sibling.veracity_attempts ?? null,
    veracity_checker: sibling.veracity_checker ?? null,
  }

  if (extraColumns) Object.assign(payload, extraColumns)

  let row, error
  if (updateRowId) {
    ;({ data: row, error } = await supabase
      .from('course_audio')
      .update(payload)
      .eq('id', updateRowId)
      .select('id')
      .single())
  } else {
    ;({ data: row, error } = await supabase
      .from('course_audio')
      .upsert({
        course_code: courseCode,
        text,
        text_normalized: normalizeForAudio(text),
        language,
        role,
        lego_id: legoId,
        ...payload,
      }, { onConflict: 'course_code,text_normalized,language,role,voice_id' })
      .select('id')
      .single())
  }

  if (error || !row) {
    // Still no audio for this slot, so rendering is the right recovery — but it
    // is a FAILURE, not a miss, and it says so.
    logger.warn(`[${label}] link of sibling ${sibling.s3_key} failed (${error?.message || 'no row'}) — rendering instead`)
    if (counters) counters.linkErrors++
    return null
  }

  if (counters) counters.reused++
  logger.info(`[${label}] reused sibling clip for ${role} "${String(text).slice(0, 40)}" → ${sibling.s3_key} (no render)`)
  return {
    audioId: row.id,
    s3Key: sibling.s3_key,
    durationMs: sibling.duration_ms,
    wordBoundaries: sibling.word_boundaries || null,
    fromRole: sibling.role,
    crossedRole: sibling.role !== role,
  }
}

/**
 * Check whether presentation text has been generated for all new LEGOs and
 * component phrases in the release window. Used to gate `/generate` — the
 * separate "Generate Missing Presentation Text" step (POST /regenerate-presentations)
 * must run first so that each LEGO/component has a row in course_audio with
 * its presentation text (pending or generated). `/generate` then only TTSes,
 * never invents text on the fly.
 *
 * @param {string} courseCode
 * @param {number} releaseTarget - Max seed number
 * @returns {Promise<{ready: boolean, missingLegoPresentations: number, missingComponentPresentations: number, totalMissing: number}>}
 */
async function checkPresentationReadiness(courseCode, releaseTarget, seeds = null) {
  const scopeSeeds = (Array.isArray(seeds) && seeds.length) ? seeds : null
  // 1) New LEGOs (is_new=true) within release_target
  let newLegosQ = supabase
    .from('course_legos')
    .select('lego_id, presentation_audio_id')
    .eq('course_code', courseCode)
    .eq('is_new', true)
    .lte('seed_number', releaseTarget)
  if (scopeSeeds) newLegosQ = newLegosQ.in('seed_number', scopeSeeds)
  const { data: newLegos } = await newLegosQ

  // 2) All presentation rows in course_audio for this course
  //    (pending OR generated — both count as "ready", since /generate will TTS pending ones)
  const presRows = await readAllPages(() => supabase
    .from('course_audio')
    .select('id, lego_id, text_normalized')
    .eq('course_code', courseCode)
    .eq('role', 'presentation'))

  const legoIdsWithPres = new Set((presRows || []).map(p => p.lego_id).filter(Boolean))

  // A LEGO is ready iff it has presentation_audio_id bound OR a presentation
  // course_audio row by lego_id (which /generate will pick up and process).
  let missingLegoPresentations = 0
  for (const lego of (newLegos || [])) {
    if (lego.presentation_audio_id) continue
    if (legoIdsWithPres.has(lego.lego_id)) continue
    missingLegoPresentations++
  }

  // 3) Component phrases — ALWAYS ZERO. A component without a presentation
  //    clip is not "missing" anything: components are never introduced (Tom,
  //    2026-08-06), so there is nothing for /regenerate-presentations to make
  //    and nothing for this gate to hold /generate on. This block used to
  //    count introduce:true components with a null presentation_audio_id and
  //    report them as missing — the gate that made the violation a
  //    prerequisite for release.
  const missingComponentPresentations = 0

  const totalMissing = missingLegoPresentations + missingComponentPresentations
  return {
    ready: totalMissing === 0,
    missingLegoPresentations,
    missingComponentPresentations,
    totalMissing
  }
}

/**
 * Unified audio needs detection. Single source of truth for /plan, /generate, /needs.
 *
 * 1. Finds all slots (phrases/LEGOs/seeds) with NULL audio_id
 * 2. Checks if matching audio exists in course_audio (can be linked without TTS)
 * 3. Adds pending presentation rows (role='presentation' AND s3_key LIKE 'pending/%') to toGenerate
 * 4. Returns: toLink (audio exists, just bind), toGenerate (needs TTS), readyForGenerate (presentations done?)
 *
 * Pure read — no side effects, no DB writes.
 *
 * @param {string} courseCode
 * @param {number} releaseTarget - Max seed number
 * @param {object} course - Course record with known_lang, target_lang
 * @returns {Promise<{toLink: number, toGenerate: Array, toCopy: Array, stats: object, readyForGenerate: boolean, presentationStatus: object}>}
 */
/**
 * "Clone once, copy everywhere" — language-scoped, not direction-scoped
 * (Tom's ruling). An English clip is an English clip whether it's known-side
 * audio in a X_for_eng course or target-side audio in eng_for_X: same voice,
 * same text, same content. So this splits toGenerate into toCopy for BOTH:
 *   - known-role items,            when course.known_lang === 'eng'
 *   - target1/target2-role items,  when course.target_lang === 'eng'
 * (never both — a course's known_lang and target_lang are never both 'eng').
 * Role is NOT part of the match key (see clone-copy-match.cjs) — a match
 * found in another course's target1 row can satisfy this course's known
 * slot, and vice versa.
 *
 * Read-only (queries course_audio/voices/courses) — getAudioNeeds must stay
 * side-effect-free, so this only classifies; the actual row-insert happens
 * in /generate, never in a plan/needs read.
 *
 * Not hardcoded to the xAI clone specifically — it checks whichever voice_id
 * this course has configured for its English-bearing role(s), so it's a
 * no-op for courses still on a non-clone voice, and activates automatically
 * once a course's voice_config points that role at the clone (gfzdpspr5fdp,
 * Tom's estate-wide English voice). Refuses to source from a voice whose
 * engine isn't verified speed-invariant at render (buildSourceIndex's
 * isTrusted1xEngine check) — legacy Azure clips may have a non-1x rate
 * baked in and can't be verified after the fact, so they're never silently
 * used as canonical sources.
 */
async function classifyEnglishCopyBucket(courseCode, course, uniqueToGenerate) {
  const englishRoles = course.known_lang === 'eng' ? ['known']
    : course.target_lang === 'eng' ? ['target1', 'target2']
    : []
  if (!englishRoles.length) return { toGenerate: uniqueToGenerate, toCopy: [] }

  const englishItems = uniqueToGenerate.filter(i => englishRoles.includes(i.role))
  if (!englishItems.length) return { toGenerate: uniqueToGenerate, toCopy: [] }

  const toCopy = []
  const copyKeys = new Set()
  for (const role of englishRoles) {
    const roleItems = englishItems.filter(i => i.role === role)
    const voiceId = course.voice_config?.voices?.[role]?.voiceId
    // Raw for the source index + decideCopy (those read live rows and the
    // `voices` registry, both of which still hold the config's own spelling);
    // canonical only for the row executeCopyBucket writes.
    const voiceProvider = course.voice_config?.voices?.[role]?.provider
    if (!roleItems.length || !voiceId) continue

    const texts = roleItems.map(i => normalizeText(i.text))
    const { index: sourceIndex, trusted, engine } = await buildSourceIndex(supabase, { voiceId, language: 'eng', texts })
    if (!trusted) {
      logger.info(`classifyEnglishCopyBucket(${courseCode}): voice=${voiceId} (role=${role}) engine=${engine || 'unknown'} not verified speed-invariant at render — skipping copy bucket for this role`)
      continue
    }
    if (!sourceIndex.size) continue

    for (const item of roleItems) {
      const decision = decideCopy({ text: item.text, language: item.language, voiceId, courseCode, role }, sourceIndex)
      if (decision.action === 'COPY') {
        toCopy.push({ ...item, voiceId, voiceProvider, copySource: decision.source })
        copyKeys.add(`${normalizeText(item.text)}|${item.language}|${item.role}`)
      }
    }
  }
  if (!toCopy.length) return { toGenerate: uniqueToGenerate, toCopy: [] }

  const toGenerate = uniqueToGenerate.filter(i => !copyKeys.has(`${normalizeText(i.text)}|${i.language}|${i.role}`))
  logger.info(`classifyEnglishCopyBucket(${courseCode}): ${toCopy.length} English item(s) copyable from another course/role's audio`)
  return { toGenerate, toCopy }
}

/**
 * Execute the copy bucket produced by classifyEnglishCopyBucket: for each
 * item, insert an owned course_audio row for this course pointing at the
 * SAME s3_key as the source (SHARED physical storage — logical ownership is
 * per-course, physical storage is not). This NEVER copies/writes S3 bytes —
 * the immutability rule (canonical mastered/<uuid>.mp3 objects are
 * write-once; a re-master mints a new key and repoints rows explicitly) is
 * what makes sharing a key across courses safe. The upsert is insert-or-noop
 * (ignoreDuplicates) so a race can never repoint an existing owned row.
 * Only called from the /generate write path, never from /plan or /needs
 * (which must stay pure reads) — this is where "copy first, TTS only the
 * remainder" actually happens. Row deletion (not implemented here) never
 * needs to touch the S3 object — course-level operations only ever delete
 * rows, never canonical objects (no refcounting, by design).
 */
async function executeCopyBucket(courseCode, knownLang, toCopy) {
  let copied = 0
  let failed = 0
  for (const item of toCopy) {
    try {
      const { error } = await supabase
        .from('course_audio')
        .upsert({
          course_code: courseCode,
          text: item.text,
          text_normalized: normalizeForAudio(item.text),
          // Identity columns, canonical. A throw here fails this one copy (the
          // catch below logs it) rather than writing a spelling nothing can find.
          language: canonicalLanguage(item.language || knownLang),
          role: item.role,
          voice_id: canonicalClipVoiceId(item.voiceId, item.voiceProvider),
          origin: 'tts',
          s3_key: item.copySource.s3Key, // SHARED physical object — never a new copy
          duration_ms: item.copySource.durationMs,
          file_size_bytes: item.copySource.fileSizeBytes,
          word_boundaries: item.copySource.wordBoundaries,
          // text_stripped is a GENERATED column — writing it fails every copy
          // ("cannot insert a non-DEFAULT value"); the DB derives it from text.
          lego_id: null,
        }, { onConflict: 'course_code,text_normalized,language,role,voice_id', ignoreDuplicates: true })
      if (error) throw new Error(error.message)
      copied++
    } catch (e) {
      failed++
      logger.error(`executeCopyBucket: failed to copy "${(item.text || '').substring(0, 40)}" for ${courseCode} from ${item.copySource?.courseCode}: ${e.message}`)
    }
  }
  return { copied, failed }
}

/**
 * The set of languages recorded by humans, never by TTS.
 *
 * TWO SOURCES, UNIONED, AND THE DIRECTION MATTERS.
 *
 * 1. services/shared/human-voice-courses.cjs — the hard floor. Welsh, Breton and
 *    Pennsylvania Dutch are there by explicit owner rulings (2026-07-25,
 *    2026-07-27, 2026-08-13, 2026-08-14) and that file says, deliberately, that
 *    there is NO runtime bypass: putting one of them back in a render queue is a
 *    code change signed off by Tom, and nothing cheaper counts.
 *
 * 2. language_recording_policy.human_only — the new per-language flag (Tom,
 *    2026-08-14), so a language we decide we have no TTS voice for can be turned
 *    on from the admin surface without a deploy.
 *
 * The flag is strictly ADDITIVE: it can only ever ADD a language to human-only,
 * never remove one the hard floor names. If it could subtract, then a stray
 * toggle — or a bad row — would quietly resurrect the exact ~23,442-clip Welsh
 * render the 2026-08-13 recount proposed, over 91% already-human-recorded texts.
 * Tom asked for one control surface, not for a weaker guarantee.
 *
 * Cached for a minute: /generate asks per course, and the answer only changes
 * when a human flips a flag.
 */
let _humanOnlyCache = { at: 0, set: null }
async function getHumanOnlyLanguages() {
  const now = Date.now()
  if (_humanOnlyCache.set && now - _humanOnlyCache.at < 60_000) return _humanOnlyCache.set

  // The hard floor, canonicalised so 'cym_n'/'cym_s' collapse onto 'cym'.
  const floor = new Set()
  for (const l of HUMAN_VOICE_TARGET_LANGS) floor.add(tryCanonicalLanguage(l) || l)

  try {
    const { data, error } = await supabase
      .from('language_recording_policy')
      .select('language')
      .eq('human_only', true)
    if (error) throw error
    for (const r of (data || [])) floor.add(r.language)
  } catch (e) {
    // The floor still applies — only the additive half is lost, and it is
    // logged rather than swallowed.
    logger.error(`getHumanOnlyLanguages: could not read language_recording_policy (${e.message}) — falling back to the hard-coded floor only`)
  }

  _humanOnlyCache = { at: now, set: floor }
  return floor
}

async function getAudioNeeds(courseCode, releaseTarget, course, forceGenerate = false, seeds = null) {
  const PAGE_SIZE = 1000
  // Optional incremental scope: when `seeds` is a non-empty array, every query is
  // restricted to those seed numbers. Default (null) = full-course behaviour, unchanged.
  const scopeSeeds = (Array.isArray(seeds) && seeds.length) ? seeds : null
  const seedOf = (legoId) => { const m = /S(\d+)L/.exec(legoId || ''); return m ? parseInt(m[1], 10) : null }

  // Step 1: Find all unlinked slots (NULL audio_id)
  const slotDefs = [
    { table: 'course_practice_phrases', textCol: 'known_text', audioCol: 'known_audio_id', lang: course.known_lang, role: 'known' },
    { table: 'course_practice_phrases', textCol: 'target_text', audioCol: 'target1_audio_id', lang: course.target_lang, role: 'target1' },
    { table: 'course_practice_phrases', textCol: 'target_text', audioCol: 'target2_audio_id', lang: course.target_lang, role: 'target2' },
    { table: 'course_legos', textCol: 'known_text', audioCol: 'known_audio_id', lang: course.known_lang, role: 'known' },
    { table: 'course_legos', textCol: 'target_text', audioCol: 'target1_audio_id', lang: course.target_lang, role: 'target1' },
    { table: 'course_legos', textCol: 'target_text', audioCol: 'target2_audio_id', lang: course.target_lang, role: 'target2' },
    { table: 'course_seeds', textCol: 'known_text', audioCol: 'known_audio_id', lang: course.known_lang, role: 'known', statusFilter: 'released' },
    { table: 'course_seeds', textCol: 'target_text', audioCol: 'target1_audio_id', lang: course.target_lang, role: 'target1', statusFilter: 'released' },
    { table: 'course_seeds', textCol: 'target_text', audioCol: 'target2_audio_id', lang: course.target_lang, role: 'target2', statusFilter: 'released' },
  ]

  const unlinked = [] // { text, lang, role, table }
  let ungeneratable = 0

  for (const slot of slotDefs) {
    let offset = 0
    let hasMore = true
    while (hasMore) {
      let query = supabase
        .from(slot.table)
        .select(slot.textCol)
        .eq('course_code', courseCode)
        .is(slot.audioCol, null)
        .lte('seed_number', releaseTarget)
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)

      if (slot.statusFilter) {
        query = query.eq('status', slot.statusFilter)
      }
      if (scopeSeeds) {
        query = query.in('seed_number', scopeSeeds)
      }

      const { data, error } = await query
      if (error) throw error

      for (const row of (data || [])) {
        const text = row[slot.textCol]
        if (isPunctuationOnly(text)) {
          ungeneratable++
          continue
        }
        unlinked.push({ text, lang: slot.lang, role: slot.role, table: slot.table })
      }

      hasMore = (data || []).length === PAGE_SIZE
      offset += PAGE_SIZE
    }
  }

  // Also check presentation audio (uses lego_id, not text matching)
  let newLegosQuery = supabase
    .from('course_legos')
    .select('lego_id, known_text, target_text, seed_number, presentation_audio_id')
    .eq('course_code', courseCode)
    .eq('is_new', true)
    .lte('seed_number', releaseTarget)
  if (scopeSeeds) newLegosQuery = newLegosQuery.in('seed_number', scopeSeeds)
  const { data: newLegos } = await newLegosQuery

  const rawPresentations = await readAllPages(() => supabase
    .from('course_audio')
    .select('id, lego_id, s3_key')
    .eq('course_code', courseCode)
    .eq('role', 'presentation'))
  const legoIdsWithPresentation = new Set(
    (rawPresentations || []).filter(p => !p.s3_key || !p.s3_key.startsWith('pending/')).map(p => p.lego_id).filter(Boolean)
  )
  // Intros needing NEW text (no FK, no real audio row, no pending text row):
  // authored (frame judgment) inside /generate — no separate stage. Legos that
  // still carry a pending/% text row are covered by Step 3 below until the
  // pending-row purge; don't double-author them.
  const legoIdsWithPendingPres = new Set(
    (rawPresentations || []).filter(p => p.s3_key && p.s3_key.startsWith('pending/')).map(p => p.lego_id).filter(Boolean)
  )
  let missingPresentation = 0
  const toAuthor = []
  // HUMAN-AUTHORED LINES (Kai, 2026-09-21, job #506). A marked LEGO is never
  // authored from the template or the frame judge: its words come from the
  // mark, and every marked LEGO in scope gets a line in humanAuthoredReport so
  // the caller can say what happened to it. If the marks cannot be read we do
  // not guess — the staleness purge below is skipped for the run (a purge that
  // cannot tell a human's line from a stale template row must not run).
  let presentationMarks = new Map()
  let marksUnreadable = null
  try {
    presentationMarks = await humanAuthored.loadMarks(supabase, courseCode)
  } catch (markErr) {
    marksUnreadable = markErr.message
    logger.warn(`getAudioNeeds(${courseCode}): human-authored presentation marks unreadable (${markErr.message}) — no pending-presentation purge this run`)
  }
  const humanAuthoredReport = []
  for (const lego of (newLegos || [])) {
    if (!lego.presentation_audio_id && !legoIdsWithPresentation.has(lego.lego_id)) {
      missingPresentation++
      if (presentationMarks.has(lego.lego_id)) continue  // its words come from the mark — see Step 3b
      if (!legoIdsWithPendingPres.has(lego.lego_id) && !isPunctuationOnly(lego.known_text)) {
        toAuthor.push({
          lego_id: lego.lego_id,
          chunk: lego.known_text,
          form: lego.target_text,
          seed_number: lego.seed_number
        })
      }
    }
  }
  // Frame-B context = the parent seed sentence
  const authorSeedNums = [...new Set(toAuthor.map(t => t.seed_number).filter(n => n != null))]
  if (authorSeedNums.length) {
    const seedTexts = new Map()
    for (let i = 0; i < authorSeedNums.length; i += 200) {
      const { data: seedRows } = await supabase
        .from('course_seeds')
        .select('seed_number, known_text')
        .eq('course_code', courseCode)
        .in('seed_number', authorSeedNums.slice(i, i + 200))
      for (const r of (seedRows || [])) seedTexts.set(r.seed_number, r.known_text)
    }
    for (const t of toAuthor) t.seed = seedTexts.get(t.seed_number) || null
  }

  // NO COMPONENT INTROS. This block used to queue one presentation text per
  // introduce:true component for authoring and TTS — the machine that made
  // every component into its own introduction. Components are never
  // introduced (Tom, 2026-08-06), so there are no component intro slots and
  // nothing to author. `introduce: true` is not a licence: the flag was never
  // the gate. Kept as a named zero because the slot maths below reads it.
  const componentIntroSlots = 0

  // Step 2: Check which unlinked items have existing audio (can be linked without TTS)
  // If forceGenerate is true, skip this check — treat everything as needing TTS.
  // Used when link step ran but linked 0 (normalization mismatch prevents linking).
  const existingSet = forceGenerate
    ? { has: () => false, s3KeyFor: () => null, get size() { return 0 } }
    : await getExistingAudioSet(courseCode)

  // A slot whose text already has a row is UNLINKED, not missing — but only if
  // the object that row names is really in storage. Storage is asked here, on
  // the linkable set only (bounded, usually tens), so "missing" on the
  // dashboard means "no audio exists", never "the row was never bound".
  // Gendered known languages: a known slot is linkable only if a clip exists
  // in the voice its TEXT resolves to. Null context = voice-blind, as before.
  const needsGenderCtx = await knownGenderContextFor(courseCode, (course.voice_config || {}).voices || {})
  // THE NEEDS PASS ASKS THE SAME QUESTION THE RELINK GATE ASKS (2026-09-25, job
  // #181·I). The gate (linkAudioIds → isRelinkAllowed) refuses a clip whose
  // voice is not the one the role resolves to; until this line the needs pass
  // asked a voice-blind question for every non-gendered role, so a NULL slot
  // whose only clip was in a retired voice was "linkable" here, refused there,
  // and never rendered — eng_for_hin carried 2,152 such slots (1,068 target1,
  // 1,038 target2, 46 known) across every fill pass since the voice changes.
  // Same resolver as the gate (relink-voice-guard resolveVoices); a role with
  // no configured voice stays voice-blind, exactly as before.
  const wantedRoleVoices = resolveVoices(course)
  const linkable = []      // { text, lang, role, key, s3Key }
  const toGenerate = []
  for (const item of unlinked) {
    const key = `${normalizeText(item.text)}|${item.lang}|${item.role}`
    const wantedVoice = (needsGenderCtx ? knownVoiceIdForClip(needsGenderCtx, { role: item.role, text: item.text }) : null) || wantedRoleVoices[item.role] || null
    if (existingSet.has(key, wantedVoice)) {
      linkable.push({ ...item, key, s3Key: existingSet.s3KeyFor(key, wantedVoice) })
    } else {
      toGenerate.push({ text: item.text, language: item.lang, role: item.role })
    }
  }

  // HEAD once per distinct object, not once per slot.
  const storageVerdicts = new Map()
  const distinctKeys = [...new Set(linkable.map(l => l.s3Key).filter(Boolean))]
  await processInParallel(distinctKeys, async (s3Key) => {
    storageVerdicts.set(s3Key, await s3ObjectExists(s3Key))
  }, 20)

  let toLinkCount = 0
  let storageBroken = 0
  const brokenBreakdown = { known: 0, target1: 0, target2: 0 }
  const linkableBreakdown = { known: 0, target1: 0, target2: 0 }
  for (const item of linkable) {
    if (item.s3Key && storageVerdicts.get(item.s3Key) === false) {
      // The row claims audio the bucket doesn't have. Truly missing, and worse
      // than an unbound slot — say so instead of promising a free link.
      storageBroken++
      if (brokenBreakdown[item.role] !== undefined) brokenBreakdown[item.role]++
      toGenerate.push({ text: item.text, language: item.lang, role: item.role })
      continue
    }
    toLinkCount++
    if (linkableBreakdown[item.role] !== undefined) linkableBreakdown[item.role]++
  }
  if (storageBroken) {
    logger.warn(`getAudioNeeds(${courseCode}): ${storageBroken} linkable slot(s) point at a course_audio row whose S3 object is gone — counted as missing, not linkable`)
  }

  if (forceGenerate) {
    logger.info(`getAudioNeeds: forceGenerate=true, all ${unlinked.length} unlinked items classified as to-generate`)
  }

  // Step 3: Pending presentation rows — concrete texts in course_audio waiting for TTS.
  // These were created by /regenerate-presentations (the "Generate Missing Presentation Text"
  // button) and have s3_key LIKE 'pending/%'. /generate will TTS them.
  const pendingPresRowsRaw = await readAllPages(() => supabase
    .from('course_audio')
    .select('id, text, language, voice_id, lego_id')
    .eq('course_code', courseCode)
    .eq('role', 'presentation')
    .like('s3_key', 'pending/%'))
  // Scope pending presentations to the requested seeds.
  // LEGO presentations: parse seed from lego_id. Component presentations have
  // lego_id=null, so scope them by matching their "as in — '<parent>'" context to
  // a LEGO known_text in the scoped seeds — otherwise orphaned/other-seed component
  // presentations (lego_id=null) leak into EVERY scoped run and hog it.
  let scopedKnownSet = null
  if (scopeSeeds) {
    const { data: scopedLegos } = await supabase
      .from('course_legos').select('known_text')
      .eq('course_code', courseCode).in('seed_number', scopeSeeds)
    scopedKnownSet = new Set((scopedLegos || []).map(l => l.known_text))
  }
  const pendingPresRows = scopeSeeds
    ? (pendingPresRowsRaw || []).filter(r => {
        if (r.lego_id != null) return scopeSeeds.includes(seedOf(r.lego_id))
        const m = /as in — '([^']+)'/.exec(r.text || '')
        return m ? scopedKnownSet.has(m[1]) : false  // component pres: only if parent is in scope
      })
    : pendingPresRowsRaw

  // STALENESS GUARD (2026-07-20): pending rows carry text frozen at authoring
  // time. If known_text was edited after the row was created (gloss cleanup,
  // register sweep), TTSing the stored text silently resurrects the old gloss
  // — seen on deu_at as ~25 intros re-tagged "what (interrogative pronoun)"-
  // style after /generate filled "missing" audio. A pending row is fresh only
  // if its quoted {known} slot still matches the CURRENT known_text. Stale
  // rows are dropped from TTS here, returned in stalePendingIds for /generate
  // to purge, and their LEGO is re-authored from live data in the same run.
  const stalePendingIds = []
  let freshPendingRows = pendingPresRows || []
  let freshMarkedLegoIds = new Set((pendingPresRows || []).filter(r => r.lego_id && presentationMarks.has(r.lego_id) && humanAuthored.pendingRowIsFresh(r, presentationMarks.get(r.lego_id))).map(r => r.lego_id))
  if (freshPendingRows.length && marksUnreadable) {
    logger.warn(`getAudioNeeds(${courseCode}): skipping the pending-presentation staleness check — marks unreadable (${marksUnreadable}); proceeding with stored texts`)
  } else if (freshPendingRows.length) {
    try {
      const template = await getOrCreatePresentationTemplate(course.known_lang)
      const kIdx = template.indexOf('{known}')
      if (kIdx !== -1) {
        // The chars flanking {known} in the template are its quote marks
        // ('…', 「…」, "…" — language-dependent). Probing for quote+chunk+quote
        // distinguishes "what" from "what (interrogative pronoun)".
        const preQ = kIdx > 0 ? template[kIdx - 1] : ''
        const postQ = template[kIdx + '{known}'.length] || ''
        const quotedProbe = (chunk) => `${preQ}${chunk}${postQ}`

        // Current lego data for pending LEGO rows (always course-scoped —
        // lego_id is NOT unique across courses)
        const pendingLegoIds = [...new Set(freshPendingRows.map(r => r.lego_id).filter(Boolean))]
        const legoById = new Map()
        for (let i = 0; i < pendingLegoIds.length; i += 100) {
          const { data: rows } = await supabase
            .from('course_legos')
            .select('lego_id, known_text, target_text, seed_number')
            .eq('course_code', courseCode)
            .in('lego_id', pendingLegoIds.slice(i, i + 100))
          for (const l of (rows || [])) legoById.set(l.lego_id, l)
        }

        const isFreshPending = (r) => {
          const text = r.text || ''
          if (r.lego_id) {
            // THE SECOND DOOR (job #506): a human-authored line need not quote
            // its LEGO — seed 92's does not — so the quote rule below would
            // purge it. A marked pending row is fresh iff it carries the
            // mark's words; an old template row under a marked LEGO is stale.
            const mark = presentationMarks.get(r.lego_id)
            if (mark) return humanAuthored.pendingRowIsFresh(r, mark)
            const lego = legoById.get(r.lego_id)
            if (!lego || !lego.known_text) return false  // orphaned pending row — lego gone
            const variants = [lego.known_text]
            if (lego.known_text.includes(' / ')) {
              // Slash-compounds render only their first option into {known}
              variants.push(lego.known_text.split(' / ')[0].trim())
            }
            return variants.some(v => v && text.includes(quotedProbe(v)))
          }
          // A pending row with no lego_id is a COMPONENT presentation text.
          // Never fresh: components are never introduced (Tom, 2026-08-06),
          // so any such row left over from the old authoring path is stale by
          // definition and gets purged rather than TTSed.
          return false
        }

        // RE-AUTHORING MUST NOT SILENTLY DROP AN "AS IN" CONTEXT (2026-09-03).
        // A stale row is replaced by a freshly judged one, and the judge decides
        // the frame from scratch — so a LEGO whose introduction was deliberately
        // given a context can come back BARE after an unrelated known_text edit.
        // eng_for_hin's कल chunks are the specimen: कल is both "yesterday" and
        // "tomorrow", the context is the only thing that says which, and the
        // judge answered "bare" for three of the six when asked live, because a
        // clean standalone word reads as self-sufficient. Whether the row we are
        // discarding HAD a context is knowable — Frame A is deterministic — so
        // it is carried across as a pin rather than re-decided.
        const hadContext = (row, chunk) => {
          if (!row?.text || !chunk) return false
          const bare = presentationAuthor.renderIntro({
            frame: 'A', template, targetLangName: getLocalisedLangName(course.target_lang, course.known_lang), chunk, seed: ''
          })
          return row.text.trim() !== bare.trim()
        }

        const fresh = []
        const freshLegoIds = new Set()
        const staleLegoIds = new Set()
        const contextedLegoIds = new Set()
        for (const r of freshPendingRows) {
          if (isFreshPending(r)) {
            fresh.push(r)
            if (r.lego_id) freshLegoIds.add(r.lego_id)
          } else {
            stalePendingIds.push(r.id)
            if (r.lego_id) {
              staleLegoIds.add(r.lego_id)
              // The chunk the discarded row was written for, not today's — a
              // gloss edit changes the chunk and would make every row look bare.
              const quoted = /^[^']*'([^']*)'/.exec(r.text || '')
              if (hadContext(r, quoted ? quoted[1] : null)) contextedLegoIds.add(r.lego_id)
            }
          }
        }

        // Re-author stale LEGOs from live data — unless a fresh pending row or
        // a real audio row already covers them. Stale COMPONENT rows just get
        // purged; the existing component-author gate (pendingComponentRows===0)
        // picks their phrases up once the purge lands.
        const toReauthor = [...staleLegoIds].filter(id =>
          !freshLegoIds.has(id) && !legoIdsWithPresentation.has(id) && legoById.has(id)
          && !presentationMarks.has(id)  // a marked LEGO is re-queued from its mark (Step 3b), never re-authored
        )
        // Step 3b: marked LEGOs whose pending row(s) were all stale template
        // rows (or which had none) get their human words back from the mark.
        freshMarkedLegoIds = freshLegoIds
        if (toReauthor.length) {
          const items = toReauthor
            .map(id => legoById.get(id))
            .filter(l => !isPunctuationOnly(l.known_text))
            .map(l => ({
              lego_id: l.lego_id, chunk: l.known_text, form: l.target_text, seed_number: l.seed_number,
              // Kept, not re-decided — see hadContext above. authorPresentations
              // still refuses B when the seed does not contain the chunk.
              ...(contextedLegoIds.has(l.lego_id) ? { forceFrame: 'B' } : {})
            }))
          const seedNums = [...new Set(items.map(t => t.seed_number).filter(n => n != null))]
          const staleSeedTexts = new Map()
          for (let i = 0; i < seedNums.length; i += 200) {
            const { data: seedRows } = await supabase
              .from('course_seeds')
              .select('seed_number, known_text')
              .eq('course_code', courseCode)
              .in('seed_number', seedNums.slice(i, i + 200))
            for (const s of (seedRows || [])) staleSeedTexts.set(s.seed_number, s.known_text)
          }
          for (const t of items) t.seed = staleSeedTexts.get(t.seed_number) || null
          toAuthor.push(...items)
        }
        if (stalePendingIds.length) {
          logger.warn(`getAudioNeeds(${courseCode}): ${stalePendingIds.length} stale pending presentation row(s) — text no longer matches current known_text; dropped from TTS, ${toReauthor.length} LEGO(s) queued for re-authoring`)
        }

        freshPendingRows = fresh
      }
    } catch (staleErr) {
      // Fail open: the staleness check must never block audio status/generation.
      logger.warn(`Pending-presentation staleness check failed (${staleErr.message}) — proceeding with stored texts`)
    }
  }

  // Step 3b (job #506): every marked LEGO in scope — its words from the mark
  // when nothing rendered or fresh-pending carries them, and a plain-English
  // line about it either way. Never the template, never the frame judge.
  if (presentationMarks.size) {
    const scopedLegos = (newLegos || []).filter(l => presentationMarks.has(l.lego_id))
    const marked = humanAuthored.markedNeeds({
      marks: presentationMarks, legos: scopedLegos, course,
      legoIdsWithPresentation, freshPendingLegoIds: freshMarkedLegoIds,
    })
    toGenerate.push(...marked.toGenerate)
    humanAuthoredReport.push(...marked.report)
    for (const r of marked.report) logger.info(`getAudioNeeds(${courseCode}): ${r.message}`)
  }

  for (const pres of freshPendingRows) {
    if (isPunctuationOnly(pres.text)) {
      ungeneratable++
      continue
    }
    toGenerate.push({
      text: pres.text,
      // A pending row carries whatever spelling wrote it; carrying that forward
      // verbatim is how one bad spelling survives every regeneration. Resolve
      // it, and when it cannot be resolved fall back to the COURSE's own known
      // language (presentation intros are known-language audio) — never to the
      // unresolvable value itself.
      language: tryCanonicalLanguage(pres.language) || canonicalLanguage(course.known_lang),
      role: 'presentation',
      lego_id: pres.lego_id || null,
      // null = "resolve from voice_config", which is what /generate does with
      // this field anyway (see the note at the needed[] map).
      voice_id: tryCanonicalClipVoiceId(pres.voice_id) || null
    })
  }

  // Step 4: Deduplicate toGenerate (same text used by multiple phrases)
  const dedupedToGenerate = [...new Map(
    toGenerate.map(n => [`${normalizeText(n.text)}|${n.language}|${n.role}`, n])
  ).values()]

  // Step 4.4: HUMAN-ONLY LANGUAGES NEVER GO TO TTS.
  //
  // Tom, 2026-08-14: human recording exists for "any languages WE DECIDE we
  // don't have the TTS voices for". That decision lives in exactly one place —
  // language_recording_policy.human_only — and this is the single point where it
  // bites: a slot in a flagged language is not missing audio we should render,
  // it is audio that is WAITING FOR A PERSON.
  //
  // Held items are counted and returned, never silently dropped: a queue that
  // quietly shrinks reads as "covered" when it is not. They stay visible as
  // humanOnlyHeld so the dashboard can say "waiting on a human" rather than
  // pretending the work does not exist.
  //
  // This deliberately does NOT touch existing TTS clips already rendered in a
  // flagged language. Retiring those is a separate, destructive decision and it
  // is Tom's to make.
  const humanOnlyLangs = await getHumanOnlyLanguages()
  const heldForHumans = []
  const renderable = []
  for (const item of dedupedToGenerate) {
    const lang = tryCanonicalLanguage(item.language)
    if (lang && humanOnlyLangs.has(lang)) heldForHumans.push(item)
    else renderable.push(item)
  }
  if (heldForHumans.length) {
    logger.info(`getAudioNeeds(${courseCode}): holding ${heldForHumans.length} item(s) for human recording (human-only language)`)
  }

  // Step 4.5: "Clone once, copy everywhere" — pull English items (known-role
  // for X_for_eng, target-role for eng_for_X) that already exist as rendered
  // audio elsewhere out of toGenerate and into a distinct toCopy bucket, so
  // /generate copies them (no TTS) instead of re-rendering. See
  // classifyEnglishCopyBucket() above.
  const { toGenerate: uniqueToGenerate, toCopy } = forceGenerate
    ? { toGenerate: renderable, toCopy: [] }
    : await classifyEnglishCopyBucket(courseCode, course, renderable)

  // Step 5: presentation readiness is informational only now — /generate
  // authors missing intro text itself (frame judgment), so nothing gates on
  // a separate text stage any more.
  const presentationStatus = await checkPresentationReadiness(courseCode, releaseTarget, scopeSeeds)

  // Slot ledger — row counts in learner-noticeable units (slots), alongside
  // the deduped work-item counts the Generate button acts on. One unit per
  // number; the old Total/Generated/Pending mixed all three.
  let contentSlotRows = 0
  for (const slot of slotDefs) {
    let cq = supabase
      .from(slot.table)
      .select('id', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .lte('seed_number', releaseTarget)
    if (slot.statusFilter) cq = cq.eq('status', slot.statusFilter)
    if (scopeSeeds) cq = cq.in('seed_number', scopeSeeds)
    const { count } = await cq
    contentSlotRows += (count || 0)
  }
  const introSlots = (newLegos || []).length + componentIntroSlots
  const inScopeSlots = contentSlotRows + introSlots
  const ledger = {
    inScope: inScopeSlots,
    linked: Math.max(0, inScopeSlots - unlinked.length - ungeneratable - missingPresentation - componentIntroSlots),
    linkable: toLinkCount,
    ttsJobs: uniqueToGenerate.length + toAuthor.length,
    toAuthor: toAuthor.length,
    copyJobs: toCopy.length,
    ungeneratable
  }

  const totalMissing = unlinked.length + missingPresentation
  const stats = {
    totalSlots: unlinked.length + ungeneratable + existingSet.size + missingPresentation,
    existing: existingSet.size,
    missing: totalMissing,
    toLink: toLinkCount,
    toGenerate: uniqueToGenerate.length,
    toCopy: toCopy.length,
    toAuthor: toAuthor.length,
    missingPresentation,
    stalePending: stalePendingIds.length,
    ungeneratable,
    ledger,
    // breakdown = every unbound slot, unchanged (existing consumers).
    // unlinkedBreakdown = the subset whose audio exists AND is in storage.
    // missingBreakdown = breakdown minus that — audio that genuinely isn't
    // anywhere, which is the only number that should be called "missing".
    breakdown: {
      known: unlinked.filter(u => u.role === 'known').length,
      target1: unlinked.filter(u => u.role === 'target1').length,
      target2: unlinked.filter(u => u.role === 'target2').length,
      presentation: missingPresentation,
    },
    unlinkedBreakdown: { ...linkableBreakdown, presentation: 0 },
    missingBreakdown: {
      known: unlinked.filter(u => u.role === 'known').length - linkableBreakdown.known,
      target1: unlinked.filter(u => u.role === 'target1').length - linkableBreakdown.target1,
      target2: unlinked.filter(u => u.role === 'target2').length - linkableBreakdown.target2,
      presentation: missingPresentation,
    },
    // Slots whose row named an object the bucket does not have. Counted as
    // missing above; broken out because it is a different failure.
    storageBroken,
    storageBrokenBreakdown: brokenBreakdown,
  }

  logger.info(`getAudioNeeds(${courseCode}): ${totalMissing} missing (${toLinkCount} to link, ${uniqueToGenerate.length} to generate, ${toAuthor.length} to author, ${toCopy.length} to copy, ${storageBroken} storage-broken, ${ungeneratable} ungeneratable)`)

  return {
    toLink: toLinkCount,
    toCopy,
    toGenerate: uniqueToGenerate,
    toAuthor,
    stalePendingIds,
    stats,
    // Items in a human-only language: real work, waiting on a person, never on
    // TTS. Surfaced rather than dropped so "missing" never reads as "covered".
    humanOnlyHeld: heldForHumans,
    // One line per human-authored presentation in scope, in plain English —
    // never silently skipped (Kai, 2026-09-21, job #506).
    humanAuthored: humanAuthoredReport,
    // The text stage is folded into /generate — never gate on it again.
    readyForGenerate: true,
    presentationStatus
  }
}

/**
 * Process items in parallel with concurrency limit
 * @param {Array} items - Items to process
 * @param {Function} processor - Async function to process each item
 * @param {number} concurrency - Max concurrent operations
 * @returns {Promise<{success: number, failed: number, errors: Array}>}
 */
async function processInParallel(items, processor, concurrency = CONCURRENCY) {
  const results = { success: 0, failed: 0, errors: [] }

  // True worker pool (not batch-barrier): N workers pull from a shared cursor,
  // so a slow item never blocks the other lanes. The old slice-of-N +
  // Promise.allSettled shape paid a "slowest of each batch" tax every round —
  // with TTS renders ranging 1.5–8s that roughly halved effective throughput.
  let cursor = 0
  const worker = async () => {
    while (true) {
      const i = cursor++
      if (i >= items.length) return
      try {
        await processor(items[i])
        results.success++
      } catch (err) {
        results.failed++
        results.errors.push({
          item: items[i],
          error: err?.message || 'Unknown error'
        })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))

  return results
}

// =============================================================================
// AUDIO MASTERING
// =============================================================================

/**
 * Master audio: normalize loudness and extract duration
 *
 * @param {Buffer} audioBuffer - Raw audio from TTS
 * @param {string} [ttsText] - The text that was synthesised. Needed by the
 *   tail-defect gate to pick the detector mode: texts with scripted internal
 *   silences ([pause], ellipses — pod takes) legitimately go quiet-then-loud
 *   in the tail, so only the burst rule is safe on them.
 * @param {object} [opts]
 * @param {number} [opts.targetLufs=-16.0] - The loudness this clip is mastered
 *   to. ADDITIVE and defaulted to the house number, so every existing caller
 *   masters exactly as it did before. It exists for VOICELAB's Play mode: a
 *   "quieter ↔ louder" slider that only moved the GATE'S band would change the
 *   verdict and not one byte of what you hear, which is the dead-control
 *   failure the lab is built to avoid. The mastering target and the gate band
 *   stay separate numbers on purpose — one is what the clip sounds like, the
 *   other is what would be allowed into the store.
 * @returns {Promise<{buffer: Buffer, durationMs: number}>} Mastered audio and duration
 */
/**
 * POST-RENDER PACE (job #590): play a freshly rendered clip at `tempo` (1.25 = 25% faster, ~20% shorter, pitch kept)
 * before it is mastered. Only the clone stand-in's pace by belt asks for this (services/shared/aran-clone-standin.cjs),
 * because Cartesia ignores request-time speed on a Professional Voice Clone. No tempo, or 1, returns the input untouched.
 * Word timings are rescaled to the new clock so the word-by-word display still lands on the words.
 */
async function applyPaceTempo(audioBuffer, wordTimings, tempo) {
  const t = Number(tempo)
  if (!tempo || !Number.isFinite(t) || t === 1) return { audioBuffer, wordTimings }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pace-tempo-'))
  try {
    const inF = path.join(dir, 'in.bin'), outF = path.join(dir, 'out.wav')
    await fs.writeFile(inF, audioBuffer)
    await audioProcessor.changeTempoToWav(inF, outF, t)
    const scale = (xs) => (Array.isArray(xs) ? xs.map((x) => Math.round((x / t) * 1000) / 1000) : xs)
    const wt = wordTimings && typeof wordTimings === 'object' ? { ...wordTimings, starts: scale(wordTimings.starts), ends: scale(wordTimings.ends) } : wordTimings
    return { audioBuffer: await fs.readFile(outF), wordTimings: wt }
  } finally { await fs.remove(dir) }
}

async function masterAudio(audioBuffer, ttsText, opts = {}) {
  const targetLufs = Number.isFinite(Number(opts.targetLufs)) ? Number(opts.targetLufs) : -16.0
  // A PER-VOICE OFFSET (Kai, 2026-09-23: Charlotte +5 dB) arrives here as
  // opts.targetLufs from voiceConfigService.masteringOptsFor(voiceId), read off
  // voices.loudness_offset_db. Every voice without one passes {} and masters at
  // -16 exactly as before; the true-peak limiter downstream is untouched.
  if (opts.loudnessOffsetDb) logger.debug(`masterAudio: per-voice offset ${opts.loudnessOffsetDb > 0 ? '+' : ''}${opts.loudnessOffsetDb} dB → target ${targetLufs} LUFS`)
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'audio-master-'))
  const rawPath = path.join(tempDir, 'raw.mp3')
  const masteredPath = path.join(tempDir, 'mastered.mp3')
  let retainTemp = false

  try {
    // Write raw audio to temp file
    await fs.writeFile(rawPath, audioBuffer)

    // END-OF-SPEECH TAIL (A-133, Tom's ruling 2026-08-17 after the ear check:
    // "Click is gone and latest processing chain sounds excellent").
    //
    // The file ends at the last sustained speech event plus 250ms of natural
    // decay. That is pure subtraction of the provider's dead room tone — and on
    // the xAI voices that click, the two impulses sitting 260ms and 380ms past
    // the last phonation fall outside the file rather than being edited out of
    // it. Nothing is patched, padded, crossfaded or de-clicked.
    //
    // It runs HERE, on the raw provider bytes before mastering, because that is
    // the order the published ear check measured (a133-tail-probe.cjs trims the
    // raw decode and feeds the result to this same masterAudio).
    //
    // This is NOT the deleted repairTailDefect. That trimmed already-shipped
    // clips at a 9%-precise detector's guess and ate the final word of live
    // German course audio. This decides where a brand-new file ends, cuts on
    // sustained speech energy rather than on flagTailDefect, and fails OPEN on
    // all four guards — uncertain detection ships the clip untouched, never
    // shortened. See the block above audioProcessor.trimToEndOfSpeech.
    const trimmedPath = path.join(tempDir, 'eos.wav')
    const eosTail = await audioProcessor.trimToEndOfSpeech(rawPath, trimmedPath)
    if (eosTail.refused) {
      logger.warn(`masterAudio: end-of-speech tail refused — ${eosTail.refused}`)
    } else if (eosTail.trimmed) {
      logger.debug(`masterAudio: end-of-speech tail removed ${eosTail.removedMs}ms of post-speech dead air`)
    }

    // Normalize to the house -16 LUFS (broadcast standard) unless a caller asked
    // for another target — see opts.targetLufs above.
    //
    // COMPRESSOR-FREE since 2026-08-17 (Tom's ruling, A-131/A-132). The old
    // normalizeAudio() chain opened with PRE_COMPRESS (8:1 below -24dB) plus a
    // make-up gain, which lifts anything sitting in a clip's tail by roughly
    // 12dB. A blind listening test that day proved the nld core-pod xAI voice
    // (xai_247783ebdd51) renders a click in the RAW provider bytes, with none of
    // our processing on it — so the compressor was not the source of the click,
    // it was the amplifier that made it audible. Same defect Tom heard from the
    // other side as "that hissy mastering stuff" (2026-07-29), which is why
    // normalizeAudioClean already existed. Pure subtraction: one stage removed,
    // nothing added. Measured cost: output lands 0.8-1.7 LUFS quieter.
    // CLOSED LOOP since 2026-08-24 (Tom, listening to Italian Pod 1 on his
    // phone: "Enzo is quite a LOT quieter than Ara and also the known language
    // voices … our mastering process probably needs tweaking for volume
    // similarity").
    //
    // normalizeAudioClean measured its INPUT, applied one gain, and then ran the
    // true-peak limiter — which pulls gain back out on a peaky voice. Nobody ever
    // measured the OUTPUT, so the shortfall was invisible to every gate and every
    // report. Measured on live ita_for_eng pod-1 bytes that day: the single pass
    // lands 0.5-2.5 dB short, and it lands SHORTER the more gain it needed, so the
    // quietest voice compounds its own disadvantage.
    //
    // The converging variant re-renders from the ORIGINAL input with a corrected
    // total gain, so the shipped file has been through exactly one volume stage,
    // one limiter and one fade — same chain, better gain number, no extra
    // processing and no reintroduced compressor. Tom's 2026-07-29 no-hiss ruling
    // stands: PRE_COMPRESS is still out.
    //
    // This does NOT close the gap Tom actually heard, and must not be sold as
    // doing so: that gap is spectral (Enzo loses 9.1 dB below 500 Hz where the
    // other voices lose ~5), and no gain stage can fix a spectral difference.
    // The house call — same function, same tolerance and same pass ceiling as
    // the recording, splice, presentation and welcome/encouragement paths, so
    // the numbers cannot drift apart per path (audio-processor: HOUSE_LOUDNESS).
    // LEAD-IN (cs #220·AO): only a caller that asks (opts.leadInMs — the re-record path) gets silence put in FRONT so the
    // first sound sits where its neighbours' does. Adds only, fails open; see audioProcessor.padLeadIn.
    const leadIn = opts.leadInMs ? await audioProcessor.padLeadIn(eosTail.path, path.join(tempDir, 'lead.wav'), opts.leadInMs) : null
    if (leadIn && leadIn.refused) logger.warn(`masterAudio: lead-in pad refused — ${leadIn.refused}`)
    else if (leadIn && leadIn.padded) logger.debug(`masterAudio: lead-in ${leadIn.leadMs}ms padded by ${leadIn.addedMs}ms`)
    const loudness = await audioProcessor.masterToHouseLoudness(
      leadIn && leadIn.padded ? leadIn.path : eosTail.path, masteredPath, targetLufs
    )
    if (loudness.converged) {
      logger.debug(`masterAudio: loudness ${loudness.inputLUFS} -> ${loudness.outputLUFS} LUFS in ${loudness.passes} pass(es)`)
    } else {
      // NOT a render failure — the clip is the best this chain can produce and it
      // ships. It is logged loudly because a clip that cannot reach target is
      // exactly the clip an ear notices next to its neighbours.
      logger.warn(`masterAudio: loudness did NOT converge — ${loudness.inputLUFS} -> ${loudness.outputLUFS} LUFS against a ${targetLufs} target after ${loudness.passes} pass(es): ${loudness.reason}`)
    }

    // Tail-defect FLAG — read-only, never a repair (Tom's ruling 2026-08-05).
    //
    // This used to call audioProcessor.repairTailDefect, which trimmed the clip
    // at the detector's timestamp and re-padded it. At this exact line, that is
    // how deu_for_eng shipped "Ich will jetzt mit dir Deutsch sprechen" without
    // "sprechen" — the detector cannot tell a tail click from a natural
    // mid-sentence pause, and the trim ate every word after the pause. The
    // mutation path is deleted from audio-processor.cjs; this now observes and
    // reports only. The clip ships exactly as rendered, always.
    //
    // The flag is 9% precise by ear, so it is logged for a human and is NOT a
    // gate: it must never reject a render or alter a byte.
    const tail = await audioProcessor.flagTailDefect(masteredPath, { text: ttsText })
    if (tail.defect) {
      logger.warn(`masterAudio: tail flag (${tail.defect.kind} ${tail.defect.peakDb}dB at ${tail.defect.trimSec}s) — SUSPECT ONLY, ${tail.precision}. Clip shipped exactly as rendered.`)
    }
    // The end-of-clip click (cs #673): an instant-attack burst after the voice has died away, present in some xAI voices'
    // raw renders. Same rule as above: say so, never alter the render. Existing clips are repaired by click-tail-repair.
    try {
      const click = require('../../tools/audio/click-tail-lib.cjs')
      if (click.classify(click.decode(await fs.readFile(masteredPath)), ttsText).verdict === 'click') logger.warn(`masterAudio: end click (cs #673) in "${ttsText}" — listen before using this voice further`)
    } catch (e) { logger.debug(`masterAudio: end-click check skipped — ${e.message}`) }

    // Extract duration
    const metadata = await audioProcessor.getAudioMetadata(masteredPath)
    const durationMs = Math.round(metadata.duration * 1000)

    // Read mastered audio back
    const masteredBuffer = await fs.readFile(masteredPath)

    // cs #214: the calibrated EOF check is a render gate for Tom-006. A failed
    // take's unchanged provider bytes and exact trim decision survive cleanup.
    const tailEnergy = require('../shared/audio-tail-energy.cjs')
    let endEnergy
    try {
      endEnergy = await tailEnergy.checkMaster({ rawPath, masteredPath, text: ttsText, voiceId: opts.tailEnergyVoice, eosTail, leadIn, loudness })
    } catch (e) {
      if (e instanceof tailEnergy.TailEnergyError) throw e
      // A failure to retain evidence must not erase the only provider input.
      retainTemp = true
      throw new tailEnergy.TailEnergyError('TAIL_EVIDENCE_WRITE_FAILED', `failed to retain tail evidence: ${e.message}; scratch retained at ${tempDir}`, tempDir)
    }

    logger.debug(`Mastered audio: ${durationMs}ms, ${masteredBuffer.length} bytes`)

    // THE MEASUREMENT IS NO LONGER THROWN AWAY (Tom 2026-08-24). The loudness
    // gate tier's own header records that the estate "applies a loudness target
    // blind and finds out by ear" — because this function measured and discarded.
    // The verdict is computed here against the SAME band the gate uses, and
    // returned so a caller can count it. ADDITIVE: existing callers destructure
    // { buffer, durationMs } and are unaffected.
    //
    // `pass: null` means COULD NOT MEASURE and must never read as a pass — the
    // gate-stack rule. It is passed through untouched rather than coerced, and
    // true peak is reported as unmeasured here rather than guessed, because this
    // path measures loudness only; the gate stack measures the peak properly.
    const loudnessVerdict = loudnessTier.verdict({
      measured: Number.isFinite(loudness.outputLUFS),
      lufs: Number.isFinite(loudness.outputLUFS) ? loudness.outputLUFS : null,
      truePeakDbtp: null,
      lra: null,
      error: loudness.converged ? null : loudness.reason,
    })

    return {
      buffer: masteredBuffer,
      durationMs,
      loudness: {
        inputLufs: loudness.inputLUFS,
        outputLufs: loudness.outputLUFS,
        targetLufs,
        gainDb: loudness.gainDb,
        passes: loudness.passes,
        converged: loudness.converged,
        reason: loudness.reason,
      },
      loudnessVerdict,
      endEnergy,
      eosTail,
      // What the lead-in pad did, when one was asked for (cs #220·AO): a caller holding word timings shifts them by addedMs.
      leadIn: leadIn ? { leadMs: leadIn.leadMs, addedMs: leadIn.addedMs } : null,
    }
  } finally {
    // Cleanup temp directory
    if (!retainTemp) await fs.remove(tempDir)
  }
}

// =============================================================================
// GLOBAL PROGRESS STATE (for any audio generation)
// =============================================================================

const currentWork = {
  active: false,
  cancelled: false,     // Flag to signal cancellation
  operation: null,      // 'generate' | 'regenerate-role' | 'regenerate-presentations'
  courseCode: null,
  role: null,
  current: 0,
  total: 0,
  success: 0,
  failed: 0,
  startedAt: null,
  lastItem: null,       // Last processed item (for display)
  errors: []            // Recent errors
}

function startWork(operation, courseCode, total, role = null) {
  currentWork.active = true
  currentWork.cancelled = false  // Reset cancellation flag
  currentWork.operation = operation
  currentWork.courseCode = courseCode
  currentWork.role = role
  currentWork.current = 0
  currentWork.total = total
  currentWork.success = 0
  currentWork.failed = 0
  currentWork.startedAt = new Date().toISOString()
  currentWork.lastItem = null
  currentWork.errors = []
  logger.info(`[PROGRESS] Started ${operation} for ${courseCode}${role ? ` (${role})` : ''}: ${total} items`)
}

function cancelWork() {
  if (currentWork.active) {
    currentWork.cancelled = true
    logger.info(`[PROGRESS] Cancellation requested for ${currentWork.operation} on ${currentWork.courseCode}`)
    return true
  }
  return false
}

function updateWork(itemText, success = true, errorMsg = null) {
  currentWork.current++
  if (success) {
    currentWork.success++
  } else {
    currentWork.failed++
    if (errorMsg) {
      currentWork.errors.push({ text: itemText?.substring(0, 50), error: errorMsg })
      if (currentWork.errors.length > 10) currentWork.errors.shift() // Keep last 10
    }
  }
  currentWork.lastItem = itemText?.substring(0, 40)

  // Log progress every 10 items or on completion
  if (currentWork.current % 10 === 0 || currentWork.current === currentWork.total) {
    logger.info(`[PROGRESS] ${currentWork.current}/${currentWork.total} (${currentWork.success} ok, ${currentWork.failed} failed)`)
  }
}

function endWork() {
  logger.info(`[PROGRESS] Completed: ${currentWork.success}/${currentWork.total} success, ${currentWork.failed} failed`)
  currentWork.active = false
}

// =============================================================================
// HEALTH CHECK
// =============================================================================

app.get('/health', (req, res) => {
  // tail_repair_mode is here so "is this render service still mutating audio?"
  // is answerable with one curl from anywhere, rather than by reading the
  // process environment on the box. 'flag' = detect and report only.
  res.json({
    status: 'healthy',
    service: 'phase8-audio-v13',
    port: PORT,
    endEnergyGate: { voice: 'Tom-006', ...require('../shared/audio-tail-energy.cjs').END_ENERGY, retries: 1, retainsFailedProviderBytes: true },
    tail_repair_mode: audioProcessor.TAIL_REPAIR_MODE,
    // A-137 cross-course reuse, process-lifetime. `errors` is the number that
    // matters: a lookup failure used to be swallowed into a paid render and was
    // indistinguishable from a cache miss, so reuse could have stopped working
    // months ago with nothing to see. Non-zero here means renders were paid for
    // that the store might already have answered.
    reuse: { ...siblingLookupStats },
    // Provider calls in flight against each provider's process-wide cap (job #394): peak must stay <= max, throttled = 429s seen.
    providerConcurrency: ttsService.providerConcurrencyStats(),
    // Which commit is THIS PROCESS running? Frozen at require time — see
    // services/shared/build-identity.cjs. The staleness watchdog reads it.
    build: buildIdentity()
  })
})

// =============================================================================
// STATUS ENDPOINT - Current work progress
// =============================================================================

app.get('/status', (req, res) => {
  res.json({ ...currentWork })
})

// =============================================================================
// CANCEL ENDPOINT - Stop current work
// =============================================================================

app.post('/cancel', (req, res) => {
  if (!currentWork.active) {
    return res.status(404).json({ error: 'No active job to cancel' })
  }

  const cancelled = cancelWork()
  if (cancelled) {
    res.json({
      success: true,
      message: 'Cancellation requested',
      courseCode: currentWork.courseCode,
      operation: currentWork.operation,
      progress: {
        current: currentWork.current,
        total: currentWork.total,
        success: currentWork.success,
        failed: currentWork.failed
      }
    })
  } else {
    res.status(400).json({ error: 'Failed to cancel job' })
  }
})

// Also support DELETE /cancel/:courseCode for backwards compatibility
app.delete('/cancel/:courseCode', (req, res) => {
  if (!currentWork.active) {
    return res.status(404).json({ error: 'No active job to cancel' })
  }

  if (currentWork.courseCode !== req.params.courseCode) {
    return res.status(400).json({
      error: 'Course code mismatch',
      activeJob: currentWork.courseCode,
      requested: req.params.courseCode
    })
  }

  const cancelled = cancelWork()
  if (cancelled) {
    res.json({
      success: true,
      message: 'Cancellation requested',
      courseCode: currentWork.courseCode
    })
  } else {
    res.status(400).json({ error: 'Failed to cancel job' })
  }
})

// =============================================================================
// GET PLAN - What audio is missing?
// =============================================================================

// =============================================================================
// HELPER: Link audio IDs to phrases/legos/seeds
// =============================================================================
async function linkAudioIds(courseCode) {
  // PRECIOUS-AUDIO PREFERENCE: the SQL RPC fills NULL FKs with a bare LIMIT 1
  // (no origin preference, no ORDER BY). Run a human-first JS pass beforehand
  // so that when a text has both a human and a TTS clip, the human one wins
  // the FK; the RPC then fills whatever is still NULL. Costs one head-count
  // query when the course has no human audio (the common case).
  try {
    const { count: humanCount, error: humanCountErr } = await supabase
      .from('course_audio')
      .select('id', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .eq('origin', 'human')
    if (!humanCountErr && humanCount > 0) {
      const humanResult = await linkAudioIdsBatch(courseCode, { humanOnly: true })
      if (humanResult.total > 0) {
        logger.info(`linkAudioIds: human-first pass linked ${humanResult.total} FKs to human recordings for ${courseCode}`)
      }
    }
  } catch (e) {
    logger.warn(`linkAudioIds: human-first pass failed (${e.message}) — continuing with RPC`)
  }

  // Try RPC first (single DB round-trip, handles normalization correctly)
  // Gendered known languages: the SQL RPC compares every known clip against
  // ONE configured voice (audio_configured_voice), so with two known voices it
  // would refuse every clip in the second voice and link nothing. The JS batch
  // asks the per-text question (services/shared/known-voice-gender.cjs), so a
  // course with byGender voices links through it and never through the RPC.
  try {
    const { data: gCourse } = await supabase.from('courses').select('course_code, known_lang, target_lang, dialect, voice_pool_key, known_dialect, voice_config').eq('course_code', courseCode).single()
    const gVoices = (gCourse && gCourse.voice_config && gCourse.voice_config.voices) || {}
    // The RPC's voice-match reads the STORED voice_config. Where resolveVoice (or the cast) says otherwise — e.g. a stored Charlotte
    // English known on an English-known course, which resolveVoice makes Tom-006 (Tom 2026-10-12) — the RPC would link the wrong
    // voice into every empty slot, so such a course links through the JS batch, which asks the RESOLVED config.
    const resolvedDiffers = !!gCourse && (await voiceConfigService.resolveVoiceConfig({ voiceConfig: gCourse.voice_config, course: gCourse, courseCode })) !== gCourse.voice_config
    if (resolvedDiffers || knownVoiceGender.roleHasGenderedVoices(gVoices, 'known') || knownVoiceGender.roleHasGenderedVoices(gVoices, 'presentation')) {
      logger.info(`linkAudioIds: ${courseCode} ${resolvedDiffers ? 'resolves to voices its stored config does not name' : 'has gendered known voices'} — linking through the per-text JS batch, not the one-voice RPC`)
      const result = await linkAudioIdsBatch(courseCode)
      const presResult = await linkPresentationAudio(courseCode)
      const compPresResult = await linkComponentPresentationAudio(courseCode)
      result.presentations = presResult.linked || 0
      result.component_presentations = compPresResult.linked || 0
      result.total = (result.total || 0) + result.presentations + result.component_presentations
      return result
    }
  } catch (e) {
    logger.warn(`linkAudioIds: could not read voice_config for the gendered-known check (${e.message}) — continuing with RPC`)
  }
  const { data, error } = await supabase.rpc('link_all_audio_ids', {
    p_course_code: courseCode
  })

  if (!error) {
    const presResult = await linkPresentationAudio(courseCode)
    const compPresResult = await linkComponentPresentationAudio(courseCode)
    const result = data || {}
    result.presentations = presResult.linked || 0
    result.component_presentations = compPresResult.linked || 0
    const rpcTotal = (result.phrases_known || 0) + (result.phrases_target1 || 0) + (result.phrases_target2 || 0)
      + (result.legos_known || 0) + (result.legos_target1 || 0) + (result.legos_target2 || 0)
      + (result.seeds_known || 0) + (result.seeds_target1 || 0) + (result.seeds_target2 || 0)
    result.total = rpcTotal + (result.presentations || 0) + (result.component_presentations || 0)
    // The RPC enforces Kai's voice-match rule itself and reports what it refused
    // (database/migrations/20260819_relink_must_match_voice_config.sql). Surface
    // that here rather than letting it sit unread in relink_refusals: a refusal
    // the operator never sees is the silence this rule exists to end.
    const refused = (result.refused || 0) + (presResult.voiceRefusals || 0)
    if (refused > 0) {
      logger.warn(`linkAudioIds: RELINK REFUSED ${refused} slot(s) in ${courseCode} on the voice-match rule — `
        + `left as they were, need regeneration in the configured voice (see relink_refusals)`)
      await queueAudioPass(supabase, {
        courseCode,
        reason: `relink refused ${refused} slot(s) on the voice-match rule — regenerate in the configured voice`,
        requestedBy: 'phase8 linkAudioIds',
        metadata: { relinkRefusedCount: refused, source: 'link_all_audio_ids RPC + linkPresentationAudio' },
      })
    }
    result.voiceRefusals = refused
    logger.info(`linkAudioIds: linked via RPC for ${courseCode}`, JSON.stringify(result))
    return result
  }

  // RPC timed out — fall back to JS batch linking
  logger.warn(`link_all_audio_ids RPC failed (${error.message}), falling back to JS batch linking`)
  return await linkAudioIdsBatch(courseCode)
}

/**
 * JS fallback for linking audio IDs when the SQL RPC times out on large courses.
 * Loads the audio map, then batch-updates each table's NULL audio_id columns.
 * Uses text_normalized from course_audio (written by SQL normalize_text) for matching.
 * When several rows share a key, pickPreferredAudioRow decides (human > newest >
 * deterministic) — no more arbitrary last-row-wins.
 * opts.humanOnly: link only origin='human' rows (the human-first pre-pass).
 */
async function linkAudioIdsBatch(courseCode, opts = {}) {
  const { humanOnly = false } = opts
  const result = { total: 0 }
  const PAGE_SIZE = 1000
  const BATCH = 200

  // VOICE GATE (Kai's ruling, 2026-08-19). Before this, the map key was
  // text x language x role and a clip in ANY voice could claim a slot — which
  // is exactly how 164 zho_for_eng known prompts moved off Sonia onto a clone
  // without a word in the log. The configured voice per role is now part of the
  // key, so a wrong-voice clip cannot be found at all, and the slots it would
  // have claimed are counted as refusals instead of filled wrongly.
  //
  // The gate asks the RESOLVED config (stored voice_config with the language
  // cast layered on, Tom's ruling 2026-08-29), because the gate's question is
  // "is this clip in the voice this course renders in?" and after a re-cast
  // that voice is the language's, not the row's. Selecting known_lang and
  // target_lang so the resolver need not fetch the course a second time.
  const { data: voiceCourse } = await supabase
    .from('courses').select('course_code, known_lang, target_lang, voice_config').eq('course_code', courseCode).single()
  const resolvedVoiceConfig = await voiceConfigService.resolveVoiceConfig({
    voiceConfig: (voiceCourse || {}).voice_config, course: voiceCourse, courseCode,
  })
  const wantedVoices = resolveVoices({ voice_config: resolvedVoiceConfig })
  // Gendered known languages: the wanted voice for a known/presentation clip is
  // the one its TEXT resolves to, so a male-form line in the female voice is a
  // mismatch even though both voices are "the course's". Null context = the
  // single role voice, as before.
  const linkGenderCtx = await knownGenderContextFor(courseCode, (resolvedVoiceConfig || {}).voices || {})
  const wantedVoiceForClip = (a) => knownVoiceIdForClip(linkGenderCtx, { role: a.role, text: a.text, legoId: a.lego_id }) || wantedVoices[a.role]
  const ledger = new RelinkRefusalLedger(courseCode)

  // Load audio map keyed by normalizeForAudio(raw text) — which PRESERVES ?/! — so
  // question/exclamation intonation is significant (a "...?" phrase won't link to a
  // "..." recording). origin + created_at let pickPreferredAudioRow favour human > newest.
  // PAGED. This read was `.limit(100000)` and PostgREST handed back 60,000 of
  // eng_for_hin's 91,245 rows; every clip past the cap was unlinkable, so its
  // slot stayed NULL and the next /generate paid to render it again (job #382).
  let audioRows
  try {
    audioRows = await readAllPages(() => {
      let q = supabase
        .from('course_audio')
        .select('id, text, language, role, s3_key, origin, created_at, voice_id, lego_id, audio_revision')
        .eq('course_code', courseCode)
        .not('s3_key', 'like', 'pending/%')
      if (humanOnly) q = q.eq('origin', 'human')
      return q
    })
  } catch (audioErr) {
    throw new Error(`Failed to load course_audio: ${audioErr.message}`)
  }

  if (humanOnly && !(audioRows || []).length) return result
  // A line this course renders through a pronunciation override links only a clip rendered WITH it (job #262·AD).
  audioRows = await pronunciationReuseGuard.filterRowsByOwnText(audioRows, courseCode)
  // A clip that SAYS other words than its text (clip_spoken_text, cs #160·AI) is never filled into a slot by its text.
  audioRows = await require('../shared/clip-spoken-words.cjs').withoutMislabelled(supabase, audioRows)

  // Two maps. `audioMap` holds only clips whose voice matches the config — the
  // only ones eligible to be linked. `rejectedMap` holds the text-matching clips
  // we turned away, so when a slot goes unfilled we can say WHICH wrong voice was
  // on offer instead of reporting a silent miss.
  const audioMap = new Map()
  const rejectedMap = new Map()
  for (const a of (audioRows || [])) {
    // Key on normalizeForAudio(raw text) so ?/! are preserved; pickPreferredAudioRow
    // resolves collisions (human > newest). Map value is the chosen ROW.
    const norm = normalizeForAudio(a.text)
    if (!norm) continue
    const key = `${norm}|${a.language}|${a.role}`
    const verdict = isRelinkAllowed({ role: a.role, wantedVoice: wantedVoiceForClip(a), candidate: a })
    if (!verdict.ok) {
      if (!rejectedMap.has(key)) rejectedMap.set(key, { row: a, verdict })
      continue
    }
    audioMap.set(key, pickPreferredAudioRow(audioMap.get(key), a))
  }
  logger.info(`linkAudioIdsBatch${humanOnly ? ' (human-only)' : ''}: loaded ${audioMap.size} voice-matched audio entries for ${courseCode}`
    + (rejectedMap.size ? ` (${rejectedMap.size} text-matching clip(s) held back on the voice rule)` : ''))

  // Helper: link one slot on one table
  async function linkSlot(table, idCol, textCol, audioCol, lang, role) {
    let linked = 0
    let offset = 0
    let more = true
    while (more) {
      const { data: rows, error: err } = await supabase
        .from(table)
        .select(`${idCol}, ${textCol}`)
        .eq('course_code', courseCode)
        .is(audioCol, null)
        .order(idCol, { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)
      if (err) { logger.error(`linkSlot ${table}.${audioCol}: ${err.message}`); break }
      if (!rows?.length) break

      // Collect updates
      const updates = []
      for (const row of rows) {
        const norm = normalizeForAudio(row[textCol])
        if (!norm) continue
        // Key preserves ?/! — a "...?" phrase only matches a "...?" recording; if none
        // exists it stays unlinked → regenerated with correct question intonation. No
        // ?-stripping fallback (it would relink question phrases to flat statement audio).
        const mapKey = `${norm}|${lang}|${role}`
        const audioRow = audioMap.get(mapKey)
        if (audioRow) { updates.push({ id: row[idCol], audioId: audioRow.id }); continue }
        // No same-voice clip. If a wrong-voice clip DID match the text, this is a
        // refusal and must be loud: the slot stays as it is and gets regenerated,
        // never quietly filled with the wrong speaker.
        const rejected = rejectedMap.get(mapKey)
        if (rejected) {
          ledger.record({
            slot: row[idCol], table, role,
            reason: rejected.verdict.reason,
            detail: rejected.verdict.detail,
            wantedVoice: rejected.verdict.wantedVoice || wantedVoices[role] || null,
            candidateVoice: rejected.verdict.candidateVoice || rejected.row.voice_id || null,
          })
        }
      }

      // Batch update
      for (let i = 0; i < updates.length; i += BATCH) {
        const batch = updates.slice(i, i + BATCH)
        for (const u of batch) {
          const { error: upErr } = await supabase
            .from(table)
            .update({ [audioCol]: u.audioId })
            .eq('course_code', courseCode)
            .eq(idCol, u.id)
          if (!upErr) linked++
        }
      }

      more = rows.length === PAGE_SIZE
      offset += PAGE_SIZE
    }
    return linked
  }

  // Get course languages
  const { data: course } = await supabase
    .from('courses')
    .select('known_lang, target_lang')
    .eq('course_code', courseCode)
    .single()
  if (!course) throw new Error(`Course not found: ${courseCode}`)
  const { known_lang, target_lang } = course

  // Link all slots across all 3 tables
  const slots = [
    ['course_practice_phrases', 'id',      'known_text',  'known_audio_id',   known_lang,  'known'],
    ['course_practice_phrases', 'id',      'target_text', 'target1_audio_id', target_lang, 'target1'],
    ['course_practice_phrases', 'id',      'target_text', 'target2_audio_id', target_lang, 'target2'],
    ['course_legos',            'lego_id', 'known_text',  'known_audio_id',   known_lang,  'known'],
    ['course_legos',            'lego_id', 'target_text', 'target1_audio_id', target_lang, 'target1'],
    ['course_legos',            'lego_id', 'target_text', 'target2_audio_id', target_lang, 'target2'],
    ['course_seeds',            'id',      'known_text',  'known_audio_id',   known_lang,  'known'],
    ['course_seeds',            'id',      'target_text', 'target1_audio_id', target_lang, 'target1'],
    ['course_seeds',            'id',      'target_text', 'target2_audio_id', target_lang, 'target2'],
  ]

  for (const [table, idCol, textCol, audioCol, lang, role] of slots) {
    const n = await linkSlot(table, idCol, textCol, audioCol, lang, role)
    const key = `${table.replace('course_', '')}_${audioCol.replace('_audio_id', '')}`
    result[key] = n
    result.total += n
    if (n > 0) logger.info(`linkAudioIdsBatch: ${key} = ${n}`)
  }

  // Presentation linking is lego_id-keyed (no human/TTS text collision to
  // resolve) and runs in the main pass — skip it in the human-only pre-pass.
  if (humanOnly) return result

  // Presentation audio
  const presResult = await linkPresentationAudio(courseCode)
  result.presentations = presResult.linked || 0
  result.total += result.presentations

  // Component presentation audio
  const compPresResult = await linkComponentPresentationAudio(courseCode)
  result.component_presentations = compPresResult.linked || 0
  result.total += result.component_presentations

  // LOUD REFUSAL. Slots we declined to fill are reported, counted on the result
  // (so every caller and every JSON response carries the number), and queued as
  // an audio pass so the regeneration that fixes them is actually scheduled —
  // never TTS'd here, which is approval-gated.
  result.voiceRefusals = ledger.count
  result.voiceRefusalBreakdown = ledger.breakdown()
  if (ledger.count > 0) {
    logger.warn(ledger.summary())
    await queueAudioPass(supabase, {
      courseCode,
      reason: `relink refused ${ledger.count} slot(s) on the voice-match rule — regenerate in the configured voice`,
      requestedBy: 'phase8 linkAudioIdsBatch',
      metadata: ledger.toPassMetadata(),
    })
  }

  logger.info(`linkAudioIdsBatch: total linked = ${result.total} for ${courseCode}`
    + (ledger.count ? `, ${ledger.count} refused on voice` : ''))
  return result
}

// =============================================================================
// HELPER: Link presentation audio to course_legos
// =============================================================================
// Belt-and-suspenders approach: matches course_audio (role=presentation, lego_id set)
// to course_legos.presentation_audio_id. Runs after any presentation generation.
// =============================================================================
async function linkPresentationAudio(courseCode) {
  // Get all presentation audio that has lego_id set (filter pending client-side)
  let rawPres = [], presError = null
  try {
    rawPres = await readAllPages(() => supabase
      .from('course_audio')
      .select('id, lego_id, s3_key, voice_id, created_at')
      .eq('course_code', courseCode)
      .eq('role', 'presentation')
      .not('lego_id', 'is', null))
  } catch (e) { presError = e }
  const presentations = (rawPres || []).filter(p => !p.s3_key || !p.s3_key.startsWith('pending/'))

  if (presError || !presentations?.length) {
    return { linked: 0, error: presError?.message || null }
  }

  // VOICE GATE (Kai's ruling, 2026-08-19). This path keys on lego_id rather than
  // text, which does NOT make it safe: retired clips keep their lego_id, so two
  // course_audio rows can carry the same tag and the wrong-voiced one can win.
  // Only a clip in the configured presentation voice may claim the slot.
  const { data: presCourse } = await supabase
    .from('courses').select('course_code, known_lang, target_lang, dialect, voice_pool_key, known_dialect, voice_config').eq('course_code', courseCode).single()
  // The RESOLVED presentation voice (resolveVoice, Tom 2026-10-12): Tom-006 for the Tom-006 intro courses, Charlotte elsewhere.
  if (presCourse) presCourse.voice_config = await voiceConfigService.resolveVoiceConfig({ voiceConfig: presCourse.voice_config, course: presCourse, courseCode })
  const wantedPresVoice = resolveVoices(presCourse || {}).presentation
  const presLedger = new RelinkRefusalLedger(courseCode)

  // Get all LEGOs missing presentation_audio_id
  const { data: legosNeedingLink } = await supabase
    .from('course_legos')
    .select('lego_id, presentation_audio_id')
    .eq('course_code', courseCode)
    .eq('is_new', true)

  if (!legosNeedingLink?.length) return { linked: 0 }

  // Build map: lego_id -> presentation course_audio ROW, voice-matched only.
  //
  // A LEGO can carry a superseded clip AND its replacement (addition-only intro
  // refresh — see presentation-refresh-plan.cjs), so which one wins cannot be
  // left to row order: this linker runs after every generation pass, and picking
  // the wrong one here would walk the FK straight back to the superseded clip
  // the moment the replacement landed. Newest rendered, voice-gated wins.
  const presCandidates = new Map()
  const presRejected = new Map()
  for (const p of presentations) {
    const verdict = isRelinkAllowed({ role: 'presentation', wantedVoice: wantedPresVoice, candidate: p })
    if (!verdict.ok) {
      if (!presRejected.has(p.lego_id)) presRejected.set(p.lego_id, { row: p, verdict })
      continue
    }
    if (!presCandidates.has(p.lego_id)) presCandidates.set(p.lego_id, [])
    presCandidates.get(p.lego_id).push(p)
  }
  const presMap = new Map()
  for (const [legoId, rows] of presCandidates) {
    const winner = newestRenderedPresentation(rows)
    if (winner) presMap.set(legoId, winner.id)
  }

  // Update LEGOs where presentation_audio_id is NULL or doesn't match
  let linked = 0
  for (const lego of legosNeedingLink) {
    const presId = presMap.get(lego.lego_id)
    if (!presId) {
      const rejected = presRejected.get(lego.lego_id)
      if (rejected && lego.presentation_audio_id !== rejected.row.id) {
        presLedger.record({
          slot: lego.lego_id, table: 'course_legos', role: 'presentation',
          reason: rejected.verdict.reason,
          detail: rejected.verdict.detail,
          wantedVoice: rejected.verdict.wantedVoice || wantedPresVoice || null,
          candidateVoice: rejected.verdict.candidateVoice || rejected.row.voice_id || null,
        })
      }
      continue
    }
    if (lego.presentation_audio_id === presId) continue // already correct

    const legoMatch = lego.lego_id.match(/S(\d+)L(\d+)/)
    if (!legoMatch) continue

    const seedNumber = parseInt(legoMatch[1], 10)
    const legoIndex = parseInt(legoMatch[2], 10)

    // A HUMAN-recorded intro is never replaced by a synthetic one (Tom's HARD RULE 2026-10-13, shared/human-take-guard.cjs).
    if (!await mayReplaceHumanTake(supabase, { tbl: 'course_legos', match: { course_code: courseCode, seed_number: seedNumber, lego_index: legoIndex }, col: 'presentation_audio_id', to: presId }, (l) => logger.warn(l))) continue
    const { error } = await supabase
      .from('course_legos')
      .update({ presentation_audio_id: presId })
      .eq('course_code', courseCode)
      .eq('seed_number', seedNumber)
      .eq('lego_index', legoIndex)

    if (!error) linked++
  }

  if (linked > 0) {
    logger.info(`linkPresentationAudio: linked ${linked} presentation audio IDs for ${courseCode}`)
  }

  if (presLedger.count > 0) {
    logger.warn(presLedger.summary())
    await queueAudioPass(supabase, {
      courseCode,
      reason: `presentation relink refused ${presLedger.count} slot(s) on the voice-match rule — regenerate in the configured voice`,
      requestedBy: 'phase8 linkPresentationAudio',
      metadata: presLedger.toPassMetadata(),
    })
  }

  return { linked, voiceRefusals: presLedger.count, voiceRefusalBreakdown: presLedger.breakdown() }
}

/**
 * Link presentation audio to component phrases — REFUSED.
 *
 * Components are never introduced (Tom, 2026-08-06). This used to build the
 * "as in" presentation text for every component row, look up its clip and
 * bind it to `course_practice_phrases.presentation_audio_id` — the last step
 * that turned an authored component narration into something a learner could
 * hear. It now links nothing, always.
 *
 * Existing bindings are left alone: unlinking ~68k rows across 96 courses is
 * a separate, approval-gated decision. Nothing plays them (the cycles API no
 * longer emits component_intro), so they are inert.
 */
async function linkComponentPresentationAudio(courseCode) {
  logger.debug(`linkComponentPresentationAudio: ${COMPONENTS_NEVER_INTRODUCED} (${courseCode})`)
  return { linked: 0 }
}

// GET /needs/:courseCode — canonical audio-needs endpoint.
// Thin wrapper around getAudioNeeds(). Pure read, no side effects.
// Returns the same shape /generate uses to decide what to TTS, so any other
// counter (dashboard Pending, /plan, /audio-stats) can consume it for parity.
app.get('/needs/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { data: course, error: courseError } = await supabase
      .from('courses').select('*').eq('course_code', courseCode).single()
    if (courseError || !course) return res.status(404).json({ error: 'Course not found' })
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // getAudioNeeds -> classifyEnglishCopyBucket reads the configured voice to
    // decide which items are COPIED rather than rendered, so a needs count taken
    // off the unresolved config would not be the count /generate acts on.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam. With no rows in voice_language_roles this
    // returns the very same object and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    const releaseTarget = await getEffectiveReleaseTarget(courseCode, course.seed_count)
    const needs = await getAudioNeeds(courseCode, releaseTarget, course)
    return res.json({
      courseCode,
      releaseTarget,
      toGenerate: needs.toGenerate.length,
      toAuthor: needs.toAuthor.length,
      toLink: needs.toLink,
      ungeneratable: needs.stats.ungeneratable,
      missingPresentation: needs.stats.missingPresentation,
      totalSlots: needs.stats.totalSlots,
      existing: needs.stats.existing,
      missing: needs.stats.missing,
      breakdown: needs.stats.breakdown,
      unlinkedBreakdown: needs.stats.unlinkedBreakdown,
      missingBreakdown: needs.stats.missingBreakdown,
      toCopy: needs.toCopy.length,
      storageBroken: needs.stats.storageBroken,
      storageBrokenBreakdown: needs.stats.storageBrokenBreakdown,
      ledger: needs.stats.ledger,
      readyForGenerate: needs.readyForGenerate,
      presentationStatus: needs.presentationStatus
    })
  } catch (error) {
    logger.error('/needs error:', error)
    res.status(500).json({ error: error.message })
  }
})

// POST /plan - for production-api compatibility (takes courseCode in body)
app.post('/plan', async (req, res) => {
  const { courseCode } = req.body
  if (!courseCode) {
    return res.status(400).json({ error: 'courseCode required' })
  }
  // Redirect to GET handler
  req.params = { courseCode }
  return planHandler(req, res)
})

// GET /plan/:courseCode - direct access
app.get('/plan/:courseCode', planHandler)

async function planHandler(req, res) {
  try {
    const { courseCode } = req.params
    // Optional incremental scope: ?seeds=80,81 (GET) or body.seeds (POST) limits the plan.
    const rawSeeds = req.query?.seeds ?? req.body?.seeds
    const scopeSeeds = rawSeeds
      ? String(rawSeeds).split(',').map(n => parseInt(n, 10)).filter(n => !isNaN(n))
      : null

    // Get course info
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }

    const releaseTarget = await getEffectiveReleaseTarget(courseCode, course.seed_count)

    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // The /plan screen must show the voices /generate will actually use, and
    // classifyEnglishCopyBucket inside getAudioNeeds decides copy-vs-render off
    // the same config — a plan taken off the unresolved config would not be the
    // plan /generate acts on.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    // Single source of truth — same enumeration /generate uses.
    const audioNeeds = await getAudioNeeds(courseCode, releaseTarget, course, false, scopeSeeds && scopeSeeds.length ? scopeSeeds : null)

    // Cost estimation — character count of what would actually be TTS'd.
    // toAuthor items have no rendered text yet (authored inside /generate);
    // estimate frame overhead + chunk + optional seed context per item.
    const authorChars = (audioNeeds.toAuthor || []).reduce(
      (sum, n) => sum + 60 + (n.chunk || '').length + (n.seed || '').length, 0)
    const totalChars = audioNeeds.toGenerate.reduce((sum, n) => sum + (n.text || '').length, 0) + authorChars
    const estimatedCost = (totalChars / 1000) * 0.016

    // Unique-text counts for display (counts unique known-side and target-side
    // texts across LEGOs+seeds — NOT the same as TTS work, just informational).
    const { data: allLegos } = await supabase
      .from('course_legos')
      .select('known_text, target_text')
      .eq('course_code', courseCode)
      .lte('seed_number', releaseTarget)
    const { data: allSeeds } = await supabase
      .from('course_seeds')
      .select('known_text, target_text')
      .eq('course_code', courseCode)
      .eq('status', 'released')
      .lte('seed_number', releaseTarget)
    const uniqueTexts = new Set()
    for (const src of [...(allLegos || []), ...(allSeeds || [])]) {
      if (!isPunctuationOnly(src.known_text)) uniqueTexts.add(`known|${normalizeText(src.known_text)}`)
      if (!isPunctuationOnly(src.target_text)) uniqueTexts.add(`target|${normalizeText(src.target_text)}`)
    }
    const uniqueKnownTexts = [...uniqueTexts].filter(k => k.startsWith('known|')).length
    const uniqueTargetTexts = [...uniqueTexts].filter(k => k.startsWith('target|')).length

    // Total presentations needed = is_new LEGOs in window
    const { count: totalPresentationsNeeded } = await supabase
      .from('course_legos')
      .select('id', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .eq('is_new', true)
      .lte('seed_number', releaseTarget)

    // Phrase count for display
    const { count: totalPhrases } = await supabase
      .from('course_practice_phrases')
      .select('id', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .lte('seed_number', releaseTarget)

    res.json({
      courseCode,
      releaseTarget,
      course: {
        displayName: course.display_name,
        knownLang: course.known_lang,
        targetLang: course.target_lang,
        voiceConfig: course.voice_config
      },
      // Truth: missing = what /generate will TTS (existing texts + intros it
      // will author itself in the same run)
      missing: audioNeeds.toGenerate.length + (audioNeeds.toAuthor?.length || 0),
      // Intros /generate will author (frame judgment) before TTS-ing them
      toAuthor: audioNeeds.toAuthor?.length || 0,
      // Free: rows whose audio already exists, just need the audio_id binding
      linkable: audioNeeds.toLink,
      // Clone once, copy everywhere: known-side items /generate will S3-copy
      // from another course's clone-voice audio instead of TTS-ing (0 chars,
      // 0 cost — already excluded from `missing`/estimatedCost above).
      copyable: audioNeeds.toCopy?.length || 0,
      // Dashboard "total" stays the union of slots vs. actual existing
      existing: audioNeeds.stats.existing,
      total: audioNeeds.stats.totalSlots,
      totalPhrases: totalPhrases || 0,
      totalPresentationsNeeded: totalPresentationsNeeded || 0,
      uniqueKnownTexts,
      uniqueTargetTexts,
      estimatedCost: `$${estimatedCost.toFixed(2)}`,
      estimatedChars: totalChars,
      ungeneratable: audioNeeds.stats.ungeneratable,
      readyForGenerate: audioNeeds.readyForGenerate,
      presentationStatus: audioNeeds.presentationStatus,
      breakdown: audioNeeds.stats.breakdown,
      ledger: audioNeeds.stats.ledger
    })
  } catch (error) {
    logger.error('Plan error:', error)
    res.status(500).json({ error: error.message })
  }
}

// =============================================================================
// GET INVENTORY - Audio summary for a course
// =============================================================================

app.get('/inventory/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params

    const { data, error } = await supabase
      .rpc('get_course_audio_summary', { p_course_code: courseCode })

    if (error) throw error

    res.json({
      courseCode,
      inventory: data || []
    })
  } catch (error) {
    logger.error('Inventory error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST GENERATE - Generate missing audio (requires approval)
// =============================================================================

app.post('/generate/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params

    // Human-voice-only courses are never synthesised (Tom 2026-07-25: Welsh
    // cym_* courses are human-recorded). Skip up front with a logged notice
    // rather than letting the render loop error downstream per-clip.
    if (isHumanVoiceCourse(courseCode)) {
      logger.info(`[/generate] SKIP ${courseCode}: human-voice-only course — no TTS generated (Tom's ruling 2026-07-25)`)
      return res.json({ skipped: true, reason: 'human-voice-only-course', courseCode, generated: 0 })
    }

    // Stamped before any render so the post-run audio gate can scope itself to
    // exactly the clips THIS pass minted (see the gate call at completion).
    const runStartedAt = new Date().toISOString()

    const { dryRun = false, limit = 50000, concurrency: requestedConcurrency, roles: requestedRoles, seeds: requestedSeeds, authorScope: requestedAuthorScope } = req.body  // High default for bulk generation
    const authorScope = ['all', 'lego', 'none'].includes(requestedAuthorScope) ? requestedAuthorScope : 'all'
    // Optional incremental scope: restrict generation to specific seed numbers.
    const scopeSeeds = Array.isArray(requestedSeeds) && requestedSeeds.length
      ? requestedSeeds.map(n => parseInt(n, 10)).filter(n => !isNaN(n))
      : null

    // Use requested concurrency if provided, clamped to 1-20, otherwise use env/default
    const concurrencyToUse = requestedConcurrency
      ? Math.max(1, Math.min(20, parseInt(requestedConcurrency, 10) || CONCURRENCY))
      : CONCURRENCY

    // Get course with voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }

    // THE LANGUAGE CAST IS APPLIED ONCE, HERE. Everything below in this handler
    // reads `course.voice_config`, so resolving it at the fetch is the single
    // seam that covers the whole generate path rather than ten call sites.
    // With no rows in voice_language_roles this returns the very same object
    // and nothing about this render changes (Tom's ruling, 2026-08-29).
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    const voiceConfig = course.voice_config || {}
    const voices = voiceConfig.voices || voiceConfig  // Support both nested and flat structure
    // Require real voiceIds, not just role objects: deu_at_for_eng had a known
    // voice of empty strings, which sailed past the object check and then
    // failed all 11,606 known items with "voiceId.split is not a function".
    const missingVoiceRoles = ['known', 'target1'].filter(r => !voices[r] || !voices[r].voiceId)
    if (missingVoiceRoles.length) {
      return res.status(400).json({
        error: 'Course missing voice configuration',
        missingRoles: missingVoiceRoles,
        voiceConfig
      })
    }

    // Release target — generate audio for all decomposed seeds
    // Uses actual max decomposed seed_number, not a configured cap
    const releaseTarget = await getEffectiveReleaseTarget(courseCode, course.seed_count)

    const PAGE_SIZE = 1000  // Used by component presentation section below

    // =========================================================================
    // UNIFIED AUDIO NEEDS DETECTION
    // Uses getAudioNeeds() — same source of truth as /plan endpoint.
    // Finds unlinked slots (NULL audio_id), tries to link existing audio,
    // then determines what actually needs TTS generation.
    // =========================================================================

    // Helper to get voice settings from config (supports nested voices structure).
    // ALWAYS canonical: this used to return '<provider>_<id>' when the course's
    // voice_config happened to carry a `provider` key and a BARE id when it did
    // not, which is the main /generate path's share of the 104,728 bare rows —
    // and a bare id also breaks TTS dispatch below, which splits on '_' to find
    // the provider. An unresolvable voice returns null exactly as an absent one
    // does, so the item fails on its own ("No voice configured for role …")
    // instead of taking the whole course's generate down with it.
    const getVoiceForRole = (role) => {
      const v = voices[role]
      if (!v) return null
      const raw = typeof v === 'string' ? v : v.voiceId
      if (!raw) return null // empty voiceId → null, never the config object
      const canonical = tryCanonicalClipVoiceId(raw, typeof v === 'string' ? undefined : v.provider)
      if (!canonical) {
        logger.warn(`getVoiceForRole(${role}): cannot canonicalise voice ${JSON.stringify(raw)} — fix the course voice_config (provider missing/unknown)`)
        return null
      }
      return canonical
    }
    // Render speed: 1.0 on a course whose target voices carry an app-played
    // playbackSpeed (Tom 2026-09-26: the app slows target voices; speed is
    // never baked into audio); the legacy per-slot settings.speed otherwise.
    const getSpeedForRole = (role) => courseVoiceConfig.renderSpeedFor(voiceConfig, role)

    // Step A: Try to link any unlinked audio before generating
    try {
      const linkResults = await linkAudioIds(courseCode)
      if (linkResults.total > 0) {
        logger.info(`Pre-generate link: bound ${linkResults.total} existing audio records`)
      }
    } catch (linkErr) {
      logger.warn(`Pre-generate link failed: ${linkErr.message}`)
    }

    // Step A2 (job #506): human-authored presentation lines whose LEGO has
    // moved are judged (keep / reword / escalate) BEFORE we work out what to
    // render, so a render never speaks a line that no longer fits its LEGO.
    // Dry runs judge nothing; they report what a live run would judge.
    let humanAuthoredOutcomes = []
    try {
      const resolved = await humanAuthored.resolveForCourse(supabase, course, { dryRun, by: 'phase8 /generate' })
      humanAuthoredOutcomes = resolved.outcomes
      for (const o of humanAuthoredOutcomes) {
        emitProgress(supabase, courseCode, `Human-authored presentation ${o.lego_id}: ${o.outcome} — ${o.message}`, { phase: 'audio', action: 'human-authored-presentation', lego_id: o.lego_id, outcome: o.outcome })
      }
    } catch (haErr) {
      // Loud, and fatal to the run: rendering on unresolved marks is exactly
      // the silent-overwrite the ruling forbids.
      throw new Error(`human-authored presentation lines could not be resolved for ${courseCode}: ${haErr.message}`)
    }

    // Step B: Find what still needs generating (after linking)
    const audioNeeds = await getAudioNeeds(courseCode, releaseTarget, course, false, scopeSeeds)

    // Step B-1: Purge stale pending presentation rows (text frozen before a
    // known_text edit). getAudioNeeds already dropped them from TTS and queued
    // their LEGOs for re-authoring; leaving the rows behind would resurrect
    // the old gloss on the next run. Pending rows are text placeholders only
    // (s3_key 'pending/…', no S3 asset), so this deletes no generated audio.
    if (!dryRun && audioNeeds.stalePendingIds?.length) {
      const staleIds = audioNeeds.stalePendingIds
      for (let i = 0; i < staleIds.length; i += 100) {
        // ALLOW-DELETE: stale PENDING placeholders only (s3_key pending/…, no S3 asset) — see the comment above.
        const { error: purgeError } = await supabase
          .from('course_audio')
          .delete()
          .in('id', staleIds.slice(i, i + 100))
        if (purgeError) logger.warn(`Stale pending purge batch failed: ${purgeError.message}`)
      }
      logger.info(`Purged ${staleIds.length} stale pending presentation row(s) for ${courseCode}`)
      emitProgress(supabase, courseCode, `Purged ${staleIds.length} stale presentation placeholder(s) (text predates known_text edits) — re-authoring from current text`, { phase: 'audio', action: 'purge-stale-presentations', count: staleIds.length })
    }

    // Step B0: Author missing introduction text inline (frozen frame +
    // context judgment via Sonnet on the CLI). This replaces the separate
    // "Generate Missing Presentation Text" stage and its readiness gate —
    // one button does author → TTS → bind. dryRun authors nothing (no CLI
    // spend); it reports what WOULD be authored.
    let authoredIntros = []
    let authorFlags = []
    let authorIntroWarnings = []
    // authorScope narrows which intros may be authored, so a spend approval
    // can be expressed at the call instead of by editing content. 'all'
    // (default) is today's behaviour; 'lego' authors LEGO intros only and
    // leaves component intros untouched; 'none' authors nothing and renders
    // only text that already exists. Used 2026-08-05 to finish the fra
    // re-voice under an approval covering deleted LEGO intros but not the
    // never-authored component-intro backlog.
    if (authorScope !== 'all' && audioNeeds.toAuthor?.length) {
      const before = audioNeeds.toAuthor.length
      audioNeeds.toAuthor = authorScope === 'none'
        ? []
        : audioNeeds.toAuthor.filter(a => a.lego_id)
      logger.info(`authorScope=${authorScope}: ${before} → ${audioNeeds.toAuthor.length} intro(s) eligible for authoring`)
    }
    if (!dryRun && audioNeeds.toAuthor?.length) {
      const template = await getOrCreatePresentationTemplate(course.known_lang)
      const targetLangName = getLocalisedLangName(course.target_lang, course.known_lang)
      const knownLangName = getLocalisedLangName(course.known_lang, 'eng')
      emitProgress(supabase, courseCode, `Authoring ${audioNeeds.toAuthor.length} introductions (frame judgment)…`, { phase: 'audio', action: 'author', total: audioNeeds.toAuthor.length })
      const authored = await presentationAuthor.authorPresentations(supabase, course, audioNeeds.toAuthor, {
        template,
        targetLangName,
        knownLangName,
        onProgress: (done, total) => {
          logger.info(`Authoring intros: ${done}/${total}`)
          // Surface authoring in /status: the batch runner's stall guard reads
          // the progress fingerprint, and authoring can legitimately run for
          // an hour-plus (per-batch CLI timeouts) with no TTS item progress.
          currentWork.active = true
          currentWork.operation = 'author'
          currentWork.courseCode = courseCode
          currentWork.current = done
          currentWork.total = total
        }
      })
      authoredIntros = authored.authored
      authorFlags = authored.flags
      if (authorFlags.length) {
        await presentationAuthor.recordAuthorFlags(supabase, courseCode, authorFlags)
        emitProgress(supabase, courseCode, `Author flagged ${authorFlags.length} possible content issue(s) — see content feedback`, { phase: 'audio', action: 'author-flags', count: authorFlags.length })
      }
      const bCount = authoredIntros.filter(a => a.frame === 'B').length
      emitProgress(supabase, courseCode, `Authored ${authoredIntros.length} introductions (${bCount} with context, ${authoredIntros.length - bCount} bare)`, { phase: 'audio', action: 'authored', total: authoredIntros.length })

      // THE SOFT GUARD (job #247·AH). An intro is authored here only when the
      // LEGO has no intro row left at all, so the old words survive only in a
      // SOFT mark (a hard-marked LEGO never reaches the author). Warn, show the
      // marked words beside the authored ones, suggest carrying the example —
      // never block, never substitute.
      try {
        const introCtx = await introAuthorship.loadIntroContext(supabase, course, { activeTemplate: template })
        if (introCtx.softMarks.size) {
          authorIntroWarnings = introAuthorship.warningsFor(introCtx, authoredIntros.filter(a => a.lego_id).map(a => ({
            lego_id: a.lego_id, oldText: null, newText: a.text, knownText: a.chunk,
          })))
          const summary = introAuthorship.summariseWarnings(authorIntroWarnings)
          if (summary) {
            for (const w of authorIntroWarnings) logger.warn(`[IntroSoftGuard] ${w.message}`)
            logger.warn(`[IntroSoftGuard] ${courseCode}: ${summary}`)
          }
        }
      } catch (guardErr) {
        logger.warn(`[IntroSoftGuard] ${courseCode}: could not check authored intros against soft marks (${guardErr.message}) — authoring carries on`)
      }
    }

    // Step B2: If items are "linkable" but nothing actually linked (link step ran
    // but linked 0), the "linkable" items are stuck — normalization mismatch between
    // JS normalizeForAudio and DB text_normalized prevents the RPC from matching.
    // Reclassify them as "to generate" so TTS runs and creates correct records.
    if (audioNeeds.toLink > 0 && audioNeeds.toGenerate.length === 0) {
      logger.warn(`${audioNeeds.toLink} items stuck as "linkable" — reclassifying all unlinked as "to generate"`)
      // Re-run but skip the existingSet check — treat everything unlinked as needing TTS
      const forceNeeds = await getAudioNeeds(courseCode, releaseTarget, course, true)
      audioNeeds.toGenerate = forceNeeds.toGenerate
      audioNeeds.toLink = 0
      logger.info(`Reclassified: now ${audioNeeds.toGenerate.length} to generate`)
    }

    // Step B3: "Clone once, copy everywhere" — copy first, TTS only the
    // remainder. audioNeeds.toCopy already excludes anything still in
    // audioNeeds.toGenerate (see classifyEnglishCopyBucket), so this can only
    // add coverage, never re-render a phrase the clone already has. Skipped
    // entirely on dryRun — a preview must never write.
    let copyBucketResult = { copied: 0, failed: 0 }
    if (!dryRun && audioNeeds.toCopy?.length) {
      copyBucketResult = await executeCopyBucket(courseCode, course.known_lang, audioNeeds.toCopy)
      logger.info(`Copy bucket for ${courseCode}: ${copyBucketResult.copied} copied, ${copyBucketResult.failed} failed (0 TTS calls for these)`)
    }

    // Add voice config to each item. Always resolve from voice_config — the
    // role determines the voice. Don't trust item.voice_id from pending rows;
    // some flows store it without the provider prefix (e.g. "pt-PT-RaquelNeural"
    // instead of "azure_pt-PT-RaquelNeural"), which breaks TTS dispatch.
    // Presentations get the dedicated resolver: explicit config wins, then
    // the English clone for eng-known courses, then the known-role voice —
    // so courses without voices.presentation no longer fail those items.
    // resolvePresentationVoiceId now returns a canonical id and throws on a
    // config it cannot resolve. Presentation items then fail individually with
    // the usual "No voice configured for role: presentation" instead of the
    // whole course's generate 500-ing on one bad config.
    let presentationVoiceId = null
    try {
      presentationVoiceId = presentationAuthor.resolvePresentationVoiceId(course)
    } catch (voiceErr) {
      logger.warn(`resolvePresentationVoiceId(${courseCode}): ${voiceErr.message} — presentation items will fail until voice_config is fixed`)
    }
    // The language on the item is the identity column. It comes from the course
    // row (known_lang/target_lang) and is normally already canonical; carrying
    // the error on the item rather than throwing here keeps one broken course
    // field from taking every role down with it.
    const withCanonicalLanguage = (item) => {
      const language = tryCanonicalLanguage(item.language)
      if (language) return { ...item, language }
      return { ...item, identityError: `cannot canonicalise language ${JSON.stringify(item.language)} — fix the course's known_lang/target_lang` }
    }
    // Gendered known languages: a known/presentation item's voice follows its
    // TEXT when the course has byGender voices (null context otherwise — the
    // role voice, exactly as before).
    const knownGenderCtx = await knownGenderContextFor(courseCode, voices)
    const voiceForItem = (item) => {
      const gendered = knownVoiceIdForClip(knownGenderCtx, { role: item.role, text: item.text, legoId: item.lego_id })
      if (gendered) return gendered
      return item.role === 'presentation' ? presentationVoiceId : getVoiceForRole(item.role)
    }
    const needed = audioNeeds.toGenerate.map(item => withCanonicalLanguage({
      ...item,
      voiceId: voiceForItem(item),
      speed: getSpeedForRole(item.role)
    }))

    // Freshly authored intros join the same TTS queue
    for (const a of authoredIntros) {
      needed.push(withCanonicalLanguage({
        text: a.text,
        language: course.known_lang,
        role: 'presentation',
        lego_id: a.lego_id || null,
        phrase_id: a.phrase_id || null,
        voiceId: presentationVoiceId,
        speed: getSpeedForRole('presentation')
      }))
    }

    logger.info(`Audio needs: ${audioNeeds.stats.missing} missing total, ${audioNeeds.toLink} linkable, ${audioNeeds.toGenerate.length} need TTS, ${authoredIntros.length} freshly authored`)


    // COMPONENTS ARE NEVER INTRODUCED — the money-path guard (Tom, 2026-08-06).
    // A `presentation` item carrying a phrase_id rather than a lego_id IS a
    // component introduction: presentation audio only ever belongs to a LEGO
    // or a component row, and this is the last place either can reach TTS.
    // Refuse loudly rather than spend money narrating a tiling part.
    const componentPresentationItems = needed.filter(
      n => n.role === 'presentation' && n.phrase_id && !n.lego_id
    )
    if (componentPresentationItems.length > 0) {
      logger.error(
        `[generate] ${componentPresentationItems.length} component presentation item(s) reached the TTS queue for ${courseCode}: ` +
        componentPresentationItems.slice(0, 3).map(n => n.phrase_id).join(', ')
      )
      refuseComponentPresentation('generate')
    }

    // Filter by requested roles if specified (e.g. roles: ['known', 'presentation'])
    if (requestedRoles && Array.isArray(requestedRoles) && requestedRoles.length > 0) {
      const allowedRoles = new Set(requestedRoles)
      const beforeCount = needed.length
      const filtered = needed.filter(n => allowedRoles.has(n.role))
      logger.info(`Role filter [${requestedRoles.join(', ')}]: ${beforeCount} → ${filtered.length} items`)
      needed.length = 0
      needed.push(...filtered)
    }

    // Deduplicate using normalizeText for consistent keys (matches existingSet logic).
    // Presentation items keep their bind target in the key — two intros can
    // render identical text for different LEGOs/components, and collapsing
    // them would silently drop one of the FK binds.
    logger.info(`Before dedup: ${needed.length} items (known=${needed.filter(n=>n.role==='known').length}, target1=${needed.filter(n=>n.role==='target1').length}, target2=${needed.filter(n=>n.role==='target2').length}, presentation=${needed.filter(n=>n.role==='presentation').length})`)
    const deduped = [...new Map(
      needed.map(n => [`${normalizeText(n.text)}|${n.language}|${n.role}${n.role === 'presentation' ? `|${n.lego_id || n.phrase_id || ''}` : ''}`, n])
    ).values()]
    logger.info(`After dedup: ${deduped.length} unique items`)

    // THE CAST GATE, PLANNED (Tom 2026-10-10 02:36Z, r-2026-10-10-no-clip-is-rendered-in-any:
    // "No clips should be being made in ANY course I haven't set Cartesia voices for").
    // The door refuses every render outside the language's Cartesia cast
    // (services/shared/voice-cast-gate.cjs); this only makes the plan and the log
    // say so up front. Uncast items still go to the door — a library clip may
    // answer them for free — and a refusal is counted as skippedUncast, never as
    // a failure and never as planned spend.
    // The limit is applied AFTER the split, cast lines first (#689): a head of
    // uncast lines must never fill the limit and starve the cast lines behind it.
    const castPlan = castGate.limitCastFirst(await castGate.partitionByCast(deduped, courseCode), limit)
    const uniqueNeeded = castPlan.items
    for (const s of castPlan.summary) logger.warn(`[CastGate] ${courseCode}: ${s.count} ${s.role} line(s) in ${s.language} will not be rendered (${s.voiceId}: ${s.reason}) — only a library clip can fill them`)

    // Load pre-computed gender expansions from DB.
    // Loaded UNCONDITIONALLY (2026-09-03). GENDERED_LANGUAGES means "this language
    // agrees with the SPEAKER's gender" and gates the Haiku expander; it is the wrong
    // question for the two-voice referent mechanism, where the known side leaves a
    // third-person referent open and the target (e.g. English) must choose his/her.
    // The map is course-scoped and comes back empty for every course with no rows,
    // so nothing changes anywhere else. Do NOT add 'eng' to GENDERED_LANGUAGES —
    // that would set the expander generating speaker-gender English estate-wide.
    let genderMap = new Map()
    if (!dryRun) {
      genderMap = await genderHaikuService.loadGenderMap(courseCode, supabase)
      logger.info(`Loaded ${genderMap.size} gender expansions from DB`)
    }

    if (dryRun) {
      return res.json({
        dryRun: true,
        // EVERY line the pass would take to the door, uncast included (#689): an
        // uncast line can still be filled from the library, so a plan with only
        // uncast lines left is not "nothing to do" — a driver that read it as
        // done stopped before reuse ran.
        wouldGenerate: castPlan.items.length + (audioNeeds.toAuthor?.length || 0),
        // Upper bound on the characters this pass would send a provider (reuse
        // can only lower it) — cast lines only, since the gate renders no other.
        // A driver sets its budget against this (job #425).
        wouldSpendChars: castPlan.cast.reduce((n, i) => n + String(i.text || '').length, 0),
        // Lines in this pass the cast gate will not render (Tom 2026-10-10); `uncast` tallies the whole queue.
        wouldSkipUncast: castPlan.uncast.length,
        uncast: castPlan.summary,
        wouldAuthor: audioNeeds.toAuthor?.length || 0,
        wouldCopy: audioNeeds.toCopy?.length || 0,
        wouldPurgeStalePresentations: audioNeeds.stalePendingIds?.length || 0,
        samples: uniqueNeeded.slice(0, 10),
        authorSamples: (audioNeeds.toAuthor || []).slice(0, 5),
        humanAuthored: [...humanAuthoredOutcomes, ...(audioNeeds.humanAuthored || [])]
      })
    }

    // No budget, no paid pass (job #430) — refused before any work starts.
    const plannedPassChars = castPlan.cast.reduce((n, i) => n + String(i.text || '').length, 0)
    const passBudget = resolvePassBudget(req.body.budgetChars, plannedPassChars)
    if (!passBudget.ok) {
      logger.error(`[SpendCap] ${courseCode}: REFUSED — ${passBudget.error}`)
      return res.status(400).json({ error: 'BUDGET_REQUIRED', message: passBudget.error, wouldSpendChars: plannedPassChars, smallPassBudgetChars: SMALL_PASS_BUDGET_CHARS })
    }
    if (passBudget.defaulted) logger.warn(`[SpendCap] ${courseCode}: no budgetChars given; a ${plannedPassChars}-char pass runs under the small-pass budget of ${SMALL_PASS_BUDGET_CHARS}`)

    // Start progress tracking
    startWork('generate', courseCode, uniqueNeeded.length)

    // Emit narrative beat
    const roleCounts = {}
    for (const n of uniqueNeeded) roleCounts[n.role] = (roleCounts[n.role] || 0) + 1
    const roleDesc = Object.entries(roleCounts).map(([r, c]) => `${c} ${r}`).join(', ')
    emitProgress(supabase, courseCode, `Audio generation started: ${uniqueNeeded.length} files (${roleDesc})`, { phase: 'audio', action: 'generate', total: uniqueNeeded.length, roles: roleCounts })

    // Process items in parallel with concurrency limit
    logger.info(`Generating ${uniqueNeeded.length} audio files with concurrency=${concurrencyToUse}`)

    const results = { success: 0, failed: 0, errors: [], skippedUncast: 0, dataErrors: [] }
    // A-137 cross-course reuse: on unless this request asked for fresh bytes.
    const reuseOpts = reuseOptsFromRequest(req)
    results.reuse = newReuseCounters()
    // Slots this pass filled — by the reuse guard directly, and by the linker
    // below. A pass that fills none is a loop's signature (see noProgress).
    results.attached = 0
    // SPEND CAP — an invariant of the render, not a monitor (job #383). A fill
    // pass may spend at most RUN_SPEND_FACTOR x the characters it set out to
    // render (headroom for veracity re-renders); past that it is rendering
    // something it never planned to, and it stops.
    const spendCap = runSpendCap(castPlan.cast, { ceilingChars: passBudget.budgetChars })
    results.midLinked = 0
    const passJob = `phase8 /generate ${courseCode} ${runStartedAt}${req.body.job ? ` (${String(req.body.job).slice(0, 80)})` : ''}`
    // Pre-publish veracity gate (services/audio-veracity.cjs). ON by default;
    // announceStatus prints one LOUD line if it is off or cannot run, so
    // "published unchecked" can never be mistaken for "published clean".
    results.veracity = veracity.newStats()
    veracity.announceStatus(logger)
    // Course boundary for graduated sampling (Tom, 2026-08-13): trust accrues
    // course by course through a run, so the sampler has to be told where one
    // course ends and the next begins.
    const sampleRate = veracity.startCourse(courseCode)
    logger.info(`[audio-veracity] ${courseCode}: Whisper hears ${veracity.sampleRateLabel(sampleRate.rate)} TTS clips to start, relaxing by tens while clean, never Welsh, record-only (Tom, r-2026-11-07)`); void sampleRate

    // Bind presentation audio to its consumers: the course_legos FK AND the
    // lego_introductions projection (both read live by the learning app —
    // cycles.ts reads the FK, useScriptCache reads lego_introductions), or
    // the component phrase FK. One helper so the projections never diverge.
    const bindPresentationAudio = async (item, audioRowId, durationMs) => {
      if (item.lego_id) {
        let humanHeld = false
        const legoMatch = item.lego_id.match(/S(\d+)L(\d+)/)
        if (legoMatch) {
          const legoSlot = { course_code: courseCode, seed_number: parseInt(legoMatch[1], 10), lego_index: parseInt(legoMatch[2], 10) }
          humanHeld = !await mayReplaceHumanTake(supabase, { tbl: 'course_legos', match: legoSlot, col: 'presentation_audio_id', to: audioRowId }, (l) => logger.warn(l))
          const { error: updateError } = humanHeld ? { error: null } : await supabase
            .from('course_legos')
            .update({ presentation_audio_id: audioRowId })
            .eq('course_code', courseCode)
            .eq('seed_number', legoSlot.seed_number)
            .eq('lego_index', legoSlot.lego_index)
          if (updateError) {
            logger.warn(`Could not update course_legos.presentation_audio_id for ${item.lego_id}: ${updateError.message}`)
          }
        }
        const { error: introError } = humanHeld ? { error: null } : await supabase   // the projection follows the FK: a held human intro stays in both
          .from('lego_introductions')
          .upsert({
            course_code: courseCode,
            lego_id: item.lego_id,
            presentation_audio_id: audioRowId,
            audio_uuid: audioRowId,
            ...(durationMs ? { duration_ms: durationMs } : {})
          }, { onConflict: 'course_code,lego_id', ignoreDuplicates: false })
        if (introError) {
          logger.warn(`Could not upsert lego_introductions for ${item.lego_id}: ${introError.message}`)
        }
      } else if (item.phrase_id) {
        const phraseHumanHeld = !await mayReplaceHumanTake(supabase, { tbl: 'course_practice_phrases', key: item.phrase_id, col: 'presentation_audio_id', to: audioRowId }, (l) => logger.warn(l))
        const { error: phraseError } = phraseHumanHeld ? { error: null } : await supabase
          .from('course_practice_phrases')
          .update({ presentation_audio_id: audioRowId })
          .eq('id', item.phrase_id)
        if (phraseError) {
          logger.warn(`Could not update phrase presentation_audio_id (${item.phrase_id}): ${phraseError.message}`)
        }
      }
    }

    // Helper to generate a single audio item
    const generateItem = async (item) => {
      // An identity we could not compose is a failure of THIS item — never a
      // reason to write a row under a spelling no reader can find.
      if (item.identityError) throw new Error(item.identityError)

      // PRECIOUS-AUDIO GUARD: if a human recording occupies this exact audio key
      // (a re-recorded row keeps its original voice_id), never TTS over it — the
      // upsert below would flip origin back to 'tts' and repoint s3_key.
      // (No voiceId → no upsert key to collide with; the item fails at TTS
      // dispatch below exactly as it always did.)
      if (item.voiceId) {
        const guardedHuman = await humanRowAtAudioKey(
          courseCode, normalizeForAudio(item.text), item.language, item.role, item.voiceId
        )
        if (guardedHuman) {
          updateWork(item.text, true)
          logger.info(`[PreciousAudio] SKIP generate: "${item.text.substring(0, 40)}" (${item.role}) — human recording ${guardedHuman.id} holds this key`)
          return { success: true, item, skippedHuman: true }
        }
      }

      // -----------------------------------------------------------------------
      // THE ONE REUSE PATH — per language, never per course (Tom: recordings
      // are per language; course rows only point at them). Any clip of these
      // words, in this language, in ANY voice (recast = new content only, Tom 2026-09-26), in ANY course including this
      // one, whatever role it was rendered under (A-137), answers the item:
      // this course points at it and nothing is rendered.
      //
      // Unconditional on a fill pass (job #383). reuse:false used to switch
      // this off, and a fill pass has no business rendering words the language
      // already holds in any voice — fresh bytes are what /regenerate-* is for.
      // Fails CLOSED: a lookup or pointer-write error fails this item (free,
      // retried next pass) instead of falling through to a paid render.
      // -----------------------------------------------------------------------
      {
        if (!reuseOpts.enabled) logger.warn(`[Reuse] reuse:false ignored on a fill pass — ${item.role} "${item.text.substring(0, 40)}"`)
        const lookup = await lookupSiblingClip(
          courseCode, item.text, item.language, item.voiceId,
          { includeOwnCourse: true, ownCourseOnly: item.role === 'presentation' })
        if (lookup.status === 'error') {
          results.reuse.lookupErrors++
          throw new Error(`reuse lookup failed, not rendering blind: ${lookup.error}`)
        }
        const clip = lookup.clip
        if (clip?.s3_key) {
          let audioId = null
          if (isThisSlotsOwnRow(clip, courseCode, item.role)) {
            // This course's own row for this slot: point at it, write nothing.
            audioId = clip.id
            results.reuse.ownCourse++
          } else {
            const { data: pointer, error: pointerError } = await supabase
              .from('course_audio')
              .upsert({
                course_code: courseCode,
                text: item.text,
                text_normalized: normalizeForAudio(item.text),
                language: item.language,
                role: item.role,
                voice_id: tryCanonicalClipVoiceId(item.voiceId) || item.voiceId, // the slot's cast voice; the lookup is voice-bound, so the clip speaks it
                origin: 'tts',
                s3_key: clip.s3_key,
                duration_ms: clip.duration_ms,
                lego_id: item.lego_id || null,
                word_boundaries: clip.word_boundaries || null
              }, {
                onConflict: 'course_code,text_normalized,language,role,voice_id'
              })
              .select('id')
              .single()
            if (pointerError || !pointer) {
              results.reuse.linkErrors++
              throw new Error(`pointer to existing clip ${clip.s3_key} failed, not rendering blind: ${pointerError?.message || 'no row'}`)
            }
            audioId = pointer.id
            results.reuse.reused++
          }
          const n = item.role === 'presentation'
            ? (await bindPresentationAudio(item, audioId, clip.duration_ms), 1)
            : await attachClipToNullSlots(courseCode, item.text, item.role, audioId)
          results.attached += n
          updateWork(item.text, true)
          logger.info(`Shared: ${item.role} - "${item.text.substring(0, 40)}..." → ${clip.course_code === courseCode ? 'own' : clip.course_code} clip, ${n} slot(s) attached, no render`)
          return { success: true, item, shared: true }
        }
      }

      // DICE AND SPLICE (job #516, Tom 2026-10-11): an English-known presentation intro is never rendered whole (the voicing policy
      // refuses it) — it is spliced from existing Charlotte clips through the same entry the render route uses, rendering only a
      // piece that exists nowhere. Bound exactly like a rendered presentation clip.
      // NEW INTRO BUILDS ONLY (Tom 2026-11-22, r-2026-11-22-ssi-intros-are-two-parts-from): this branch is reached only for an intro
      // slot with no clip, after library-first above, so an existing course keeps the intros it has (fry_for_eng included) and the
      // two-part model never re-renders one. The two parts are joined into ONE presentation clip, so the learner app is unchanged.
      if (item.role === 'presentation' && introSplice.planIntro(item.text, course)) {
        const spliced = await renderClip({ courseCode, role: 'presentation', text: item.text, legoId: item.lego_id || null, language: 'eng',
          voiceId: voicingPolicy.config.englishVoice, purpose: 'phase8 fill: spliced presentation intro (job #516)', requestedBy: 'phase8-fill' }, buildRenderDeps())
        if (spliced && spliced.audioId) {
          await bindPresentationAudio(item, spliced.audioId, spliced.durationMs)
          results.attached++
          updateWork(item.text, true)
          logger.info(`Spliced intro (${spliced.source}): "${item.text.substring(0, 50)}" → ${spliced.audioId}, ${spliced.charsSpent || 0} chars`)
          return { success: true, item, spliced: true }
        }
      }

      // Determine TTS provider from voice config
      // Voice format: azure_es-ES-ElviraNeural or elevenlabs_voiceId
      if (typeof item.voiceId !== 'string' || !item.voiceId) {
        throw new Error(`No voice configured for role ${item.role} — fill in the course voice_config`)
      }
      const [provider, voiceName] = item.voiceId.split('_', 2)

      // Use speed from voice config (everything is a parameter!)
      const speed = item.speed || 1.0

      // Gender expansion for target language audio
      // Pre-computed by Haiku (or regex fallback for marker-based text)
      let textForTTS = item.text
      const storedReading = genderHaikuService.storedGenderReading(genderMap, item.text, item.language, item.role)
      if (storedReading) {
        textForTTS = storedReading
        logger.info(`Gender: "${item.text}" → "${textForTTS}" (${item.role})`)
      } else if ((item.role === 'target1' || item.role === 'target2') && genderService.hasGenderMarker(item.text)) {
        // Fallback: text with explicit markers like "cansado(a)" — use regex expander
        const markerResult = genderService.analyzeAndExpand(item.text, item.language, item.role)
        if (markerResult.wasModified) {
          textForTTS = markerResult.expandedText
          logger.info(`Gender (marker): "${item.text}" → "${textForTTS}" (${item.role})`)
        }
      }

      // Render + master ONE attempt. Everything the veracity gate may need to
      // repeat lives in here; nothing outside it is allowed to publish.
      const renderAndMaster = async () => {
        let rawAudioBuffer, wordBoundaries
        // The pass cap is charged per PROVIDER ATTEMPT (door.onAttempt, called by
        // tts-service renderWithRetry before each billed send), so retries and
        // re-rolls count against spendCap and the render/attach breaker (job
        // #430); a door answer from the clip library is not charged at all.
        if (provider === 'azure') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true, job: passJob, onAttempt: spendCap.charge },
            subscriptionKey: process.env.AZURE_SPEECH_KEY,
            region: process.env.AZURE_SPEECH_REGION || 'westeurope',
            voiceName: voiceName,
            speed
          }))
        } else if (provider === 'elevenlabs') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
            // An ElevenLabs config carries no locale, so the door cannot name the clip without the line's language and
            // refused every ElevenLabs fill item (job #28: deu_ch target2, "cannot name this clip (language unknown)").
            door: { courseCode, language: item.language, intro: item.role === 'presentation', voiceBound: true, job: passJob, onAttempt: spendCap.charge },
            apiKey: process.env.ELEVENLABS_API_KEY,
            voiceId: voiceName,
            speed,
            // The cast's model + stability (job #28): without them a fill renders multilingual_v2 at 0.5.
            ...courseVoiceConfig.elevenLabsSlotSettings(voices[item.role], voiceName)
          }))
        } else if (provider === 'xai') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true, job: passJob, onAttempt: spendCap.charge },
            voiceId: voiceName,
            language: toBcp47(item.language),
          }))
        } else if (provider === 'cartesia') {
          // `locale`, not `language` — Cartesia's docs prefer it, and the BCP-47
          // value is already in hand here. `speed` is passed because Cartesia
          // honours it and pinning it halves the take-to-take duration wander on
          // short text; the tts-service defaults it to 1.0 if a caller omits it.
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true, job: passJob, onAttempt: spendCap.charge },
            apiKey: process.env.CARTESIA_API_KEY,
            voiceId: voiceName,
            locale: ttsLocaleForRole(course, item.role, item.language),
            speed,
          }))
        } else {
          throw new Error(`Unknown TTS provider: ${provider}`)
        }

        // Master audio: normalize loudness and extract duration
        // Note: xAI does not expose an API-level speed parameter, so xAI audio
        // is always generated at natural speed. Downstream cadence playback speed
        // adjustments are applied in the player, not at TTS time.
        const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceName))
        return { buffer, durationMs, wordBoundaries }
      }

      // ── RENDER ONCE, SAMPLE FOR THE REPORT ─────────────────────────────────
      // The run's graduated sampler (10% opening) listens to some clips after
      // mastering and records the verdict on the row. It never vetoes and never
      // re-renders: Tom, 2026-09-28, "we do NOT use automatic checks on
      // listening content" (and ssi-stt-sampling-doctrine, 2026-08-24).
      //
      // Checked against textForTTS, not item.text: the gender-expanded string
      // is what the voice was actually asked to say.
      const gated = await veracity.renderChecked({
        render: renderAndMaster,
        expectedText: textForTTS,
        language: item.language,
        stats: results.veracity,
        logger,
        meta: {
          courseCode, role: item.role, voiceId: item.voiceId,
          lego_id: item.lego_id || null, phrase_id: item.phrase_id || null,
          originalText: item.text,
        },
      })
      if (!gated.published) {
        throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
      }
      const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

      // Generate UUID for S3 key (UPPERCASE to match existing S3 convention)
      const audioId = uuidv4().toUpperCase()
      const s3Key = `mastered/${audioId}.mp3`

      // Upload mastered audio to S3
      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: s3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))

      // Insert into course_audio with duration
      // Include lego_id for presentation audio (needed for /plan matching)
      // Use .select('id') to get the ID back directly for linking
      const { data: insertedAudio, error: insertError } = await supabase
        .from('course_audio')
        .upsert({
          course_code: courseCode,
          text: item.text,
          text_normalized: normalizeForAudio(item.text),
          language: item.language,
          role: item.role,
          voice_id: item.voiceId,
          origin: 'tts',
          s3_key: s3Key,
          duration_ms: durationMs,
          lego_id: item.lego_id || null,
          word_boundaries: wordBoundaries || null,
          // The gate's verdict travels WITH the clip. Without this the only
          // record of a check is a per-run counter in a log, and the listening
          // surface is left inferring quality from created_at — the inference
          // docs/gate-bypass-audit-2026-08-05.md found false for every row it
          // selected. See veracity.verdictColumns for the three-state rule.
          ...veracity.verdictColumns(gated.verdict, {
            checker: 'phase8-generate',
            attempts: gated.attempts,
          })
        }, {
          onConflict: 'course_code,text_normalized,language,role,voice_id'
        })
        .select('id')
        .single()

      if (insertError) throw insertError

      // A clip just paid for enters the clip index in the same step, so the
      // next course that needs these words in this language finds it with one
      // keyed read (job #391). A failed index write is logged, never fatal:
      // the course_audio row stands and the lookup's fallback still sees it.
      if (insertedAudio?.id) {
        await clipIndex.writeThrough(supabase, [{
          id: insertedAudio.id, text: item.text, language: item.language, voice_id: item.voiceId,
          s3_key: s3Key, origin: 'tts', veracity_pass: veracity.verdictColumns(gated.verdict, { checker: 'phase8-generate', attempts: gated.attempts }).veracity_pass,
        }], 'phase8:render', logger)
      }

      // For presentation audio, immediately bind to its consumers using the
      // ID we just got (course_legos FK + lego_introductions, or phrase FK)
      if (item.role === 'presentation' && insertedAudio?.id) {
        await bindPresentationAudio(item, insertedAudio.id, durationMs)
        results.attached++
        logger.info(`Bound presentation audio ${insertedAudio.id} to ${item.lego_id || `phrase ${item.phrase_id}`}`)
      } else if (insertedAudio?.id) {
        // Attach the clip we just paid for to its slots NOW, so a render can
        // never be left for a later whole-course pass to find (job #383).
        results.attached += await attachClipToNullSlots(courseCode, item.text, item.role, insertedAudio.id)
      }

      updateWork(item.text, true)
      logger.info(`Generated: ${item.role} - "${item.text.substring(0, 30)}..."`)
      return { success: true, item }
    }

    // Baseline for the breaker's measured-fill check (countEmptyTextSlots).
    const textRolesInPass = [...new Set(uniqueNeeded.map(n => n.role).filter(r => TEXT_SLOT_COLUMNS[r]))]
    const emptyTextSlotsAtStart = textRolesInPass.length ? await countEmptyTextSlots(courseCode, textRolesInPass) : null

    // Process in parallel batches
    for (let i = 0; i < uniqueNeeded.length; i += concurrencyToUse) {
      // Check for cancellation at the start of each batch
      if (currentWork.cancelled) {
        logger.info(`[PROGRESS] Cancelled after ${currentWork.current}/${currentWork.total} items`)
        break
      }

      const batch = uniqueNeeded.slice(i, i + concurrencyToUse)
      const batchNum = Math.floor(i / concurrencyToUse) + 1
      const totalBatches = Math.ceil(uniqueNeeded.length / concurrencyToUse)

      logger.info(`Processing batch ${batchNum}/${totalBatches} (${batch.length} items)`)

      // Wrap each item with a 120s timeout to prevent hung Supabase/TTS calls from blocking the batch
      const withTimeout = (fn, ms = 120_000) => Promise.race([
        fn(),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms / 1000}s`)), ms))
      ])
      const batchResults = await Promise.allSettled(batch.map(item => withTimeout(() => generateItem(item))))
      for (const r of batchResults) if (r.status === 'rejected' && isSpendGuardRefusal(r.reason)) spendCap.noteGuardRefusal(r.reason.message)
      let filledSoFar = results.attached + results.midLinked
      if (spendCap.wouldTrip(filledSoFar) && emptyTextSlotsAtStart !== null) {
        const emptyNow = await countEmptyTextSlots(courseCode, textRolesInPass)
        if (emptyNow !== null) {
          const measured = emptyTextSlotsAtStart - emptyNow
          if (measured > filledSoFar) logger.info(`[SpendCap] ${courseCode}: attributed ${filledSoFar} filled slot(s), measured ${measured} (empty ${emptyTextSlotsAtStart} → ${emptyNow}) — breaker judges on the measured count`)
          filledSoFar = Math.max(filledSoFar, measured)
        }
      }
      results.filledMeasured = filledSoFar
      spendCap.checkProgress(filledSoFar)
      if (spendCap.tripped && !currentWork.cancelled) {
        logger.error(`[SpendCap] ${courseCode}: ${spendCap.tripped} — stopping this pass`)
        currentWork.cancelled = true
      }

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j]
        if (result.status === 'fulfilled') {
          results.success++
        } else if (castGate.isCastRefusal(result.reason)) {
          // Not cast in Cartesia (Tom 2026-10-10): skipped by design, logged once above.
          results.skippedUncast++
          updateWork(batch[j].text, false, 'skipped: voice not cast')
        } else if (result.reason?.code === 'NOT_SPEAKABLE') {
          // The row's TEXT is not an example (a label/marker): a data error to fix in the row,
          // recorded against it and never sent to TTS. Does not stop the pass.
          const item = batch[j]
          results.failed++
          const dataError = { role: item.role, lego_id: item.lego_id || null, phrase_id: item.phrase_id || null, text: item.text.substring(0, 80), error: result.reason.message }
          results.dataErrors.push(dataError)
          results.errors.push({ text: item.text.substring(0, 50), role: item.role, error: `DATA ERROR (NOT_SPEAKABLE): ${result.reason.message}` })
          updateWork(item.text, false, 'data error: text is not an example')
          logger.error(`DATA ERROR (not sent to TTS) ${courseCode} ${item.role} ${item.lego_id || item.phrase_id || ''}: "${item.text.substring(0, 40)}" — ${result.reason.message}`)
        } else {
          results.failed++
          const item = batch[j]
          results.errors.push({
            text: item.text.substring(0, 50),
            role: item.role,
            error: result.reason?.message || 'Unknown error'
          })
          updateWork(item.text, false, result.reason?.message)
          logger.error(`Failed: ${item.role} - "${item.text.substring(0, 30)}...": ${result.reason?.message}`)
        }
      }

      // Emit progress every 10 batches
      if (batchNum % 10 === 0) {
        emitProgress(supabase, courseCode, `Audio: ${results.success}/${uniqueNeeded.length} generated${results.failed > 0 ? ` (${results.failed} failed)` : ''}${results.veracity.quarantined > 0 ? `, ${results.veracity.quarantined} quarantined by the veracity gate` : ''}`, { phase: 'audio', action: 'generate', progress: results.success, total: uniqueNeeded.length, failed: results.failed, veracity: results.veracity })
      }

      // Periodically link audio IDs every 10 batches so progress is visible
      // even if generation is interrupted
      if (batchNum % 10 === 0) {
        try {
          const mid = await linkAudioIds(courseCode)
          results.midLinked += mid.total || 0
          if (mid.total > 0) logger.info(`Mid-generation link: bound ${mid.total} audio IDs`)
        } catch (e) {
          logger.warn(`Mid-generation link failed: ${e.message}`)
        }
      }
    }

    const wasCancelled = currentWork.cancelled
    endWork()

    // Auto-link audio IDs to phrases/legos/seeds after generation
    let linked = 0
    if (!wasCancelled) {
      try {
        const linkResults = await linkAudioIds(courseCode)
        linked = linkResults.total
        if (linked > 0) {
          logger.info(`Auto-linked ${linked} audio IDs for ${courseCode}`)
        }
      } catch (linkErr) {
        logger.error(`Auto-link failed for ${courseCode}: ${linkErr.message}`)
      }
    }

    if (!wasCancelled && results.success > 0) {
      await bumpCourseVersion(supabase, courseCode, 'patch')
      // Bump the integer revalidation key once so the learning app
      // auto-detects this freshly generated audio (the course_legos trigger
      // never fires on audio-only runs).
      await bumpCourseRevalidation(supabase, courseCode)
    }

    // A completed pass with no failures fulfils the course's pending
    // audio-pass request (content passes queue these instead of running TTS —
    // see services/shared/audio-pass-queue.cjs). Failures keep the request
    // pending so the backlog stays visible.
    if (!wasCancelled && results.failed === 0) {
      await fulfillAudioPassRequests(supabase, courseCode)
    }

    // Keep model-voice envelope metadata (adaptation-v2 stage 2, see
    // tools/audio-envelope-batch.cjs) fresh for any target1 clips this pass
    // minted. Fire-and-forget: never blocks or fails the /generate response —
    // the batch tool is idempotent, so a missed row here is just picked up by
    // the next run (manual or the next /generate pass).
    if (results.success > 0) {
      require('../../tools/audio-envelope-batch.cjs').backfillCourseSafe(courseCode)
    }

    // Post-batch audio gate: ask the one question this pipeline never asked —
    // "is there actually speech in these clips?" On 2026-08-03 a degrading xAI
    // run answered 539 French requests with empty HTTP 200 bodies; the mastering
    // chain laundered them into well-formed MP3s and duration_ms was computed
    // from those files, so every consistency check in the estate passed and the
    // pass reported success. tts-service.cjs now refuses an empty response at
    // the boundary; this is the independent second net on the OUTPUT, scoped to
    // the clips this run minted. Fire-and-forget and never throws — a gate that
    // can break a completed render pass is worse than no gate. It REPORTS; it
    // never deletes or mutates a row.
    if (results.success > 0) {
      require('../../tools/audio-batch-gate.cjs').gateBatchSafe(courseCode, runStartedAt, logger)
    }

    // Pre-publish veracity gate counts. These go in the completion line and
    // the response because a gate whose result you have to go looking for is a
    // gate nobody reads: n checked / n failed / n re-rendered / n quarantined /
    // n UNCHECKED. The last one is the honest third state — clips that went out
    // without the check running at all.
    const vLine = veracity.formatStats(results.veracity)
    if (results.veracity.quarantined > 0 || results.veracity.unchecked > 0) logger.error(`[audio-veracity] ${courseCode}: ${vLine}`)
    else logger.info(`[audio-veracity] ${courseCode}: ${vLine}`)

    // Emit completion
    const statusWord = wasCancelled ? 'Audio generation cancelled' : 'Audio generation complete'
    emitProgress(supabase, courseCode, `${statusWord}: ${results.success}/${uniqueNeeded.length} generated${results.failed > 0 ? `, ${results.failed} failed` : ''}${linked > 0 ? `, ${linked} audio IDs linked` : ''} — ${vLine}`, { phase: 'audio', action: 'generate-complete', success: results.success, failed: results.failed, linked, veracity: results.veracity })

    const fillLog = await auditWriteLog.recordFillPass({ supabase, courseCode, surface: 'phase8:POST /generate', results, linked, logger })
    res.json({
      editEventId: fillLog.eventId, ...(fillLog.editLogError ? { editLogError: fillLog.editLogError } : {}),
      status: spendCap.tripped ? 'spend-capped' : wasCancelled ? 'cancelled' : 'completed',
      courseCode,
      total: uniqueNeeded.length,
      success: results.success,
      failed: results.failed,
      // Lines the cast gate refused to render (no Cartesia cast for that language/voice).
      skippedUncast: results.skippedUncast,
      uncast: castPlan.summary,
      cancelled: wasCancelled,
      veracity: results.veracity,
      errors: results.errors.slice(0, 10),
      // Rows whose TEXT is not an example (labels/markers): fix in the row. Uncapped.
      dataErrors: results.dataErrors,
      linked,
      // Slots this pass filled, by reuse, by render or by the closing linker.
      // A driver re-posting /generate stops on attached === 0: a pass that
      // fills nothing will fill nothing next time either (job #383).
      attached: results.attached + linked,
      reuse: results.reuse,
      spend: { plannedChars: spendCap.planned, budgetChars: spendCap.budget, budgetDefaulted: passBudget.defaulted, spentChars: spendCap.spent, providerCalls: spendCap.renders, capped: spendCap.tripped, tripKind: spendCap.tripKind },
      copied: copyBucketResult.copied,
      copyFailed: copyBucketResult.failed,
      authored: authoredIntros.length,
      authorFlags: authorFlags.length,
      authorFlagSamples: authorFlags.slice(0, 10).map(f => ({
        lego_id: f.lego_id || null,
        phrase_id: f.phrase_id || null,
        chunk: f.chunk,
        issue: f.issue
      })),
      // What happened to every human-authored presentation line (job #506).
      humanAuthored: [...humanAuthoredOutcomes, ...(audioNeeds.humanAuthored || [])],
      // Hand-written intros (soft-marked) that authoring replaced — warned, not blocked (job #247·AH).
      introWarnings: authorIntroWarnings
    })

  } catch (error) {
    logger.error('Generate error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST REGENERATE-ROLE - Regenerate all audio for a specific role
// =============================================================================

app.post('/regenerate-role/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    if (isHumanVoiceCourse(courseCode)) {
      logger.info(`[/regenerate-role] SKIP ${courseCode}: human-voice-only course — no TTS (Tom's ruling 2026-07-25)`)
      return res.json({ skipped: true, reason: 'human-voice-only-course', courseCode })
    }
    // `onlyOtherVoices` MAKES A RE-VOICE RESUMABLE, and it is opt-in.
    //
    // A role-wide re-voice is a long job and this box does not let long jobs
    // finish: ops/watchdog/popty-staleness-watchdog.sh pulls main and restarts
    // every Popty service within ten minutes of ANY merge, and merges land here
    // all day. On 2026-09-10 that killed a 12,630-clip deu_at run twice, at 41
    // and at 431 clips. Re-running from the top is not a recovery — this route
    // regenerates every row for the role, so the clips already done would be
    // rendered, and paid for, again.
    //
    // With this on, the route regenerates only the rows NOT ALREADY IN THE
    // CONFIGURED VOICE. That makes it idempotent: run it, get restarted, run it
    // again, and the second run picks up exactly where the first stopped at no
    // extra cost. Loop it until it reports nothing left.
    //
    // OFF by default, because it is the wrong answer for the other thing this
    // route does: a REPAIR (flaggedOnly, or an operator saying "these bytes are
    // bad") is a request for new bytes in the SAME voice, and skipping rows
    // that already hold that voice would skip the entire job.
    const {
      role, dryRun = false, limit, flaggedOnly = false,
      onlyOtherVoices = false,
    } = req.body

    if (!role) {
      return res.status(400).json({ error: 'Role is required' })
    }

    // Validate role
    const validRoles = ['known', 'target1', 'target2', 'presentation', 'encouragement', 'instruction']
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: `Invalid role: ${role}. Must be one of: ${validRoles.join(', ')}` })
    }

    // Get course with voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // This handler renders audio for a whole role, so it must render in the voice
    // the language casts, not only the one this course's row happens to store.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })

    const voiceConfig = course.voice_config || {}

    // Get the voice settings for this role.
    // voiceId is the PROVIDER's spelling and is handed to Azure/xAI/ElevenLabs
    // verbatim below — prefixing it there breaks the render. storedVoiceId is
    // the identity spelling and is the only one that reaches a column.
    const voiceSettings = voiceConfig.voices?.[role] || {}
    const voiceId = voiceSettings.voiceId || voiceConfig[role]
    const voiceProvider = decideProvider({ ...voiceSettings, voiceId }, { courseCode, role })
    let storedVoiceId = null
    if (voiceId) {
      try {
        storedVoiceId = canonicalClipVoiceId(voiceId, voiceSettings.provider)
      } catch (identityErr) {
        return res.status(400).json({ error: `voice for role ${role}: ${identityErr.message}` })
      }
    }

    // Get audio for this role - optionally filter by flagged status
    let audioToRegenerate = []
    let flagRegenCounts = {}  // Map of audio_uuid -> regen_count for TTS variation

    if (flaggedOnly) {
      // Get audio marked for regeneration from audio_flags table (new simplified system)
      const { data: flags, error: flagsError } = await supabase
        .from('audio_flags')
        .select('audio_uuid, regen_count')
        .eq('course_code', courseCode)
        .eq('status', 'flagged')

      if (flagsError) throw flagsError

      const flaggedIds = [...new Set(flags?.map(f => f.audio_uuid).filter(Boolean) || [])]

      // Build map of audio_uuid -> regen_count for variation selection
      for (const f of (flags || [])) {
        if (f.audio_uuid) flagRegenCounts[f.audio_uuid] = f.regen_count || 0
      }

      if (flaggedIds.length === 0) {
        return res.json({
          status: 'no_pending',
          courseCode,
          role,
          flaggedOnly: true,
          message: `No audio pending regeneration for course`
        })
      }

      // Get audio that matches both role AND is flagged (batch to avoid header overflow)
      const BATCH_SIZE = 100
      let existingAudio = []
      for (let i = 0; i < flaggedIds.length; i += BATCH_SIZE) {
        const batch = flaggedIds.slice(i, i + BATCH_SIZE)
        let flaggedQuery = supabase
          .from('course_audio')
          .select('id, text, text_normalized, language, role, voice_id, s3_key, origin')
          .eq('course_code', courseCode)
          .eq('role', role)
          .in('id', batch)

        const { data, error: audioError } = await flaggedQuery
        if (audioError) throw audioError
        if (data) existingAudio = existingAudio.concat(data)
      }
      if (limit) existingAudio = existingAudio.slice(0, limit)
      audioToRegenerate = existingAudio
    } else {
      // Get all audio for this role — PAGED (a bare select stops at 60,000 rows)
      audioToRegenerate = await readAllPages(() => supabase
        .from('course_audio')
        .select('id, text, text_normalized, language, role, voice_id, s3_key, origin')
        .eq('course_code', courseCode)
        .eq('role', role), { max: limit ? Number(limit) : Infinity })
    }

    if (audioToRegenerate.length === 0) {
      return res.json({
        status: 'no_audio',
        courseCode,
        role,
        flaggedOnly,
        message: flaggedOnly
          ? `No flagged audio found for role: ${role}`
          : `No audio found for role: ${role}`
      })
    }

    // EXCLUDE pod-linked clips: Listening Pod dialogue shares role='target1'/
    // 'known' with course phrases but is voiced per-CHARACTER from
    // listening_pods.speakers (multi-voice casting). A role-wide regen with the
    // course voice would flatten the whole cast to one voice (this happened
    // 2026-06-07 — 110 pod clips steamrolled to eve). Pod audio is regenerated
    // via /generate-pods, never via role regen.
    {
      const { data: podSents, error: podErr } = await supabase
        .from('listening_pod_sentences')
        .select('target_audio_id, known_audio_id')
        .like('pod_id', `${courseCode}:%`)
      if (podErr) throw podErr
      const podAudioIds = new Set()
      for (const s of (podSents || [])) {
        if (s.target_audio_id) podAudioIds.add(s.target_audio_id)
        if (s.known_audio_id) podAudioIds.add(s.known_audio_id)
      }
      if (podAudioIds.size) {
        const before = audioToRegenerate.length
        audioToRegenerate = audioToRegenerate.filter(a => !podAudioIds.has(a.id))
        const excluded = before - audioToRegenerate.length
        if (excluded) logger.info(`[regenerate-role] excluded ${excluded} pod-linked clips (pod casting is per-character; use /generate-pods)`)
      }
    }

    // PRECIOUS-AUDIO GUARD: never TTS over human recordings. A role-wide regen
    // must leave origin='human' rows untouched (s3_key/origin/voice_id intact).
    let excludedHuman = 0
    {
      const humanRows = audioToRegenerate.filter(a => isHumanClip(a)) // origin OR a human_ voice: some human takes are labelled origin 'tts'
      if (humanRows.length) {
        audioToRegenerate = audioToRegenerate.filter(a => !isHumanClip(a))
        excludedHuman = humanRows.length
        logger.info(`[regenerate-role] excluded ${excludedHuman} human-origin clips (precious — human recordings are never regenerated by TTS)`)
        for (const h of humanRows.slice(0, 10)) {
          logger.info(`[regenerate-role]   skipped human: ${h.id} "${(h.text || '').substring(0, 40)}"`)
        }
      }
    }

    // RESUME FILTER — see `onlyOtherVoices` above. Applied here, after the pod
    // and human exclusions, so a row skipped for being human is skipped for
    // that reason and reported as such rather than disappearing into this count.
    let excludedAlreadyInVoice = 0
    if (onlyOtherVoices && storedVoiceId) {
      const before = audioToRegenerate.length
      audioToRegenerate = audioToRegenerate.filter(a => !sameVoice(storedVoiceId, a.voice_id))
      excludedAlreadyInVoice = before - audioToRegenerate.length
      if (excludedAlreadyInVoice) {
        logger.info(`[regenerate-role] skipped ${excludedAlreadyInVoice} clip(s) already in ${storedVoiceId} (onlyOtherVoices)`)
      }
    }

    // Determine language for this role
    const language = role === 'known' || role === 'presentation' || role === 'encouragement' || role === 'instruction'
      ? course.known_lang
      : course.target_lang

    // Load pre-computed gender expansions from DB.
    // Loaded UNCONDITIONALLY (2026-09-03). GENDERED_LANGUAGES means "this language
    // agrees with the SPEAKER's gender" and gates the Haiku expander; it is the wrong
    // question for the two-voice referent mechanism, where the known side leaves a
    // third-person referent open and the target (e.g. English) must choose his/her.
    // The map is course-scoped and comes back empty for every course with no rows,
    // so nothing changes anywhere else. Do NOT add 'eng' to GENDERED_LANGUAGES —
    // that would set the expander generating speaker-gender English estate-wide.
    let genderMap = new Map()
    if ((role === 'target1' || role === 'target2') && !dryRun) {
      genderMap = await genderHaikuService.loadGenderMap(courseCode, supabase)
      logger.info(`Loaded ${genderMap.size} gender expansions from DB`)
    }

    if (dryRun) {
      return res.json({
        dryRun: true,
        courseCode,
        role,
        flaggedOnly,
        voiceId: voiceId || null,
        voiceConfigured: !!voiceId,
        language,
        count: audioToRegenerate.length,
        excludedHuman,
        excludedAlreadyInVoice,
        sample: audioToRegenerate.slice(0, 5).map(a => ({
          text: a.text.substring(0, 50),
          currentVoice: a.voice_id
        })),
        message: voiceId ? null : `Configure voice for "${role}" role before regenerating`
      })
    }

    // Check voice config for actual regeneration
    if (!voiceId) {
      return res.status(400).json({
        error: `No voice configured for role: ${role}`,
        voiceConfig,
        audioCount: audioToRegenerate.length
      })
    }

    // Start progress tracking
    startWork('regenerate-role', courseCode, audioToRegenerate.length, role)

    // Use flagRegenCounts from audio_flags query (built earlier in flaggedOnly block)
    // This tracks which TTS variation to use (Azure is deterministic)
    const regenerationCounts = flaggedOnly ? flagRegenCounts : {}
    if (flaggedOnly) {
      logger.info(`Got regeneration counts for ${Object.keys(regenerationCounts).length} flagged items`)
    }

    // Process items in parallel with concurrency limit
    logger.info(`Regenerating ${audioToRegenerate.length} ${role} audio files with concurrency=${CONCURRENCY}`)

    const results = { success: 0, failed: 0, errors: [] }
    const reuseOpts = reuseOptsFromRequest(req)
    results.reuse = newReuseCounters()
    results.veracity = veracity.newStats()
    veracity.announceStatus(logger)
    // Course boundary for graduated sampling (Tom, 2026-08-13): trust accrues
    // course by course through a run, so the sampler has to be told where one
    // course ends and the next begins.
    const sampleRate = veracity.startCourse(courseCode)
    logger.info(`[audio-veracity] ${courseCode}: Whisper hears ${veracity.sampleRateLabel(sampleRate.rate)} TTS clips to start, relaxing by tens while clean, never Welsh, record-only (Tom, r-2026-11-07)`); void sampleRate
    // Use speed from voice config (everything is a parameter!)
    const speed = courseVoiceConfig.renderSpeedFor(voiceConfig, role) // 1.0 on app-played speed (course-voice-config.cjs)

    // Helper to regenerate a single audio item
    const regenerateItem = async (item) => {
      // Get regeneration attempt count for this item (Azure determinism workaround)
      const regenerationAttempt = (regenerationCounts[item.id] || 0) + 1

      // ── A-137 REUSE, WITH THE REPAIR/REVOICE DISTINCTION ──────────────────
      // Reuse answers a CACHE MISS, never a repair. This route is both:
      //   revoice — the row holds a different voice from the one now configured,
      //             so no clip in the NEW voice exists for this course yet and a
      //             sibling's is exactly the right answer;
      //   repair  — flaggedOnly, the operator says these particular bytes are
      //             bad. Handing back another row's clip of the same voice would
      //             be answering "make me a better take" with "here is a take",
      //             so reuse is off for it.
      // Belt and braces either way: the bytes being replaced are excluded, so a
      // regeneration can never be satisfied by the very object it is replacing
      // (physical sharing means a sibling row CAN point at it).
      const isRevoice = !sameVoice(storedVoiceId, item.voice_id)
      if (reuseOpts.enabled && isRevoice && !flaggedOnly) {
        const reused = await reuseSiblingIntoCourse({
          courseCode, text: item.text, language, role, voiceId: storedVoiceId,
          updateRowId: item.id,
          excludeS3Keys: [item.s3_key],
          counters: results.reuse, opts: reuseOpts, label: 'Regen Role',
        })
        if (reused) {
          updateWork(item.text, true)
          return { success: true, item, audioId: reused.audioId, reused: true }
        }
      }

      // Gender expansion for target language audio
      // Pre-computed by Haiku (or regex fallback for marker-based text)
      let textForTTS = item.text
      const storedReading = genderHaikuService.storedGenderReading(genderMap, item.text, language, role)
      if (storedReading) {
        textForTTS = storedReading
        logger.info(`Gender: "${item.text}" → "${textForTTS}" (${role})`)
      } else if ((role === 'target1' || role === 'target2') && genderService.hasGenderMarker(item.text)) {
        // Fallback: text with explicit markers like "cansado(a)" — use regex expander
        const markerResult = genderService.analyzeAndExpand(item.text, language, role)
        if (markerResult.wasModified) {
          textForTTS = markerResult.expandedText
          logger.info(`Gender (marker): "${item.text}" → "${textForTTS}" (${role})`)
        }
      }

      // Generate TTS audio using provider from voice config
      // One render+master attempt; the veracity gate may repeat it.
      const renderAndMaster = async (attempt = 1) => {
        let rawAudioBuffer, wordBoundaries
        if (voiceProvider === 'azure') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
            door: { courseCode, intro: role === 'presentation', replacing: [item.s3_key], voiceBound: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            subscriptionKey: process.env.AZURE_SPEECH_KEY,
            region: process.env.AZURE_SPEECH_REGION || 'westeurope',
            voiceName: voiceId,
            speed,
            // Azure is deterministic, so a re-render of the same text returns
            // the same bytes unless the attempt number varies it — which is
            // exactly what the gate needs when it rejects a clip.
            regenerationAttempt: regenerationAttempt + (attempt - 1)
          }))
        } else if (voiceProvider === 'elevenlabs') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
            door: { courseCode, intro: role === 'presentation', replacing: [item.s3_key], voiceBound: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            apiKey: process.env.ELEVENLABS_API_KEY,
            voiceId: voiceId,
            speed,
            ...courseVoiceConfig.elevenLabsSlotSettings(voiceSettings, voiceId) // the cast's model + stability (job #28)
          }))
        } else if (voiceProvider === 'xai') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
            door: { courseCode, intro: role === 'presentation', replacing: [item.s3_key], voiceBound: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            voiceId: voiceId,
            language: toBcp47(language),
          }))
        } else if (voiceProvider === 'cartesia') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
            door: { courseCode, intro: role === 'presentation', replacing: [item.s3_key], voiceBound: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            apiKey: process.env.CARTESIA_API_KEY,
            voiceId: voiceId,
            locale: ttsLocaleForRole(course, role, language),
            speed
          }))
        } else {
          throw new Error(`Unknown TTS provider: ${voiceProvider}`)
        }

        // Master audio: normalize loudness and extract duration
        const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceId))
        return { buffer, durationMs, wordBoundaries }
      }

      // RENDER ONCE, SAMPLE FOR THE REPORT — see the same block in /generate.
      const gated = await veracity.renderChecked({
        render: renderAndMaster,
        expectedText: textForTTS,
        language,
        stats: results.veracity,
        logger,
        meta: { courseCode, role, voiceId, audio_id: item.id, originalText: item.text },
      })
      if (!gated.published) {
        throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer})`)
      }
      const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

      // Generate new UUID for S3 key (UPPERCASE to match existing S3 convention)
      const audioId = uuidv4().toUpperCase()
      const s3Key = `mastered/${audioId}.mp3`

      // Upload mastered audio to S3
      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: s3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))

      // Update course_audio record with duration — VERSIONED.
      // This path REPLACES the bytes an existing row points at, which is
      // exactly the case that must move audio_revision: the ref <uuid>.vN is
      // the learner's cache key in both the HTTP cache and IndexedDB, so
      // without the bump every learner who already played this clip keeps the
      // old audio. This is the highest-traffic of the six — it is behind the
      // "Regenerate" button, including the gender-flag re-voice.
      await swapClipInPlace({
        supabase,
        audioId: item.id,
        newS3Key: s3Key,
        durationMs,
        patch: {
          voice_id: storedVoiceId,
          origin: 'tts',
          word_boundaries: wordBoundaries || null,
          // The old row's verdict — if it had one — is now about audio that no
          // longer exists. Overwriting it is not optional bookkeeping: a stale
          // pass next to fresh audio is exactly the false claim this column set
          // was added to end.
          ...veracity.verdictColumns(gated.verdict, {
            checker: 'phase8-regenerate-role',
            attempts: gated.attempts,
          })
        },
        source: 'phase8-regenerate-role',
        acceptedBy: `phase8 /regenerate-role (${role})`,
        reason: 'role regeneration',
        logger,
      })

      updateWork(item.text, true)
      logger.info(`Regenerated: ${role} - "${item.text.substring(0, 30)}..." (${durationMs}ms)`)
      return { success: true, item, audioId }
    }

    // Track successfully regenerated items for review
    const regeneratedItems = []

    // True worker pool + end-of-run retry rounds. The old slice-of-CONCURRENCY
    // + Promise.allSettled barrier paid a slowest-of-each-batch tax (renders
    // range 1.5–8s → effective concurrency ~1/3 of nominal); and failures were
    // only logged, forcing a full manual re-run to converge. Now: N workers
    // pull from a shared cursor (no barrier), failures collect and get up to
    // RETRY_ROUNDS extra passes (transient connection resets usually clear).
    const RETRY_ROUNDS = 2
    const runPool = async (queue, round) => {
      let cursor = 0
      const failures = []
      const worker = async () => {
        while (true) {
          if (currentWork.cancelled) return
          const i = cursor++
          if (i >= queue.length) return
          const item = queue[i]
          try {
            const value = await regenerateItem(item)
            results.success++
            regeneratedItems.push({
              id: value.item.id,
              audioId: value.audioId,
              text: value.item.text,
              role: value.item.role
            })
          } catch (err) {
            failures.push({ item, error: err?.message || 'Unknown error' })
            if (round === 0) {
              logger.warn(`Failed (will retry): ${role} - "${item.text.substring(0, 30)}...": ${err?.message}`)
            }
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker))
      return failures
    }

    let pending = audioToRegenerate
    for (let round = 0; round <= RETRY_ROUNDS; round++) {
      if (currentWork.cancelled) {
        logger.info(`[PROGRESS] Cancelled after ${currentWork.current}/${currentWork.total} items`)
        break
      }
      if (round > 0) {
        logger.info(`Retry round ${round}/${RETRY_ROUNDS}: ${pending.length} failed items`)
        await new Promise(r => setTimeout(r, 5000 * round)) // brief breather between rounds
      }
      const failures = await runPool(pending, round)
      if (failures.length === 0) { pending = []; break }
      if (round === RETRY_ROUNDS) {
        // Final round exhausted — record what's still failing
        for (const f of failures) {
          results.failed++
          results.errors.push({
            text: f.item.text.substring(0, 50),
            error: f.error
          })
          updateWork(f.item.text, false, f.error)
          logger.error(`Failed (after ${RETRY_ROUNDS} retries): ${role} - "${f.item.text.substring(0, 30)}...": ${f.error}`)
        }
      }
      pending = failures.map(f => f.item)
    }

    // Note: Flag stays at 'flagged' - user will delete it when satisfied with the audio
    // This allows the regenerate-review-regenerate cycle until happy

    // Increment regen_count for successfully regenerated items (for next TTS variation)
    if (flaggedOnly && regeneratedItems.length > 0) {
      const regeneratedIds = regeneratedItems.map(r => r.id)
      for (const audioUuid of regeneratedIds) {
        const currentCount = flagRegenCounts[audioUuid] || 0
        await supabase
          .from('audio_flags')
          .update({ regen_count: currentCount + 1 })
          .eq('audio_uuid', audioUuid)
          .eq('course_code', courseCode)
      }
      logger.info(`Incremented regen_count for ${regeneratedIds.length} flagged items`)
    }

    // For presentation audio: bind presentation_audio_id to course_legos
    // This is the authoritative binding - the learning app uses this ID directly
    if (role === 'presentation' && regeneratedItems.length > 0) {
      logger.info(`Binding presentation_audio_id for ${regeneratedItems.length} LEGOs...`)

      // Get the lego_id for each regenerated audio (batch to avoid header overflow)
      const audioIds = regeneratedItems.map(r => r.id)
      let audioRecords = []
      for (let i = 0; i < audioIds.length; i += 100) {
        const batch = audioIds.slice(i, i + 100)
        const { data } = await supabase
          .from('course_audio')
          .select('id, lego_id')
          .in('id', batch)
        if (data) audioRecords = audioRecords.concat(data)
      }

      let boundCount = 0
      for (const audio of audioRecords || []) {
        if (!audio.lego_id) continue

        // Parse lego_id (e.g., "S0001L03") to get seed_number and lego_index
        const match = audio.lego_id.match(/S(\d+)L(\d+)/)
        if (!match) continue

        const seedNumber = parseInt(match[1], 10)
        const legoIndex = parseInt(match[2], 10)

        const { error: updateError } = await supabase
          .from('course_legos')
          .update({ presentation_audio_id: audio.id })
          .eq('course_code', courseCode)
          .eq('seed_number', seedNumber)
          .eq('lego_index', legoIndex)

        if (!updateError) boundCount++
      }

      logger.info(`Bound presentation_audio_id for ${boundCount} LEGOs`)
    }

    const wasCancelled = currentWork.cancelled
    endWork()

    // This route generates real audio (presentation/known/target1/target2),
    // but previously bumped NEITHER version column — so regenerated audio went
    // undetected by the learning app. Bump both, once, on a successful run.
    if (!wasCancelled && results.success > 0) {
      await bumpCourseVersion(supabase, courseCode, 'patch')
      // Integer revalidation key — once per run — so the app picks up the
      // regenerated audio.
      await bumpCourseRevalidation(supabase, courseCode)
    }

    // Pre-publish veracity gate counts — see the same block in /generate.
    const vLine = veracity.formatStats(results.veracity)
    if (results.veracity.quarantined > 0 || results.veracity.unchecked > 0) logger.error(`[audio-veracity] ${courseCode}: ${vLine}`)
    else logger.info(`[audio-veracity] ${courseCode}: ${vLine}`)

    res.json({
      status: wasCancelled ? 'cancelled' : 'completed',
      courseCode,
      role,
      voiceId,
      onlyOtherVoices,
      excludedAlreadyInVoice,
      total: audioToRegenerate.length,
      success: results.success,
      failed: results.failed,
      cancelled: wasCancelled,
      veracity: results.veracity,
      excludedHuman,
      errors: results.errors.slice(0, 10),
      regeneratedItems: regeneratedItems.slice(0, 50) // Return up to 50 for review
    })

  } catch (error) {
    logger.error('Regenerate role error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST INSERT - Insert audio record (after TTS or recording)
// =============================================================================

// VERACITY-EXEMPT: registers a course_audio row for bytes the CALLER already
// put in S3 (human recordings, imports). Nothing is synthesised here, so
// there is no render for the gate to check — and a human recording is not
// the gate's business.
app.post('/insert', async (req, res) => {
  try {
    const {
      courseCode,
      text,
      language,
      role,
      voiceId,
      origin,
      s3Key,
      durationMs
    } = req.body

    if (!courseCode || !text || !language || !role || !voiceId || !origin || !s3Key) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    // Canonical identity columns. toIso3() used to do the language half and
    // failed OPEN — it returns anything it does not recognise lowercased, so
    // 'pt-BR' became 'pt-br' and 'auto' stayed 'auto'. canonicalLanguage throws
    // instead, and the catch below turns that into a 400 rather than a row
    // nothing can find. Nothing normalised voice_id at all.
    let normalizedLanguage, normalizedVoiceId
    try {
      normalizedLanguage = canonicalLanguage(language)
      normalizedVoiceId = canonicalClipVoiceId(voiceId)
    } catch (identityErr) {
      return res.status(400).json({ error: identityErr.message })
    }

    // PRECIOUS-AUDIO GUARD: a non-human insert must never overwrite a human
    // recording occupying the same conflict key. Return the existing human row
    // instead (the audio for this key already exists — and it is precious).
    if (origin !== 'human') {
      const guardedHuman = await humanRowAtAudioKey(
        courseCode, normalizeForAudio(text), normalizedLanguage, role, normalizedVoiceId
      )
      if (guardedHuman) {
        logger.info(`[PreciousAudio] /insert SKIP: human recording ${guardedHuman.id} holds key for "${text.substring(0, 40)}" (${role}) — returning existing row`)
        return res.json({ success: true, audio: guardedHuman, skipped_human: true })
      }
    }

    const { data, error } = await supabase
      .from('course_audio')
      .upsert({
        course_code: courseCode,
        text,
        text_normalized: normalizeForAudio(text),
        language: normalizedLanguage,
        role,
        voice_id: normalizedVoiceId,
        origin,
        s3_key: s3Key,
        duration_ms: durationMs
      }, {
        onConflict: 'course_code,text_normalized,language,role,voice_id'
      })
      .select()
      .single()

    if (error) throw error

    res.json({ success: true, audio: data })
  } catch (error) {
    logger.error('Insert error:', error)
    res.status(500).json({ error: error.message })
  }
})
// =============================================================================
// POST REGENERATE-PRESENTATIONS - Regenerate presentation text for a course
// =============================================================================

// =========================================================================
// SCOPED, ADDITION-ONLY presentation prep — the incremental/surgical alternative
// to /regenerate-presentations (which is course-wide + delete-on-change).
// Prepares ONLY the missing presentations for the given seeds, INSERT-only
// (never deletes / never rewrites existing), and HONORS introduce:false
// (skips silent particle components — e.g. 才). Safe on a live course.
// POST /prepare-presentations-scoped/:courseCode { seeds:[80], dryRun:true }
// =========================================================================
// VERACITY-EXEMPT: authors presentation TEXT for a seed scope. No TTS here;
// the audio for these rows is rendered by /generate, which is gated.
app.post('/prepare-presentations-scoped/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { seeds, dryRun = true } = req.body
    const scopeSeeds = Array.isArray(seeds) && seeds.length
      ? seeds.map(n => parseInt(n, 10)).filter(n => !isNaN(n)) : null
    if (!scopeSeeds) {
      return res.status(400).json({ error: 'seeds (non-empty array) is required — this endpoint is intentionally scoped' })
    }

    const { data: course } = await supabase.from('courses').select('*').eq('course_code', courseCode).single()
    if (!course) return res.status(404).json({ error: 'Course not found' })

    const knownLang = canonicalLanguage(course.known_lang)
    const targetLangName = getLocalisedLangName(course.target_lang, knownLang)
    const template = await getOrCreatePresentationTemplate(knownLang)
    // Short form (no "as in" context) — the shared strip, so a known language
    // outside the hand-written pattern list (Hindi, 2026-09-03) does not end up
    // with an empty quoted slot spoken aloud.
    const shortTemplate = presentationAuthor.stripSeedClause(template)
    const voiceConfig = course.voice_config || {}
    // Match the generator's voice_id format exactly (provider_voiceId), else the
    // pending row's voice_id won't reconcile with the generated row → duplicate.
    // One resolver (presentation-author.cjs): an English-known course's intro is never the Sonia literal that stood here (Tom 2026-10-16/25).
    const presentationVoiceId = presentationAuthor.resolvePresentationVoiceId(course)

    // Existing presentation rows — so we ONLY add what's genuinely missing.
    const existingPres = await readAllPages(() => supabase.from('course_audio')
      .select('id, lego_id, text_normalized').eq('course_code', courseCode).eq('role', 'presentation'))
    const existingLegoIds = new Set((existingPres || []).map(p => p.lego_id).filter(Boolean))
    const existingTextNorms = new Set((existingPres || []).map(p => p.text_normalized))

    const toInsert = []

    // 1) LEGO presentations: is_new LEGOs in scope, lacking a presentation.
    const { data: legos } = await supabase.from('course_legos')
      .select('lego_id, known_text, presentation_audio_id')
      .eq('course_code', courseCode).eq('is_new', true).in('seed_number', scopeSeeds)
    for (const l of (legos || [])) {
      if (l.presentation_audio_id || existingLegoIds.has(l.lego_id)) continue
      const text = shortTemplate.replace('{target_lang_name}', targetLangName).replace('{known}', l.known_text)
      toInsert.push({ kind: 'lego', lego_id: l.lego_id, known: l.known_text, text })
    }

    // 2) Component presentations: NONE. Components are never introduced
    //    (Tom, 2026-08-06), so this endpoint inserts no component presentation
    //    text. It used to author one per introduce:true component with a
    //    parent M-LEGO; `introduce` was never the gate and is not one now.

    if (dryRun) {
      return res.json({ success: true, dryRun: true, courseCode, seeds: scopeSeeds, wouldInsert: toInsert.length, items: toInsert })
    }

    // INSERT-only (ignoreDuplicates). Never deletes, never rewrites existing.
    const rows = toInsert.map(it => ({
      course_code: courseCode, text: it.text, text_normalized: normalizeForAudio(it.text),
      language: knownLang, role: 'presentation', voice_id: presentationVoiceId, origin: 'tts',
      s3_key: `pending/${uuidv4().toUpperCase()}.mp3`, lego_id: it.kind === 'lego' ? it.lego_id : null
    }))
    let inserted = 0
    if (rows.length) {
      const { error } = await supabase.from('course_audio')
        .upsert(rows, { onConflict: 'course_code,text_normalized,language,role,voice_id', ignoreDuplicates: true })
      if (error) return res.status(500).json({ error: error.message })
      inserted = rows.length
    }
    logger.info(`prepare-presentations-scoped(${courseCode}, seeds=${scopeSeeds}): inserted ${inserted} pending presentations`)
    res.json({ success: true, courseCode, seeds: scopeSeeds, inserted, items: toInsert })
  } catch (err) {
    logger.error('/prepare-presentations-scoped error:', err)
    res.status(500).json({ error: err.message })
  }
})

// VERACITY-EXEMPT: this route rewrites presentation TEXT only and renders no
// audio (its `regenerateAudio` body param is destructured and never read).
// The re-render happens later through /generate, which is gated.
app.post('/regenerate-presentations/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    if (isHumanVoiceCourse(courseCode)) {
      logger.info(`[/regenerate-presentations] SKIP ${courseCode}: human-voice-only course — no TTS (Tom's ruling 2026-07-25)`)
      return res.json({ skipped: true, reason: 'human-voice-only-course', courseCode })
    }
    const { dryRun = true, regenerateAudio = false, regenerateAll = false } = req.body

    logger.info(`Regenerating presentations for ${courseCode} (dryRun=${dryRun}, regenerateAll=${regenerateAll})`)

    // Get course info
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }

    const knownLang = canonicalLanguage(course.known_lang)
    const targetLang = canonicalLanguage(course.target_lang)
    const targetLangName = getLocalisedLangName(targetLang, knownLang)

    // Get template for this known language
    const template = await getOrCreatePresentationTemplate(knownLang)
    logger.info(`Using template: ${template}`)

    // Get LEGOs where is_new=true (only new introductions need presentation audio)
    const PAGE_SIZE = 1000
    let allLegos = []
    let legosOffset = 0
    let hasMoreLegos = true

    while (hasMoreLegos) {
      const { data: legosBatch, error: legosError } = await supabase
        .from('course_legos')
        .select('lego_id, known_text, target_text, seed_number')
        .eq('course_code', courseCode)
        .eq('is_new', true)
        .range(legosOffset, legosOffset + PAGE_SIZE - 1)

      if (legosError) throw legosError

      if (legosBatch && legosBatch.length > 0) {
        allLegos.push(...legosBatch)
        hasMoreLegos = legosBatch.length === PAGE_SIZE
        legosOffset += PAGE_SIZE
      } else {
        hasMoreLegos = false
      }
    }

    // If not regenerateAll, filter out LEGOs that already have presentation audio
    let legos = allLegos
    if (!regenerateAll && allLegos.length > 0) {
      const existingPresIds = new Set()
      for (let i = 0; i < allLegos.length; i += PAGE_SIZE) {
        const batch = allLegos.slice(i, i + PAGE_SIZE).map(l => l.lego_id)
        const { data: existing } = await supabase
          .from('course_audio')
          .select('lego_id')
          .eq('course_code', courseCode)
          .eq('role', 'presentation')
          .in('lego_id', batch)
        if (existing) {
          for (const rec of existing) existingPresIds.add(rec.lego_id)
        }
      }
      legos = allLegos.filter(l => !existingPresIds.has(l.lego_id))
      logger.info(`Filtered to ${legos.length} LEGOs missing presentation audio (${existingPresIds.size} already have it)`)
    }

    if (legos.length === 0) {
      return res.json({
        success: true,
        message: 'No LEGOs found for this course',
        count: 0
      })
    }

    // Get all seed sentences for context (paginated in batches of seed numbers)
    const seedNumbers = [...new Set(legos.map(l => l.seed_number).filter(Boolean))]

    let seedMap = {}
    if (seedNumbers.length > 0) {
      // Query seeds in batches to avoid "too many parameters" error
      const SEED_BATCH_SIZE = 500
      for (let i = 0; i < seedNumbers.length; i += SEED_BATCH_SIZE) {
        const seedNumberBatch = seedNumbers.slice(i, i + SEED_BATCH_SIZE)
        const { data: seeds, error: seedsError } = await supabase
          .from('course_seeds')
          .select('seed_number, known_text')
          .eq('course_code', courseCode)
          .in('seed_number', seedNumberBatch)

        if (!seedsError && seeds) {
          for (const s of seeds) {
            seedMap[s.seed_number] = s.known_text
          }
        }
      }
    }

    // Generate presentation text for each LEGO
    // Short template (no "as in" context) for alternating in early seeds.
    // Shared strip: this site used to carry its own copy of the pattern list,
    // and a known language missing from it (Hindi) rendered "— '' —" aloud.
    const shortTemplate = presentationAuthor.stripSeedClause(template)

    // Load USE phrases for context fallback when seed sentence doesn't contain the known_text
    // Group by seed_number + lego_index for efficient lookup
    const usePhraseMap = {}  // "seed_number:lego_index" -> [known_text, ...]
    let usePhraseOffset = 0
    let hasMoreUsePhrases = true
    while (hasMoreUsePhrases) {
      const { data: useBatch, error: useError } = await supabase
        .from('course_practice_phrases')
        .select('seed_number, lego_index, known_text')
        .eq('course_code', courseCode)
        .eq('phrase_role', 'use')
        .order('id')
        .range(usePhraseOffset, usePhraseOffset + PAGE_SIZE - 1)

      if (useError) { logger.warn('Failed to fetch USE phrases:', useError.message); break }
      if (useBatch && useBatch.length > 0) {
        for (const p of useBatch) {
          const key = `${p.seed_number}:${p.lego_index}`
          if (!usePhraseMap[key]) usePhraseMap[key] = []
          usePhraseMap[key].push(p.known_text)
        }
        hasMoreUsePhrases = useBatch.length === PAGE_SIZE
        usePhraseOffset += PAGE_SIZE
      } else {
        hasMoreUsePhrases = false
      }
    }

    // Deterministic hash for weighted random context selection
    // Returns a float 0..1 based on the lego_id string
    function deterministicRand(legoId) {
      let h = 0
      for (let i = 0; i < legoId.length; i++) {
        h = ((h << 5) - h + legoId.charCodeAt(i)) | 0
      }
      return (((h >>> 0) % 10000) / 10000)
    }

    const presentations = []
    let contextFromSeed = 0, contextFromUse = 0, contextNone = 0
    for (const lego of legos) {
      const seedText = seedMap[lego.seed_number] || lego.known_text

      // Parse lego_id to get lego_index (e.g., "S0001L03" → 3)
      const legoIndexMatch = lego.lego_id.match(/L(\d+)$/)
      const legoIndex = legoIndexMatch ? parseInt(legoIndexMatch[1], 10) : 1

      const knownLower = lego.known_text.toLowerCase()
      // For compound known_text like "to listen / to hear", also try each part
      const knownVariants = [knownLower]
      if (knownLower.includes(' / ')) {
        knownVariants.push(...knownLower.split(' / ').map(s => s.trim()))
      }
      const textContainsKnown = (text) => {
        const t = text.toLowerCase()
        return knownVariants.some(v => t.includes(v))
      }

      // Build candidate pool: seed sentence + any USE phrases containing the known_text
      const key = `${lego.seed_number}:${legoIndex}`
      const usePhrases = (usePhraseMap[key] || []).filter(p => textContainsKnown(p))
      const seedValid = textContainsKnown(seedText)

      // Weighted random pick: ~60% USE phrase, ~25% seed, ~15% no context
      // If no USE phrases available, redistribute: ~70% seed, ~30% no context
      const roll = deterministicRand(lego.lego_id)
      let contextText = null
      let contextSource = 'none'

      if (usePhrases.length > 0 && seedValid) {
        // Full pool available
        if (roll < 0.60) {
          // Pick a USE phrase deterministically
          const useIdx = Math.floor(deterministicRand(lego.lego_id + ':use') * usePhrases.length)
          contextText = usePhrases[useIdx]
          contextSource = 'use_phrase'
          contextFromUse++
        } else if (roll < 0.85) {
          contextText = seedText
          contextSource = 'seed'
          contextFromSeed++
        } else {
          contextNone++
        }
      } else if (usePhrases.length > 0) {
        // Only USE phrases (seed doesn't contain known_text)
        if (roll < 0.80) {
          const useIdx = Math.floor(deterministicRand(lego.lego_id + ':use') * usePhrases.length)
          contextText = usePhrases[useIdx]
          contextSource = 'use_phrase'
          contextFromUse++
        } else {
          contextNone++
        }
      } else if (seedValid) {
        // Only seed available
        if (roll < 0.70) {
          contextText = seedText
          contextSource = 'seed'
          contextFromSeed++
        } else {
          contextNone++
        }
      } else {
        // Nothing contains the known_text — no context possible
        contextNone++
      }

      // Skip context if the known text overlaps too much with it (redundant/verbose)
      // e.g. known="I'm happy with how much I've done" context="I'm happy with how much I've done in a short time."
      if (contextText && lego.known_text.length > 0) {
        const overlapRatio = lego.known_text.length / contextText.length
        if (overlapRatio > 0.5) {
          contextText = null
          contextSource = 'none_overlap'
          contextNone++
        }
      }

      const finalTemplate = contextText ? template : shortTemplate

      // For slash-compound known_text like "to listen / to hear", use first option only
      const knownForPresentation = lego.known_text.includes(' / ')
        ? lego.known_text.split(' / ')[0].trim()
        : lego.known_text

      // Fill in template
      let presText = finalTemplate
        .replace('{target_lang_name}', targetLangName)
        .replace('{known}', knownForPresentation)
        .replace('{seed}', contextText || '')

      presentations.push({
        lego_id: lego.lego_id,
        known: lego.known_text,
        target: lego.target_text,
        seed: contextText || '',
        seed_number: lego.seed_number,
        lego_index: legoIndex,
        uses_short_template: !contextText,
        context_source: contextSource,
        presentation_text: presText
      })
    }

    logger.info(`Context sources: ${contextFromSeed} seed, ${contextFromUse} USE phrase, ${contextNone} no context`)

    // HUMAN-AUTHORED LINES NEVER GET THE TEMPLATE (Kai, 2026-09-21, job #506).
    // Every mark on the course is resolved here — not only the LEGOs this run
    // selected, because a LEGO edit (edit-cascade calls this route) leaves the
    // old rows in place and the default filter above would skip it. Unchanged
    // LEGO: the human words stand and, if the rendered clip does not carry
    // them, a pending row is queued below exactly as for any changed text
    // ("human-authored wording kept, audio queued"). Changed LEGO: an agent
    // judges keep / reword / escalate and applies it. Every outcome is in the
    // response and the log; a dry run judges nothing and says so.
    const haResolved = await humanAuthored.resolveForCourse(supabase, course, { dryRun, by: 'phase8 /regenerate-presentations' })
    let humanAuthoredSwapped = 0
    for (const pres of presentations) {
      const words = haResolved.textFor(pres.lego_id)
      if (words == null) continue
      pres.presentation_text = words
      pres.human_authored = true
      pres.context_source = 'human-authored'
      humanAuthoredSwapped++
    }
    const humanAuthoredReport = haResolved.outcomes.map(o => ({
      ...o,
      inThisRun: presentations.some(p => p.lego_id === o.lego_id),
    }))
    if (humanAuthoredReport.length) {
      logger.info(`[HumanAuthored] ${humanAuthoredReport.length} human-authored presentation line(s) on ${courseCode}; ${humanAuthoredSwapped} in this run carry the human words instead of the template`)
    }

    const contextStats = {
      fromSeed: contextFromSeed,
      fromUsePhrase: contextFromUse,
      noContext: contextNone,
      fullForm: presentations.filter(p => !p.uses_short_template).length,
      shortForm: presentations.filter(p => p.uses_short_template).length
    }

    // =========================================================================
    // COMPONENT PRESENTATIONS — NONE. Components are never introduced
    // (Tom, 2026-08-06). This endpoint used to build one "as in" presentation
    // text per component row from its parent M-LEGO's known_text, which is
    // exactly the per-component introduction the ruling forbids. It authors
    // none now; the array stays so the response shape and the dedupe below
    // are unchanged — always empty.
    // =========================================================================
    const componentPresentations = []

    const BATCH_SIZE = 200
    const legoIdList = presentations.map(p => p.lego_id)

    // Fetch existing presentation audio to detect text changes.
    // A LEGO can legitimately carry more than one presentation row now (see
    // presentation-refresh-plan.cjs): a superseded clip and its replacement.
    // The row we compare the new text against is the one the LEARNER CURRENTLY
    // HEARS — the newest rendered candidate — never a pending placeholder.
    // Read before the dry-run return (job #247·AH) so a preview can warn too;
    // `text` is read for the same reason.
    const existingByLegoId = new Map()
    for (let i = 0; i < legoIdList.length; i += BATCH_SIZE) {
      const batch = legoIdList.slice(i, i + BATCH_SIZE)
      const { data: existing } = await supabase
        .from('course_audio')
        .select('id, lego_id, text, text_normalized, s3_key, origin, created_at')
        .eq('course_code', courseCode)
        .eq('role', 'presentation')
        .in('lego_id', batch)
      if (existing) {
        const byLego = new Map()
        for (const rec of existing) {
          if (!byLego.has(rec.lego_id)) byLego.set(rec.lego_id, [])
          byLego.get(rec.lego_id).push(rec)
        }
        for (const [legoId, rows] of byLego) {
          existingByLegoId.set(legoId, newestRenderedPresentation(rows) || rows[rows.length - 1])
        }
      }
    }

    // THE SOFT GUARD (Kai, 2026-11-11, job #247·AH). An intro carrying
    // hand-authored wording — an "as in" example, a line no template produces,
    // or a soft mark — that this run would replace is WARNED about, old vs new,
    // with a suggestion to carry the old example where it still contains the
    // LEGO. Nothing is blocked and nothing is substituted: the run writes what
    // it always wrote. Hard-marked LEGOs are left to the hard guard above.
    // Warn-only means it can never take the rebuild down: any failure here
    // leaves no warnings and the run carries on exactly as it did before (#254).
    let introWarnings = []
    let introWarningSummary = null
    try {
      const introCtx = await introAuthorship.loadIntroContext(supabase, course, { activeTemplate: template })
      introWarnings = introAuthorship.warningsFor(introCtx, presentations.map(p => ({
        lego_id: p.lego_id,
        oldText: existingByLegoId.get(p.lego_id)?.text || null,
        newText: p.presentation_text,
        knownText: p.known,
      })), { hardMarkedIds: new Set(presentations.filter(p => p.human_authored).map(p => p.lego_id)) })
      introWarningSummary = introAuthorship.summariseWarnings(introWarnings)
      if (introWarningSummary) {
        logger.warn(`[IntroSoftGuard] ${courseCode}: ${introWarningSummary}`)
        for (const w of introWarnings) logger.warn(`[IntroSoftGuard] ${w.message}`)
      }
      for (const p of introCtx.problems) logger.warn(`[IntroSoftGuard] ${courseCode}: ${p} — warnings made from what could be read`)
    } catch (guardErr) {
      introWarnings = []
      introWarningSummary = null
      logger.warn(`[IntroSoftGuard] ${courseCode}: could not check intros for hand-authored wording (${guardErr.message}) — rebuild carries on`)
    }

    if (dryRun) {
      return res.json({
        success: true,
        dryRun: true,
        courseCode,
        template,
        shortTemplate,
        targetLangName,
        count: presentations.length,
        componentCount: componentPresentations.length,
        contextStats,
        humanAuthored: humanAuthoredReport,
        introWarnings,
        introWarningSummary,
        sample: presentations.slice(0, 10),  // Show first 10 LEGO presentations
        // cs #691: a fill that renders intros one by one through /api/audio/render (legoId + text) needs every authored line
        ...(req.body.full === true ? { presentations } : {}),
        componentSample: componentPresentations.slice(0, 5)  // Show first 5 component presentations
      })
    }

    // Bulk upsert presentation text to course_audio
    const voiceConfig = course.voice_config || {}
    // One resolver (presentation-author.cjs): an English-known course's intro is never the Sonia literal that stood here (Tom 2026-10-16/25).
    const presentationVoiceId = presentationAuthor.resolvePresentationVoiceId(course)

    // MAKE-BEFORE-BREAK (Kai's C0 ruling, 2026-08-27; canon clash C23).
    //
    // A changed introduction is an ADDITION, never a removal. This block used to
    // delete the LEGO's presentation row in batches of 200 and null
    // course_legos.presentation_audio_id, and only then hand the work to
    // /generate — so a run that died in that gap left every slot it had reached
    // SILENT, with the clip's revision history, flags and sign-offs deleted
    // alongside it and no way back. That is the fra_for_eng 2026-08-03 shape
    // (AUDIO_PIPELINE_ARCHITECTURE.md §6b), and the ruling now forbids it.
    //
    // Now: we work out which rows are superseded, insert the new pending rows
    // beside them below, and touch NEITHER the old rows NOR the FK. The learner
    // keeps hearing the old introduction — stale words, but audible — until
    // /generate has rendered the replacement, put it through the veracity gate
    // and uploaded it; that same run then rebinds the FK to the new row. The
    // superseded row is left unlinked for a separate cleanup pass, exactly as
    // the flag-and-regenerate path leaves its predecessors.
    //
    // PRECIOUS-AUDIO GUARD, unchanged: human-origin presentations (e.g. the
    // relinked Welsh human intros) are never deleted, superseded or re-rendered
    // over — even when the template text differs, the human recording stays.
    const {
      unchangedLegoIds, supersededLegoIds, supersededAudioIds, humanPreserved
    } = planPresentationRefresh(presentations, existingByLegoId, normalizeForAudio)

    if (humanPreserved > 0) {
      logger.info(`[PreciousAudio] preserved ${humanPreserved} human-origin presentations whose template text changed (human recordings are never deleted)`)
    }
    if (supersededLegoIds.length > 0) {
      logger.info(
        `[MakeBeforeBreak] ${supersededLegoIds.length} presentation(s) have new text — queueing replacements alongside the existing clips. ` +
        `Nothing deleted, no link cleared: the old clip keeps playing until /generate has rendered and verified its replacement.`)
    }
    logger.info(`Keeping ${unchangedLegoIds.size} unchanged presentation records`)

    // Legacy presentation rows with a null lego_id used to be DELETED here when
    // their text no longer matched anything current. They are not deleted any
    // more: course_legos.presentation_audio_id carries no foreign key, so
    // deleting such a row leaves a dangling pointer and a silent slot with no
    // trace of what was there. An unlinked row reaches no learner anyway, so
    // there was never anything to gain. They are counted and reported for a
    // separate, deliberate cleanup pass.
    const allNewTextsNorm = new Set(presentations.map(p => normalizeForAudio(p.presentation_text)))
    const allCompTextsNorm = new Set(componentPresentations.map(cp => normalizeForAudio(cp.presentation_text)))

    let staleOrphanCount = 0
    let orphanOffset = 0
    while (true) {
      const { data: orphanBatch } = await supabase
        .from('course_audio')
        .select('id, text_normalized, origin')
        .eq('course_code', courseCode)
        .eq('role', 'presentation')
        .is('lego_id', null)
        .range(orphanOffset, orphanOffset + 999)
      if (!orphanBatch || orphanBatch.length === 0) break
      for (const rec of orphanBatch) {
        if (rec.origin === 'human') continue
        if (!allNewTextsNorm.has(rec.text_normalized) && !allCompTextsNorm.has(rec.text_normalized)) {
          staleOrphanCount++
        }
      }
      if (orphanBatch.length < 1000) break
      orphanOffset += 1000
    }
    if (staleOrphanCount > 0) {
      logger.info(`${staleOrphanCount} legacy presentation record(s) with a null lego_id no longer match any current text — left in place for a separate cleanup pass (never deleted here)`)
    }

    // Build records for bulk upsert (skip unchanged — their records already exist)
    const audioRecords = presentations
      .filter(pres => !unchangedLegoIds.has(pres.lego_id))
      .map(pres => ({
        course_code: courseCode,
        text: pres.presentation_text,
        text_normalized: normalizeForAudio(pres.presentation_text),
        language: knownLang,
        role: 'presentation',
        voice_id: presentationVoiceId,
        origin: 'tts',
        s3_key: `pending/${uuidv4().toUpperCase()}.mp3`,
        lego_id: pres.lego_id  // Store directly - no regex parsing needed later
      }))

    // Bulk upsert - ignore conflicts (existing records stay as-is)
    const { error: audioError } = await supabase
      .from('course_audio')
      .upsert(audioRecords, {
        onConflict: 'course_code,text_normalized,language,role,voice_id',
        ignoreDuplicates: true
      })

    if (audioError) {
      logger.error('Bulk audio upsert error:', audioError)
      return res.status(500).json({ error: audioError.message })
    }

    logger.info(`Upserted ${audioRecords.length} presentation texts`)

    // Populate course_legos.presentation_audio_id using lego_id (reliable, no query size limits)
    // Only link non-pending audio (pending = text placeholder, no actual audio yet)
    let allPresAudio = []
    for (let i = 0; i < legoIdList.length; i += BATCH_SIZE) {
      const batch = legoIdList.slice(i, i + BATCH_SIZE)
      const { data: batchData, error: batchError } = await supabase
        .from('course_audio')
        .select('id, lego_id, s3_key, voice_id, created_at')
        .eq('course_code', courseCode)
        .eq('role', 'presentation')
        .in('lego_id', batch)

      if (batchError) {
        logger.warn(`Batch query error at offset ${i}:`, batchError.message)
      } else if (batchData) {
        // Filter pending/ s3_keys client-side
        allPresAudio = allPresAudio.concat(batchData.filter(a => !a.s3_key || !a.s3_key.startsWith('pending/')))
      }
    }

    // For LEGOs that share identical presentation text (e.g. two LEGOs both meaning "so"),
    // the upsert with ignoreDuplicates skips the second record. Find these and link them
    // to the existing audio record by text match.
    const linkedLegoIds = new Set(allPresAudio.map(a => a.lego_id))
    const unlinkedPres = presentations.filter(p => !linkedLegoIds.has(p.lego_id) && !unchangedLegoIds.has(p.lego_id))
    if (unlinkedPres.length > 0) {
      logger.info(`${unlinkedPres.length} LEGOs have duplicate presentation text — linking to shared audio records`)
      const normToPresMap = new Map()
      for (const p of unlinkedPres) {
        normToPresMap.set(normalizeForAudio(p.presentation_text), p)
      }
      const norms = [...normToPresMap.keys()]
      for (let i = 0; i < norms.length; i += BATCH_SIZE) {
        const batch = norms.slice(i, i + BATCH_SIZE)
        const { data: matchedAudio } = await supabase
          .from('course_audio')
          .select('id, text_normalized, s3_key, voice_id')
          .eq('course_code', courseCode)
          .eq('role', 'presentation')
          .in('text_normalized', batch)
        if (matchedAudio) {
          for (const audio of matchedAudio) {
            if (audio.s3_key && !audio.s3_key.startsWith('pending/')) {
              // Find all unlinked LEGOs with this text
              for (const p of unlinkedPres) {
                if (normalizeForAudio(p.presentation_text) === audio.text_normalized) {
                  allPresAudio.push({ id: audio.id, lego_id: p.lego_id, s3_key: audio.s3_key, voice_id: audio.voice_id })
                }
              }
            }
          }
        }
      }
    }

    // VOICE GATE (Kai's ruling, 2026-08-19). Everything above found EXISTING
    // clips — by lego_id, and for duplicate presentation text by text_normalized
    // — and is about to bind them to LEGOs. That is a relink, so it obeys the
    // rule: only a clip in the configured presentation voice may be bound. The
    // rest are left unlinked and reported, never quietly attached.
    {
      const { data: presVoiceCourse } = await supabase
        .from('courses').select('voice_config').eq('course_code', courseCode).single()
      const wantedPres = resolveVoices(presVoiceCourse || {}).presentation
      const gateLedger = new RelinkRefusalLedger(courseCode)
      const kept = []
      for (const audio of allPresAudio) {
        const verdict = isRelinkAllowed({ role: 'presentation', wantedVoice: wantedPres, candidate: audio })
        if (verdict.ok) { kept.push(audio); continue }
        gateLedger.record({
          slot: audio.lego_id, table: 'course_legos', role: 'presentation',
          reason: verdict.reason, detail: verdict.detail,
          wantedVoice: wantedPres || null, candidateVoice: audio.voice_id || null,
        })
      }
      if (gateLedger.count > 0) {
        logger.warn(gateLedger.summary())
        await queueAudioPass(supabase, {
          courseCode,
          reason: `presentation relink refused ${gateLedger.count} slot(s) on the voice-match rule — regenerate in the configured voice`,
          requestedBy: 'phase8 /regenerate-presentations',
          metadata: gateLedger.toPassMetadata(),
        })
      }
      allPresAudio = kept
    }

    if (allPresAudio.length > 0) {
      // Build lego_id -> course_audio.id map. Addition-only refresh means a LEGO
      // can hold a superseded clip AND its replacement, so the winner is chosen,
      // not left to row order: newest rendered, voice-gated candidate wins. While
      // the replacement is still pending there is exactly one rendered candidate
      // — the old clip — which is what keeps the slot audible.
      const candidatesByLego = new Map()
      for (const audio of allPresAudio) {
        if (!candidatesByLego.has(audio.lego_id)) candidatesByLego.set(audio.lego_id, [])
        candidatesByLego.get(audio.lego_id).push(audio)
      }
      const legoToAudioId = new Map()
      for (const [legoId, rows] of candidatesByLego) {
        const winner = newestRenderedPresentation(rows)
        if (winner) legoToAudioId.set(legoId, winner.id)
      }

      // Update course_legos.presentation_audio_id
      let legoUpdates = 0
      for (const pres of presentations) {
        const audioId = legoToAudioId.get(pres.lego_id)
        if (!audioId) continue

        const legoMatch = pres.lego_id.match(/S(\d+)L(\d+)/)
        if (!legoMatch) continue

        const seedNumber = parseInt(legoMatch[1], 10)
        const legoIndex = parseInt(legoMatch[2], 10)

        const { error: updateError } = await supabase
          .from('course_legos')
          .update({ presentation_audio_id: audioId })
          .eq('course_code', courseCode)
          .eq('seed_number', seedNumber)
          .eq('lego_index', legoIndex)

        if (!updateError) legoUpdates++
      }
      logger.info(`Updated ${legoUpdates} course_legos.presentation_audio_id records`)

      // Also populate lego_introductions for legacy compat
      const introRecords = presentations
        .filter(p => legoToAudioId.has(p.lego_id))
        .map(p => ({
          course_code: courseCode,
          lego_id: p.lego_id,
          presentation_audio_id: legoToAudioId.get(p.lego_id),
          audio_uuid: legoToAudioId.get(p.lego_id)
        }))

      if (introRecords.length > 0) {
        const { error: introError } = await supabase
          .from('lego_introductions')
          .upsert(introRecords, {
            onConflict: 'course_code,lego_id',
            ignoreDuplicates: false
          })
        if (introError) {
          logger.warn('Could not upsert lego_introductions:', introError.message)
        } else {
          logger.info(`Populated ${introRecords.length} lego_introductions records`)
        }
      }
    } else {
      logger.warn('No presentation audio found to link after upsert')
    }

    // =========================================================================
    // COMPONENT PRESENTATION UPSERT
    // =========================================================================
    let compNewRecords = 0
    let compTextChanged = 0
    let compTextUnchanged = 0

    if (componentPresentations.length > 0) {
      // Fetch existing component presentation audio by text match
      const compPhraseIds = componentPresentations.map(cp => cp.phrase_id)
      const existingByPhraseId = new Map()

      // Component presentations don't have lego_id — match by text_normalized + role
      const compTextsNorm = componentPresentations.map(cp => normalizeForAudio(cp.presentation_text))
      const uniqueCompTexts = [...new Set(compTextsNorm)]

      for (let i = 0; i < uniqueCompTexts.length; i += BATCH_SIZE) {
        const batch = uniqueCompTexts.slice(i, i + BATCH_SIZE)
        const { data: existing } = await supabase
          .from('course_audio')
          .select('id, text_normalized, s3_key')
          .eq('course_code', courseCode)
          .eq('role', 'presentation')
          .in('text_normalized', batch)

        if (existing) {
          for (const rec of existing) existingByPhraseId.set(rec.text_normalized, rec)
        }
      }

      // Build upsert records for component presentations
      const compUnchangedTexts = new Set()
      const compIdsToDelete = []

      for (const cp of componentPresentations) {
        const norm = normalizeForAudio(cp.presentation_text)
        const existing = existingByPhraseId.get(norm)
        if (existing) {
          // Text already exists — mark as unchanged
          compUnchangedTexts.add(norm)
          compTextUnchanged++
        }
      }

      // Build new records (skip ones that already exist with same text)
      const compAudioRecords = componentPresentations
        .filter(cp => !compUnchangedTexts.has(normalizeForAudio(cp.presentation_text)))
        .map(cp => ({
          course_code: courseCode,
          text: cp.presentation_text,
          text_normalized: normalizeForAudio(cp.presentation_text),
          language: knownLang,
          role: 'presentation',
          voice_id: presentationVoiceId,
          origin: 'tts',
          s3_key: `pending/${uuidv4().toUpperCase()}.mp3`
        }))

      compNewRecords = compAudioRecords.length

      if (compAudioRecords.length > 0) {
        const { error: compAudioError } = await supabase
          .from('course_audio')
          .upsert(compAudioRecords, {
            onConflict: 'course_code,text_normalized,language,role,voice_id',
            ignoreDuplicates: true
          })

        if (compAudioError) {
          logger.error('Component presentation upsert error:', compAudioError)
        } else {
          logger.info(`Upserted ${compAudioRecords.length} component presentation texts`)
        }
      }

      // Link component presentation_audio_id on course_practice_phrases
      // Fetch all presentation audio for this course that match component texts
      const compPresAudioMap = new Map() // text_normalized -> course_audio.id
      // Use small batches — long presentation texts can exceed PostgREST URL limits with .in()
      const COMP_BATCH = 50
      for (let i = 0; i < uniqueCompTexts.length; i += COMP_BATCH) {
        const batch = uniqueCompTexts.slice(i, i + COMP_BATCH)
        const { data: presAudio, error: presErr } = await supabase
          .from('course_audio')
          .select('id, text_normalized, s3_key')
          .eq('course_code', courseCode)
          .eq('role', 'presentation')
          .eq('language', knownLang)
          .in('text_normalized', batch)

        if (presErr) {
          logger.error(`Component pres audio lookup error (batch ${i}): ${presErr.message}`)
          continue
        }

        for (const a of (presAudio || [])) {
          if (!a.s3_key || !a.s3_key.startsWith('pending/')) {
            compPresAudioMap.set(a.text_normalized, a.id)
          }
        }
      }

      // Update presentation_audio_id on matching component phrases
      logger.info(`Component linking: ${compPresAudioMap.size} mastered audio entries, ${componentPresentations.length} components to link`)
      let compLinked = 0
      for (const cp of componentPresentations) {
        const norm = normalizeForAudio(cp.presentation_text)
        const audioId = compPresAudioMap.get(norm)
        if (!audioId) continue

        const { error: linkError } = await supabase
          .from('course_practice_phrases')
          .update({ presentation_audio_id: audioId })
          .eq('id', cp.phrase_id)

        if (!linkError) compLinked++
      }
      if (compLinked > 0) {
        logger.info(`Linked ${compLinked} component presentation_audio_id records`)
      }
    }

    // Bust production-api stats cache so dashboard refreshes
    try {
      await fetch(`http://localhost:3470/api/production/${courseCode}/audio-stats?fresh=1`, {
        headers: {}
      })
    } catch (e) { /* production-api may not be running */ }

    await bumpCourseVersion(supabase, courseCode, 'patch')
    // Integer revalidation key — once per run. Presentation text changed here,
    // which the round-map/decomposition care about; bump so the app revalidates.
    await bumpCourseRevalidation(supabase, courseCode)

    res.json({
      success: true,
      dryRun: false,
      courseCode,
      template,
      targetLangName,
      total: presentations.length,
      componentTotal: componentPresentations.length,
      textChanged: supersededLegoIds.length,
      supersededKept: supersededAudioIds.length,  // old clips left playing until their replacement is rendered and verified
      textUnchanged: unchangedLegoIds.size,
      humanPreserved,
      newRecords: audioRecords.length,
      componentNewRecords: compNewRecords,
      componentUnchanged: compTextUnchanged,
      contextStats,
      humanAuthored: humanAuthoredReport,
      introWarnings,
      introWarningSummary,
      message: `${humanAuthoredReport.length ? `${humanAuthoredReport.length} human-authored line(s): ${humanAuthoredReport.map(o => `${o.lego_id} ${o.outcome}`).join(', ')}. ` : ''}${presentations.length} LEGO presentations processed (${supersededLegoIds.length} text changed — replacements queued alongside the existing clips, nothing deleted, no slot silenced — ${unchangedLegoIds.size} unchanged, ${presentations.length - supersededLegoIds.length - unchangedLegoIds.size} new). ${componentPresentations.length} component presentations processed (${compNewRecords} new, ${compTextUnchanged} unchanged). Run regenerate-role with role=presentation to generate audio.`
    })

    emitProgress(supabase, courseCode, `Presentation text regenerated: ${presentations.length} LEGOs, ${componentPresentations.length} components — ready for audio generation`, { phase: 'audio', action: 'regenerate-presentations', legos: presentations.length, components: componentPresentations.length })

  } catch (error) {
    logger.error('Regenerate presentations error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST LINK-AUDIO-IDS - Link audio IDs directly to phrases/legos/seeds
// =============================================================================
// After audio generation, this populates the *_audio_id columns for direct joins
// This eliminates text-matching fragility in the cycle views
// =============================================================================

app.post('/link-audio-ids/:courseCode', async (req, res) => {
  const { courseCode } = req.params
  const { dryRun = false } = req.body

  logger.info(`Link audio IDs request for: ${courseCode} (dryRun: ${dryRun})`)

  try {
    // Get course info
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('course_code, known_lang, target_lang')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: `Course not found: ${courseCode}` })
    }

    const results = {
      practice_phrases: { known: 0, target1: 0, target2: 0 },
      legos: { known: 0, target1: 0, target2: 0 },
      seeds: { known: 0, target1: 0, target2: 0 }
    }

    if (dryRun) {
      // Just count what would be updated
      const { count: ppKnown } = await supabase
        .from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .is('known_audio_id', null)

      const { count: ppTarget1 } = await supabase
        .from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .is('target1_audio_id', null)

      const { count: legoKnown } = await supabase
        .from('course_legos')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .is('known_audio_id', null)

      return res.json({
        success: true,
        dryRun: true,
        courseCode,
        wouldUpdate: {
          practice_phrases_missing_known: ppKnown || 0,
          practice_phrases_missing_target1: ppTarget1 || 0,
          legos_missing_known: legoKnown || 0
        },
        message: 'Use dryRun: false to execute'
      })
    }

    const linkResults = await linkAudioIds(courseCode)

    logger.info(`Linked ${linkResults.total} audio IDs for ${courseCode}`)

    res.json({
      success: true,
      dryRun: false,
      courseCode,
      results: linkResults,
      totalLinked: linkResults.total,
      message: `Linked ${linkResults.total} audio IDs`
    })

  } catch (error) {
    logger.error('Link audio IDs error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST LINK-PRESENTATION-AUDIO - Standalone endpoint to fix presentation linking
// =============================================================================
app.post('/link-presentation-audio/:courseCode', async (req, res) => {
  const { courseCode } = req.params
  try {
    const result = await linkPresentationAudio(courseCode)
    res.json({ success: true, courseCode, ...result })
  } catch (error) {
    logger.error('Link presentation audio error:', error)
    res.status(500).json({ error: error.message })
  }
})

/** Point ONE course's LEGO at its presentation clip. Idempotent; the old clip row is left alone. */
async function linkLegoPresentation({ courseCode, legoId, audioId }) {
  trialMode.assertNotTrial(audioId)   // a trial clip is never connected to a course (job #748)
  const { data, error } = await supabase.from('course_legos').update({ presentation_audio_id: audioId })
    .eq('course_code', courseCode).eq('lego_id', legoId).select('lego_id, presentation_audio_id')
  if (error) throw new Error(`course_legos.presentation_audio_id link failed: ${error.message}`)
  if (!data || !data.length) throw new RenderRequestError(`no LEGO ${legoId} in ${courseCode} to link the presentation clip to`, 404, 'NO_LEGO')
  return { linked: true }
}

/**
 * The route's library step. Own course first (voice-bound: this course already
 * holds THIS voice's clip → the slot's row is returned, nothing written), then
 * every other course (linked into the slot). A dry run looks the same way and
 * writes nothing. Job #708: the route used to ask other courses only, so its own
 * clips were invisible and a real request re-mastered and re-stored them.
 */
async function linkClipForRender({ courseCode, text, language, role, voiceId, legoId, dryRun, voiceBound = true }) {
  const base = { courseCode, text, language, role, voiceId, legoId, opts: { enabled: true }, label: 'Render', readOnly: !!dryRun }
  // voiceBound: this voice's clip or nothing — the male slot never links the female clip of the same words.
  const reused = (await reuseSiblingIntoCourse({ ...base, lookupOpts: { includeOwnCourse: true, ownCourseOnly: true, voiceBound: true } }))
    || (await reuseSiblingIntoCourse(voiceBound ? { ...base, lookupOpts: { voiceBound: true } } : base)) // voice identity is the default (job #944); only an explicit voiceBound:false takes any voice
  return reused ? { audioId: reused.audioId, s3Key: reused.s3Key, durationMs: reused.durationMs } : null
}

// =============================================================================
// POST RENDER - THE ONE ENTRY INTO THE AUDIO CHAIN (job #702, Tom 2026-09-29)
// =============================================================================
// Body: { courseCode, role, text, purpose, requestedBy, language?, voiceId?, legoId?, dryRun? }
// Library first → spend guard → one render (no retries) → master → S3 →
// course_audio row → clip_index. Orchestration and the rule live in
// services/shared/audio-render-entry.cjs; this handler only wires its deps to
// the pieces this file already owns (buildRenderDeps, below).

// DRILL IS CUT (job #338): the served pod turn holding a line's words as one of its sentences, for the render route's
// duplicate-stop (services/shared/drill-cut-guard.cjs). Served = core pod on slug pod-1 (tools/pods/serving-slug.cjs).
// Fails OPEN with a warning: a missed lookup costs one duplicate take; a thrown one would stop every render.
let servedPodCache = { at: 0, pods: null }
async function immersionTurnForRender({ language, text, voice }) {
  try {
    const term = drillCutGuard.searchSegment(text)
    if (!term) return null
    if (!servedPodCache.pods || Date.now() - servedPodCache.at > 10 * 60 * 1000) {
      const { data, error } = await supabase.from('listening_pods').select('id, course_code').eq('pod_type', 'core').eq('slug', 'pod-1')
      if (error) throw new Error(`listening_pods unreadable: ${error.message}`)
      servedPodCache = { at: Date.now(), pods: data || [] }
    }
    const courseOf = new Map(servedPodCache.pods.map((p) => [p.id, p.course_code]))
    if (!courseOf.size) return null
    const rows = await drillCutGuard.fetchAllPages(async (from, to) => {
      const { data, error } = await supabase.from('listening_pod_sentences')
        .select('id, pod_id, global_order, target_text, target_audio_id')
        .in('pod_id', [...courseOf.keys()]).is('variant_key', null).not('target_audio_id', 'is', null)
        .ilike('target_text', `%${drillCutGuard.likeEscape(term)}%`).order('id').range(from, to)
      if (error) throw new Error(`listening_pod_sentences unreadable: ${error.message}`)
      return data
    })
    if (!rows || !rows.length) return null
    const { data: clips, error: ce } = await supabase.from('course_audio').select('id, language, voice_id').in('id', [...new Set(rows.map((r) => r.target_audio_id))])
    if (ce) throw new Error(`course_audio unreadable: ${ce.message}`)
    const clipOf = new Map((clips || []).map((c) => [c.id, c]))
    return drillCutGuard.findImmersionTurn(rows.map((r) => ({ ...r, course_code: courseOf.get(r.pod_id), clip: clipOf.get(r.target_audio_id) || null })), { language, text, voice })
  } catch (e) {
    logger.warn(`[render] drill-cut lookup skipped (fails open): ${e.message}`)
    return null
  }
}

// The render route's deps. A target seat speaks its seat's gender form since cs #989·AI (genderRow / ensureGender /
// markerForm below, rule in shared/render-gender-prep.cjs); every other role speaks the caller's words as given.
/**
 * The course_audio row (and clip_index entry) for a clip whose object is ALREADY in S3 and PAID FOR (job #140).
 * A lock wait behind another transaction on the same course is retried (services/shared/paid-write.cjs) rather
 * than lost; if it still fails, the clip is written to the paid-unsaved ledger so adoptS3Key can file it free.
 */
// VERSIONED, NOT UPSERTED (job #74·AA, 2026-10-28). This used to be a plain upsert on the clip identity, so a write that
// landed on an EXISTING row (the #63·AA re-adopt of the 732 Tamara clips at natural speed) moved s3_key under an unchanged
// audio_revision: the learner address <uuid>.v<rev> stayed the same, and a device that had already played the clip kept the
// old bytes (immutable HTTP cache, IndexedDB AudioCache keyed on the ref). writeOrSwapClip inserts a new identity and, for an
// existing one, swaps through swapClipInPlace — revision + 1 and a course_audio_revisions history row.
async function writePaidClipRow({ courseCode, text, language, role, voiceId, legoId, s3Key, durationMs, wordBoundaries, wordTimings, adopted = false }) {
  const cols = {
    lego_id: legoId, origin: 'tts', duration_ms: durationMs, word_boundaries: wordBoundaries || null,
    word_timings: toWordTimingsColumn(wordTimings), // NULL for non-Cartesia; replaces stale timings on a write over new bytes
  }
  const attempt = async () => {
    try {
      const out = await writeOrSwapClip({
        supabase,
        identity: { course_code: courseCode, text_normalized: normalizeForAudio(text), language, role, voice_id: voiceId, text },
        insertRow: { course_code: courseCode, text, text_normalized: normalizeForAudio(text), language, role, voice_id: voiceId, s3_key: s3Key, ...cols },
        swapPatch: { text, ...cols },
        newS3Key: s3Key, durationMs,
        source: adopted ? 'phase8:adopt' : 'phase8:render',
        acceptedBy: adopted ? 'phase8 /api/audio/render adoptS3Key' : 'phase8 /api/audio/render',
        reason: adopted ? `adopted ${s3Key}` : 'render over an existing clip identity',
        logger,
      })
      return { data: { id: out.audioId, revision: out.revision }, error: null }
    } catch (e) { return { data: null, error: e } }
  }
  const { data: row, error } = await paidWrite.writeAfterPaid(attempt, { log: logger, label: `course_audio ${courseCode} ${role} ${s3Key}` })
  if (error) {
    if (!adopted) paidWrite.recordPaidUnsaved({ courseCode, role, text, language, voiceId, legoId, s3Key, durationMs, wordBoundaries: wordBoundaries || null, wordTimings: wordTimings || null, error: error.message }, { log: logger })
    throw new Error(`course_audio write failed after the render was paid for: ${error.message} (object ${s3Key} is in S3 — file it with adoptS3Key, never re-render)`)
  }
  await clipIndex.writeThrough(supabase, [{ id: row.id, text, language, voice_id: voiceId, s3_key: s3Key, origin: 'tts' }], adopted ? 'phase8:adopt' : 'phase8:render', logger)
  // revision: the new audio_revision when this swapped onto an existing row (the learner ref is now <uuid>.v<revision>); null for a new row.
  return { audioId: row.id, s3Key, durationMs, revision: row.revision ?? null }
}

/** Length of an S3 object in ms (the same metadata read masterAudio uses — sox is not installed on watson-1), for an adopted clip the paid-unsaved ledger never recorded. */
async function objectDurationMs(s3Key) {
  const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }))
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'adopt-'))
  try {
    const f = path.join(dir, 'clip.mp3')
    await fs.writeFile(f, Buffer.from(await r.Body.transformToByteArray()))
    return Math.round((await audioProcessor.getAudioMetadata(f)).duration * 1000)
  } finally { await fs.remove(dir) }
}

/**
 * The render route's SHARED AUDIO deps (job #464, services/shared/audio-render-entry.cjs renderShared): a course welcome is a
 * course_audio row role 'welcome' (deps.store, like any clip); an encouragement or instruction is a shared_audio row per
 * (words, known language), which is what the player reads. A shared_audio row is INSERTED, never upserted: an existing row
 * for the same words is the library's answer (linkShared), so a write that collides is a race to report, never a quiet
 * repoint of a clip learners already hear.
 */
function sharedAudioDeps() {
  const { welcomeScriptFor } = require('../shared/welcome-script.cjs')
  return {
    welcomeScript: async (courseCode) => {
      const { data: course, error } = await supabase.from('courses').select('course_code, known_lang, target_lang').eq('course_code', courseCode).maybeSingle()
      if (error) throw new Error(`courses unreadable: ${error.message}`)
      return welcomeScriptFor(course)
    },
    courseBookend: async (courseCode, role) => {
      const { data, error } = await supabase.from('course_audio').select('id, s3_key, voice_id, duration_ms, text')
        .eq('course_code', courseCode).eq('role', role).not('s3_key', 'like', 'pending/%').limit(1)
      if (error) throw new Error(`course_audio unreadable (${role}): ${error.message}`)
      const row = (data || [])[0]
      return row && row.s3_key ? { audioId: row.id, s3Key: row.s3_key, voiceId: row.voice_id, durationMs: row.duration_ms, text: row.text } : null
    },
    courseWelcome: async (courseCode) => {
      const { data, error } = await supabase.from('course_audio').select('id, s3_key, voice_id, duration_ms')
        .eq('course_code', courseCode).eq('role', 'welcome').not('s3_key', 'like', 'pending/%').limit(1)
      if (error) throw new Error(`course_audio unreadable (welcome): ${error.message}`)
      const row = (data || [])[0]
      return row && row.s3_key ? { audioId: row.id, s3Key: row.s3_key, voiceId: row.voice_id, durationMs: row.duration_ms } : null
    },
    linkShared: async ({ text, language, role }) => {
      const keys = [...new Set([normalizeForAudio(text), ...audioKeyCandidates(normalizeForAudio(text))])]
      const { data, error } = await supabase.from('shared_audio').select('id, s3_key, voice_id, duration_ms, sequence')
        .eq('audio_type', role).eq('language', language).in('text_normalized', keys).limit(1)
      if (error) throw new Error(`shared_audio unreadable: ${error.message}`)
      const row = (data || [])[0]
      return row ? { audioId: row.id, s3Key: row.s3_key, voiceId: row.voice_id, durationMs: row.duration_ms, sequence: row.sequence } : null
    },
    storeShared: async ({ text, language, role, voiceId, audioBuffer, s3Key: existingKey, durationMs: existingMs, sequence, tempo }) => {
      let s3Key = existingKey, durationMs = existingMs || null
      if (!s3Key) {
        ;({ audioBuffer } = await applyPaceTempo(audioBuffer, null, tempo))
        const m = await masterAudio(audioBuffer, text, await voiceConfigService.masteringOptsFor(voiceId))
        durationMs = m.durationMs
        s3Key = `mastered/${uuidv4().toUpperCase()}.mp3`
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: m.buffer, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
      }
      const { data: row, error } = await paidWrite.writeAfterPaid(() => supabase.from('shared_audio').insert({
        text, text_normalized: normalizeForAudio(text), language, audio_type: role, voice_id: voiceId, origin: 'tts',
        s3_key: s3Key, duration_ms: durationMs, ...(sequence != null ? { sequence } : {}),
      }).select('id').single(), { log: logger, label: `shared_audio ${language} ${role} ${s3Key}` })
      if (error) {
        if (!existingKey) paidWrite.recordPaidUnsaved({ courseCode: null, role, text, language, voiceId, legoId: null, s3Key, durationMs, wordBoundaries: null, wordTimings: null, error: `shared_audio: ${error.message}` }, { log: logger })
        throw new Error(`shared_audio write failed${existingKey ? '' : ' after the render was paid for'}: ${error.message} (object ${s3Key} is in S3 — never re-render it)`)
      }
      return { audioId: row.id, s3Key, durationMs }
    },
  }
}

function buildRenderDeps({ verifiedApproval = null } = {}) {
  const deps = {
      // The approval string /render verified the ORIGIN of (approval-origin.cjs), or null. Set only by the handler, never from
      // the request body: audio-render-entry approvedCastMove (cs #243·AI) moves a re-record onto the cast voice only under it.
      verifiedApproval,
      // The course's CURRENT cast voice for a slot role, from the cast itself (resolveVoice status 'voice'), or null.
      castVoice: async ({ courseCode, role, language }) => {
        const { data: course, error } = await supabase.from('courses').select(COURSE_FIELDS_FOR_CAST).eq('course_code', courseCode).maybeSingle()
        if (error) throw new Error(`courses unreadable: ${error.message}`)
        if (!course) return null
        const rv = resolveVoice({ course, role, language: language || roleNativeLanguage(role, course) }, await loadResolvedCast())
        return rv.status === 'voice' ? rv.voiceId : null
      },
      // Does another row already hold this clip's identity in `voiceId`? (unique_course_audio_per_voice — checked before spend.)
      identityTaken: async ({ row, voiceId }) => {
        const { data, error } = await supabase.from('course_audio').select('id')
          .eq('course_code', row.course_code).eq('language', row.language).eq('role', row.role).eq('voice_id', voiceId)
          .eq('text_normalized', row.text_normalized != null ? row.text_normalized : normalizeForAudio(row.text)).neq('id', row.id).limit(1)
        if (error) throw new Error(`course_audio unreadable: ${error.message}`)
        return !!(data && data.length)
      },
      immersionTurn: immersionTurnForRender,
      // SPEAKER-GENDER PREP (cs #989·AI, shared/render-gender-prep.cjs): the same row, the same writer and the same marker
      // fallback phase8's own render paths use. ONE row by key (course, exact text, side 'target') — read fresh, never memoised,
      // so a row ensureGender just wrote is seen at once. A failed read THROWS: not knowing the form must never mean "male".
      genderRow: async ({ courseCode, text }) => {
        const { data, error } = await supabase.from('course_gender_expansions').select('expanded_f, expanded_m')
          .eq('course_code', courseCode).eq('original_text', text).eq('text_side', 'target').limit(1)
        if (error) throw new RenderRequestError(`course_gender_expansions unreadable (${error.message}) — not rendered in the unprepared form`, 503, 'GENDER_PREP_MISSING')
        return (data || [])[0] || null
      },
      ensureGender: ({ courseCode, text, knownTexts, holdWithoutKnown }) =>
        genderHaikuService.ensureExpansionForText(courseCode, text, supabase, { knownTexts, holdWithoutKnown }),
      markerForm: ({ text, language, role }) => {
        if (!genderService.hasGenderMarker(text)) return null
        const m = genderService.analyzeAndExpand(text, language, role)
        return m.wasModified ? m.expandedText : null
      },
      // Per-language stop (job #352): every recording of these words in this language, any course / side / voice, and the
      // route's existing re-record authority that may let a second performance past it.
      clipsInLanguage: (want) => require('../shared/clip-library.cjs').existingClipsInLanguage(want),
      // TEXT-MISMATCH WARNING (cs #484·AQ, shared/render-text-mismatch.cjs) — read-only, never a refusal. A named LEGO answers
      // its own side's text; no slot named = does ANY lego / phrase / seed of the course hold these words on that side?
      slotText: async ({ courseCode, role, legoId, text }) => {
        const side = role === 'known' ? 'known_text' : 'target_text'
        if (legoId) {
          const { data, error } = await supabase.from('course_legos').select('known_text, target_text').eq('course_code', courseCode).eq('lego_id', legoId).maybeSingle()
          if (error) throw new Error(`course_legos unreadable: ${error.message}`)
          return data ? { found: true, stored: data[side], slot: `lego ${legoId}` } : { found: false, stored: null, slot: `lego ${legoId}` }
        }
        for (const table of ['course_legos', 'course_practice_phrases', 'course_seeds']) {
          const { data, error } = await supabase.from(table).select(side).eq('course_code', courseCode).eq(side, text).limit(1)
          if (error) throw new Error(`${table} unreadable: ${error.message}`)
          if (data && data.length) return { found: true, stored: text, slot: table }
        }
        return { found: false, stored: null }
      },
      rerecordGranted: (want) => require('../shared/rerecord-gate.cjs').rerecordGranted(want),
      resolve: async ({ courseCode, role, language, voiceId, trial, text, spokenText, legoId, podSentenceId, podRecast, podCast, podSide }) => {
        // A human-voice course is refused whole, except its English known slot: Tom 2026-11-08 (r-2026-11-08-welsh-courses-
        // the-welsh-stays-human) for every cym_* course, and before it Aran 2026-10-29 (job #557) for nv2/sv2 in his own clone.
        // The slot's language is the one stated, else the role's own side, which needs the course row — so Breton and pdc are
        // refused before the row is even read; cym_* goes on to the slot check, which keeps every Welsh slot shut.
        if (!hasRenderableSlot(courseCode)) throw new RenderRequestError(`${courseCode} is a human-voice-only course — no TTS (Tom's ruling 2026-07-25)`, 409, 'HUMAN_VOICE_COURSE')
        const { data: course } = await supabase.from('courses')
          .select('course_code, voice_config, known_lang, target_lang, voice_pool_key, dialect, known_dialect')
          .eq('course_code', courseCode).single()
        if (!course) throw new RenderRequestError(`Course not found: ${courseCode}`, 404, 'NO_COURSE')
        if (isHumanVoiceSlotBlocked({ courseCode, role, language: language || roleNativeLanguage(role, course) })) throw new RenderRequestError(`${courseCode} ${role} is human-voice only — no TTS (Tom's ruling 2026-07-25); only a Welsh course's known side may be synthesised, in the course's own known language (Tom 2026-11-08; Aran 2026-10-29, job #557)`, 409, 'HUMAN_VOICE_COURSE')
        course.voice_config = await voiceConfigService.resolveVoiceConfig({ voiceConfig: course.voice_config, course, courseCode })
        const vc = course.voice_config || {}
        const settings = vc.voices?.[role] || {}
        // A gendered known line speaks in its own gender's voice, as phase8 /generate does (job #710; services/shared/render-known-gender-voice.cjs).
        // A POD LINE speaks in the pod's cast voice for its speaker, never the course slot's (job #799, shared/pod-line-voice.cjs):
        // the voice comes from listening_pods.speakers, a caller-named voice that differs is refused, and neither the gendered
        // known-voice rule nor resolveVoice — both govern course slots, not pods — is asked.
        let podVoice = null
        if (podSentenceId && !trial) {
          const { data: podLine, error: lineErr } = await supabase.from('listening_pod_sentences').select('id, pod_id, speaker, target_audio_id, known_audio_id').eq('id', podSentenceId).maybeSingle()
          if (lineErr) throw new Error(`listening_pod_sentences unreadable: ${lineErr.message}`)
          const { data: podRow, error: podErr } = podLine ? await supabase.from('listening_pods').select('id, course_code, speakers').eq('id', podLine.pod_id).maybeSingle() : { data: null, error: null }
          if (podErr) throw new Error(`listening_pods unreadable: ${podErr.message}`)
          const col = clipColumnFor(role)
          const { data: nowClip, error: clipErr } = podLine && col && podLine[col] ? await supabase.from('course_audio').select('voice_id').eq('id', podLine[col]).maybeSingle() : { data: null, error: null }
          if (clipErr) throw new Error(`course_audio unreadable: ${clipErr.message}`)
          podVoice = podLineVoice({ pod: podRow, sentence: podLine || null, role, courseCode, currentClipVoice: (nowClip && nowClip.voice_id) || null, preferCast: podCast === true && !podRecast /* cs #383·AN */ })
          // RECAST (job #799, Watson for Tom under r-2026-10-29 / r-2026-11-02 "re-voicing a course with its new cast … just do it"):
          // a scene whose clips are in retired or uncast voices is re-voiced WHOLE in the course's CURRENT cast, at the speaker's
          // gender — target side: resolveVoice for target1 (f) / target2 (m), the very answer the door enforces for slots; known
          // side: English → Charlotte (f) / Tom-006 (m) (resolve-voice EXPECTED_ENGLISH_TARGET, what live pods speak), any other
          // known language → its Voice Lab cast at that gender. No answer refuses; it never falls back to the old clip's voice.
          if (!podVoice.error && podRecast) {
            const cast = castFor(podRow.speakers, podLine.speaker)
            const g = cast && (cast.gender === 'f' || cast.gender === 'm') ? cast.gender : null
            if (!g) throw new RenderRequestError(`${podSentenceId}: speaker "${podLine.speaker}" has no gender in the pod cast — cannot recast`, 409, 'POD_UNCAST')
            let recast = null
            if (role === 'known') {
              if (toIso3(course.known_lang) === 'eng') recast = EXPECTED_ENGLISH_TARGET[g]
              else { const c = castVoiceForLanguage(await voiceConfigService.loadCast(), toIso3(course.known_lang), g); recast = c ? `${c.provider || 'cartesia'}_${String(c.voiceId).replace(/^(azure|elevenlabs|xai|cartesia|google)_/, '')}` : null }
            } else {
              const rv = resolveVoice({ course, role: g === 'f' ? 'target1' : 'target2', language: roleNativeLanguage('target1', course) }, await loadResolvedCast())
              recast = rv.status === 'voice' ? rv.voiceId : null
              if (!recast) throw new RenderRequestError(`${podSentenceId}: no current ${g} target cast for ${courseCode} (${rv.message || rv.rule})`, 403, 'VOICE_POLICY')
            }
            if (!recast) throw new RenderRequestError(`${podSentenceId}: no current ${g} ${role} cast voice for ${courseCode}`, 403, 'VOICE_POLICY')
            podVoice = { ...podVoice, voiceId: /^(azure|elevenlabs|xai|cartesia|google)_/.test(recast) ? recast : `cartesia_${recast}`, source: 'recast' }
          }
          if (podVoice.error) throw new RenderRequestError(podVoice.error, podVoice.code === 'NO_POD_SENTENCE' ? 404 : 409, podVoice.code)
          // ENGLISH POD VOICES (job #905, r-2026-11-08): a pod line's English is Charlotte (f) / Tom-006 (m) or a human take. A line
          // whose current clip is any other synthetic voice (Gemma, Olivia, an old Tom clone) is re-voiced in the pair voice of its
          // speaker's gender, not kept in that voice — "the voice the line already speaks in" must not carry a wrong voice forward.
          // THE STAND-IN PODS (job #334·AN, aran-clone-standin.cjs POD_STANDIN_PODS): a line with NO English clip yet takes the
          // pod cast's voice, and that cast names a HUMAN reader (Aran / Catrin) whose take does not exist — TTS cannot speak it.
          // On these pods only, that empty line is spoken by the stand-in clone of its character's sex (Aran PRO / Catrin's clone)
          // until the reader's own take replaces it. A line that already has a clip keeps that clip's voice, as everywhere.
          if (role === 'known' && toIso3(course.known_lang) === 'eng' && podVoice.source === 'pod-cast' && /^human_/i.test(String(podVoice.voiceId))
            && aranCloneStandIn.isPodStandInPod(podRow && podRow.id)) {
            const ch = await loadPodCharacter(supabase, podSentenceId)
            const v = aranCloneStandIn.podStandInVoice({ podId: podRow.id, gender: ch && ch.sex })
            if (!v) throw new RenderRequestError(`${podSentenceId}: speaker "${podLine.speaker}" has no known sex — cannot choose its English stand-in`, 409, 'POD_UNCAST')
            podVoice = { ...podVoice, voiceId: v, source: 'pod-standin' }
          }
          if (role === 'known' && toIso3(course.known_lang) === 'eng' && !/^human_/i.test(String(podVoice.voiceId))) {
            // The speaker's sex is the CHARACTER's (job #932): its human Welsh voices first, the cast map only when none is known.
            const ch = await loadPodCharacter(supabase, podSentenceId)
            const castG = ch && ch.sex ? ch.sex : (castFor(podRow && podRow.speakers, podLine && podLine.speaker) || {}).gender
            const g = castG === 'f' || castG === 'm' ? castG : null
            if (englishPodKnownVoice({ courseCode, voiceId: podVoice.voiceId, gender: g, podId: podRow && podRow.id }).refuse && g) {
              const pair = englishPodKnownVoice({ courseCode, voiceId: null, gender: g, podId: podRow && podRow.id })
              if (pair.voiceId) podVoice = { ...podVoice, voiceId: pair.voiceId, source: 'english-pod-pair' }
            }
          }
          if (voiceId && !sameResolvedVoice(voiceId, podVoice.voiceId)) throw new RenderRequestError(`${podSentenceId} ${role} is ${podVoice.voiceId} (the pod cast for ${podVoice.speaker}); ${voiceId} refused — voices are never hand-picked`, 403, 'VOICE_POLICY')
          voiceId = podVoice.voiceId
        }
        // ONE CHARACTER, ONE ENGLISH VOICE (job #932): every English known-side clip of a WELSH pod — whole line, Listen piece or
        // Drill piece (trial + podSide 'known') — names its line (podSentenceId), and the voice follows that line's CHARACTER:
        // Charlotte for a woman, Aran's take or his PRO clone for a man. A piece that cannot say whose line it is is refused, so no
        // per-line or men-only pass can split a character again. Outside Welsh courses nothing changes here.
        let podCharacter = null
        const welshPodEnglish = role === 'known' && isWelshCourse(courseCode) && toIso3(course.known_lang) === 'eng' && (podSide === 'known' || (podSentenceId && !trial))
        if (welshPodEnglish) {
          if (!podSentenceId) throw new RenderRequestError(`${courseCode} pod English: name the line this piece belongs to (podSentenceId) — a Welsh pod's English voice follows the character, never the piece (job #932)`, 400, 'POD_CHARACTER_UNKNOWN')
          podCharacter = await loadPodCharacter(supabase, podSentenceId)
          if (!podCharacter || podCharacter.courseCode !== courseCode) throw new RenderRequestError(`${podSentenceId} is not a pod line of ${courseCode}`, 404, 'NO_POD_SENTENCE')
          if (!podCharacter.sex) throw new RenderRequestError(`${podSentenceId}: speaker "${podCharacter.speaker}" has no known sex (no human Welsh voice on record, no cast gender) — cannot cast its English`, 409, 'POD_UNCAST')
          if (trial && !voiceId) {
            const pick = englishPodKnownVoice({ courseCode, voiceId: null, gender: podCharacter.sex, podId: podCharacter.podId })
            if (pick.refuse) throw new RenderRequestError(pick.message, 403, pick.code)
            voiceId = pick.voiceId
          }
        }
        if (!podVoice) voiceId = await knownGenderVoiceId({ courseCode, voices: vc.voices, role, text, legoId, voiceId, trial, loadCtx: knownGenderContextFor })
        // ONE VOICE PER SLOT (Tom 2026-10-12 16:17Z, services/shared/resolve-voice.cjs): where the coded policy answers, the voice is
        // resolveVoice's — never the caller's pick, the course's habit (courseEnglishVoice) or the stored config. A named voice that
        // differs is refused HERE, before the library is asked, so no wrong-voice clip is ever linked; an uncast target refuses.
        // A trial render (job #748) links nothing and is exempt.
        if (!trial && !podVoice) {
          const rv = resolveVoice({ course, role, language: language || roleNativeLanguage(role, course) }, await loadResolvedCast())
          if (rv.status === 'refuse') throw new RenderRequestError(`${rv.message} (resolveVoice ${rv.rule})`, 403, 'VOICE_POLICY')
          if (rv.status === 'voice') {
            // ONE-SLOT EXCEPTION (shared/slot-voice-exceptions.cjs): a named voice for a slot listed there by a person's
            // ruling (Kai 2026-11-11, swe_for_eng S0059L02 intro → Tom-006) is kept; every other slot is checked as before.
            const slotException = voiceId && (slotVoiceException({ courseCode, legoId, role, voiceId }) || (!sameResolvedVoice(voiceId, rv.voiceId) && await namedVoiceGrant({ courseCode, role, voiceId })))
            if (!slotException) {
              if (voiceId && !sameResolvedVoice(voiceId, rv.voiceId)) throw new RenderRequestError(`${courseCode} ${role} is ${rv.voiceId} by resolveVoice rule ${rv.rule}; ${voiceId} refused — voices are never hand-picked (tools/audio/voice-audit.cjs moves slots)`, 403, 'VOICE_POLICY')
              voiceId = rv.voiceId
            }
          }
        }
        // A named voice may arrive as the stored, provider-prefixed id (`cartesia_<uuid>`), as a re-record does.
        const named = /^(azure|elevenlabs|xai|cartesia|abair)_(.+)$/.exec(voiceId || '')
        // ABAIR (job #525): Trinity's Irish TTS is a Voice Lab TRIAL voice only — named as abair_<voice>, never cast, never
        // linked. Refused here for any non-trial render, before a library lookup or a gate; tts-service refuses it again.
        if (named && named[1] === 'abair' && !trial) throw new RenderRequestError(ttsService.ABAIR_TRIAL_ONLY, 403, 'ABAIR_TRIAL_ONLY')
        // Presentation clips are known-language audio (the intro is spoken to the learner in their own language),
        // so the presentation role resolves to the known side like 'known' — never target1/target2 (job #483).
        const lang = language || roleNativeLanguage(role, course)
        // Job #758: a line in a language this role does not natively speak (an English prompt on ita_for_eng's
        // target1) takes that language's CAST voice — voice id AND provider from one cast row, never the role's
        // stored voice of another language. A voice the caller named is honoured as named.
        const roleLang = roleNativeLanguage(role, course)
        const foreign = !voiceId && language && toIso3(language) !== toIso3(roleLang)
        // Tom 2026-09-29: an English line in an EXISTING course speaks the voice that course already speaks English in
        // (voice and provider together); the cast (Charlotte) is only for a course holding no English clip yet.
        const courseVoice = !voiceId && toIso3(lang) === 'eng' ? await courseEnglishVoice(supabase, courseCode, role) : null
        const foreignCast = foreign && !courseVoice ? castVoiceForLanguage(await voiceConfigService.loadCast(), toIso3(language), settings.gender === 'm' ? 'm' : 'f') : null
        const held = courseVoice ? courseVoice.voiceId
          : foreignCast ? foreignCast.voiceId.replace(POD_PROVIDER_PREFIX, '')
          : named ? named[2] : String(voiceId || settings.voiceId || vc[role] || '').replace(/^(azure|elevenlabs|xai|cartesia)_/, '') // a cast-resolved course voice is stored provider-prefixed; the provider wants the bare id (job #651)
        if (!held) throw new RenderRequestError(`No voice configured for role ${role} in ${courseCode} — name voiceId`, 400, 'NO_VOICE')
        // A Welsh course not for English speakers (cs #855): its known side may be voiced, but never Welsh words, a Tom clone or
        // Aran's English clone. Asked before the library, so a refused line is never linked either.
        const welshLine = await welshKnownLine.refusalFor({ courseCode, knownLang: course.known_lang, role, text, spokenText, voiceId: held, language: lang, legoId }, { supabase })
        if (welshLine) throw new RenderRequestError(welshLine.message, 409, welshLine.code)
        const provider = decideProvider({ ...settings, voiceId: held, ...(foreignCast ? { provider: foreignCast.provider } : {}), ...(voiceId ? { provider: named ? named[1] : undefined } : {}) }, { courseCode, role, language: lang, explicitProvider: named && named[1] === 'abair' ? 'abair' /* job #525: an abair_ voice is ABAIR, never laddered */ : courseVoice ? courseVoice.provider : (foreignCast ? undefined : providerForVoice(held, settings)) })
        const speed = courseVoiceConfig.renderSpeedFor(vc, role)
        const providerConfig =
          provider === 'azure' ? { subscriptionKey: process.env.AZURE_SPEECH_KEY, region: process.env.AZURE_SPEECH_REGION || 'westeurope', voiceName: held, speed }
          // The slot's cast settings (model, stability) ride along only when the voice rendering IS the slot's cast voice (job #76·AA).
          : provider === 'elevenlabs' ? { apiKey: process.env.ELEVENLABS_API_KEY, voiceId: held, speed, ...courseVoiceConfig.elevenLabsSlotSettings(settings, held) }
          : provider === 'xai' ? { voiceId: held, language: toBcp47(lang) }
          : provider === 'cartesia' ? { apiKey: process.env.CARTESIA_API_KEY, voiceId: held, locale: ttsLocaleForRole(course, role, lang), speed, wordTimings: true /* #643: word-by-word display needs timings on every Cartesia clip */ }
          // ABAIR (job #525): its own voice's natural speed — the course slot's speed setting belongs to the cast voice, not an audition.
          : provider === 'abair' && trial ? { apiKey: process.env.ABAIR_API_KEY, voiceId: held, language: lang }
          : null
        if (!providerConfig) throw new RenderRequestError(`Unknown TTS provider: ${provider}`)
        // THE ENGLISH POD VOICE GATE (job #905; shared/pod-line-voice.cjs englishPodKnownVoice, r-2026-11-08 "Charlotte is the female
        // English pod, not Gemma"). Every English known-side POD clip — a pod line (podSentenceId) or a pod-only Drill/Listen piece
        // (trial + podSide 'known') — is Charlotte, Tom-006 or a human take; in a Welsh course a man's line is Aran's take or his PRO
        // clone, never Tom-006 (#913, Tom 2026-11-08: "we have Aran's pro clone for any English needed"). A trial is exempt from the slot rules above, which is how
        // #891 named Gemma and got her; the pod gate is not exempt for trials. A refusal is the answer: never retry in another voice.
        const podEnglish = toIso3(lang) === 'eng' && toIso3(course.known_lang) === 'eng' && (podSide === 'known' || (podVoice && role === 'known'))
        if (podEnglish) {
          const gate = englishPodKnownVoice({ courseCode, voiceId: canonicalClipVoiceId(held, provider), gender: podCharacter ? podCharacter.sex : null, podId: podCharacter ? podCharacter.podId : null })
          if (gate.refuse) throw new RenderRequestError(gate.message, 403, gate.code)
        }
        return { language: canonicalLanguage(lang), voiceId: canonicalClipVoiceId(held, provider), provider, providerConfig }
      },
      link: linkClipForRender,
      linkLego: linkLegoPresentation,
      speak: async (text, provider, cfg, tries) => {
        const out = await ttsService.speak(text, provider, cfg, tries)
        // This route's clips never pass through renderChecked, so they reach the one sampler
        // here, drawn once per fresh clip, in the background: a sample costs the caller nothing.
        const door = cfg.door || {}
        if (out.audioBuffer && !out.existingClip && !door.dryRun) {
          veracity.sampleRendered({ buffer: out.audioBuffer, expectedText: text, language: door.language, meta: { courseCode: door.courseCode, role: door.slotRole || null }, logger })
        }
        return out
      },
      loadClip: async (audioId) => {
        const { data, error } = await supabase.from('course_audio').select('id, course_code, role, language, voice_id, s3_key, origin, text, text_normalized').eq('id', audioId).maybeSingle()
        if (error) throw new Error(`course_audio unreadable: ${error.message}`)
        return data
      },
      // The row's newest revision (job #749): lets a repeated re-record answer with the take already made. Read by id.
      lastRerecord: async (audioId) => {
        const { data, error } = await supabase.from('course_audio_revisions').select('revision, new_s3_key, source, accepted_by, reason, created_at')
          .eq('audio_id', audioId).order('revision', { ascending: false }).limit(1).maybeSingle()
        if (error) throw new Error(`course_audio_revisions unreadable: ${error.message}`)
        return data
      },
      // Make before break: new object uploaded and HEADed alive BEFORE the row points at it; the old object is retained.
      replace: async ({ replaceAudioId, courseCode, role, text, spokenText, language, voiceId, s3Key, audioBuffer, wordBoundaries, wordTimings, requestedBy, purpose, spokenVerdict, prepareReplacement, expectedS3Key, tempo }) => {
        trialMode.assertNotTrial(replaceAudioId, s3Key)
        let newKey = s3Key, durationMs = null, mastered = null
        const said = spokenText || text
        if (!newKey) {
          ;({ audioBuffer, wordTimings } = await applyPaceTempo(audioBuffer, wordTimings, tempo))
          // A re-record starts like its neighbours (cs #220·AO): padded up to the house lead-in, its timings moved with it.
          const m = await masterAudio(audioBuffer, said, { ...(await voiceConfigService.masteringOptsFor(voiceId)), leadInMs: audioProcessor.RERECORD_LEAD_IN_MS })
          mastered = m
          if (m.leadIn && m.leadIn.addedMs) wordTimings = shiftWordTimings(wordTimings, m.leadIn.addedMs / 1000)
          durationMs = m.durationMs
          newKey = `mastered/${uuidv4().toUpperCase()}.mp3`
          await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: newKey, Body: m.buffer, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
        }
        if (prepareReplacement) {
          const candidates = require('../shared/render-candidate.cjs')
          const fields = { replaceAudioId, courseCode, role, text, requestedBy, purpose }
          const candidate = { ...fields, id: candidates.idFor(fields, expectedS3Key), at: new Date().toISOString(),
            previousS3Key: expectedS3Key, s3Key: newKey, durationMs, voiceId, wordBoundaries, wordTimings, spokenVerdict,
            endEnergy: mastered && mastered.endEnergy, eosTail: mastered && mastered.eosTail }
          await candidates.save(candidate, mastered.buffer)
          return candidates.receipt(candidate)
        }
        const out = await swapClipInPlace({
          supabase, audioId: replaceAudioId, newS3Key: newKey, durationMs, expectedS3Key,
          patch: rerecordPatch({ voiceId, wordBoundaries, wordTimings }),
          source: 'audio-render-rerecord', acceptedBy: `${requestedBy} via /api/audio/render`, reason: purpose,
          verifyObject: async (k) => { try { await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: k })); return true } catch { return false } },
          logger,
        })
        // The words this revision SAYS, when they are not its label (cs #160·AI, shared/clip-spoken-words.cjs), keyed to the
        // new revision. A failed write is LOUD: the clip is live and unmarked, so it must be marked (edit op audio.spoken).
        if (spokenVerdict && out.revision != null) {
          const { error: vErr } = await supabase.from('clip_spoken_text').upsert({ audio_id: replaceAudioId, spoken_text: spokenVerdict.spoken_text,
            basis: `audio-render-rerecord spokenText (${requestedBy})`, audio_revision: out.revision, checked_at: new Date().toISOString() }, { onConflict: 'audio_id' })
          if (vErr) throw new RenderRequestError(`re-recorded ${replaceAudioId} (revision ${out.revision}) but its spoken words were NOT recorded (${vErr.message}) — mark it with edit op audio.spoken before reuse`, 500, 'SPOKEN_TEXT_UNRECORDED')
        }
        // clip_index points at the row by audio_id, and the id never moves — nothing to re-index.
        return { audioId: replaceAudioId, s3Key: newKey, durationMs, revision: out.revision }
      },
      preparedReplacement: async (req, row) => {
        if (req.text !== row.text) throw new RenderRequestError('prepared replacement must keep the stored words', 409, 'CANDIDATE_TEXT_MISMATCH')
        const candidates = require('../shared/render-candidate.cjs')
        const candidate = await candidates.read(candidates.idFor(req, row.s3_key))
        if (!candidate) return null
        candidates.assertMatches(candidate, req)
        return candidates.receipt(candidate)
      },
      acceptReplacement: async (req, row) => {
        const candidates = require('../shared/render-candidate.cjs')
        const candidate = await candidates.read(req.acceptReplacement)
        candidates.assertMatches(candidate, req)
        if (row.voice_id !== candidate.voiceId || row.text !== candidate.text) throw new RenderRequestError('clip voice or words changed since this candidate was prepared', 409, 'CANDIDATE_STALE')
        if (row.s3_key !== candidate.previousS3Key && row.s3_key !== candidate.s3Key) throw new RenderRequestError('clip moved since this candidate was prepared', 409, 'CANDIDATE_STALE')
        if (req.dryRun) return { ok: true, dryRun: true, source: 'would-accept-replacement', charsSpent: 0, wouldSpendChars: 0, candidateId: candidate.id, audioId: row.id }
        if (row.s3_key === candidate.s3Key) {
          const last = await deps.lastRerecord(row.id)
          return { ok: true, source: 'already-rerecorded', audioId: row.id, s3Key: row.s3_key, revision: last && last.revision, charsSpent: 0 }
        }
        // Verify the uploaded bytes, not just their existence, before the CAS.
        const object = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: candidate.s3Key }))
        const objectBytes = Buffer.from(await object.Body.transformToByteArray())
        if (!objectBytes.equals(await candidates.bytes(candidate.id))) throw new RenderRequestError('candidate object changed since measurement', 409, 'CANDIDATE_BYTES_CHANGED')
        const out = await swapClipInPlace({ supabase, audioId: row.id, newS3Key: candidate.s3Key, expectedS3Key: candidate.previousS3Key,
          durationMs: candidate.durationMs, patch: rerecordPatch(candidate), source: 'audio-render-rerecord',
          acceptedBy: `${req.requestedBy} via /api/audio/render`, reason: req.purpose, logger })
        return { ok: true, source: 'replacement-accepted', audioId: row.id, s3Key: candidate.s3Key, revision: out.revision,
          durationMs: candidate.durationMs, charsSpent: 0, candidateId: candidate.id, endEnergy: candidate.endEnergy }
      },
      // PAD THE TAKE ALREADY SERVED (cs #220·AO): the row's current bytes with the house lead-in put in front. No provider call,
      // nothing paid, the take is kept. Make before break like a re-record: new object uploaded and HEADed, then the row is
      // swapped onto it at the next revision; the unpadded object stays in the bucket. The audio is decoded and encoded once
      // more at the chain's own MP3 format, with no gain, limiter or trim applied. A clip that already has the lead-in is left
      // exactly as it is (source 'lead-in-already', no new revision).
      padLeadIn: async ({ row, requestedBy, purpose, dryRun }) => {
        trialMode.assertNotTrial(row.id, row.s3_key)
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lead-in-'))
        try {
          const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: row.s3_key }))
          const inF = path.join(dir, 'in.mp3'), wavF = path.join(dir, 'lead.wav'), outF = path.join(dir, 'out.mp3')
          await fs.writeFile(inF, Buffer.from(await r.Body.transformToByteArray()))
          const pad = await audioProcessor.padLeadIn(inF, wavF, audioProcessor.RERECORD_LEAD_IN_MS)
          if (pad.refused) throw new RenderRequestError(`${row.id}: ${pad.refused}`, 409, 'LEAD_IN_UNMEASURED')
          const base = { audioId: row.id, leadMs: pad.leadMs, addedMs: pad.addedMs, targetMs: audioProcessor.RERECORD_LEAD_IN_MS }
          if (!pad.padded || dryRun) return { ...base, s3Key: row.s3_key, revision: null }
          await audioProcessor.ffmpegFilterToLameMp3(wavF, outF)
          const durationMs = Math.round((await audioProcessor.getAudioMetadata(outF)).duration * 1000)
          const newKey = `mastered/${uuidv4().toUpperCase()}.mp3`
          await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: newKey, Body: await fs.readFile(outF), ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
          // The swap clears word_timings unless the patch brings them: the same take's timings, moved later by the pad.
          const { data: cur, error: curErr } = await supabase.from('course_audio').select('word_timings').eq('id', row.id).maybeSingle()
          if (curErr) throw new Error(`course_audio unreadable: ${curErr.message}`)
          const out = await swapClipInPlace({
            supabase, audioId: row.id, newS3Key: newKey, durationMs,
            patch: { word_timings: shiftWordTimings(cur && cur.word_timings, pad.addedMs / 1000) },
            source: 'audio-render-lead-in-pad', acceptedBy: `${requestedBy} via /api/audio/render`, reason: purpose,
            verifyObject: async (k) => { try { await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: k })); return true } catch { return false } },
            logger,
          })
          return { ...base, s3Key: newKey, durationMs, revision: out.revision }
        } finally { await fs.remove(dir) }
      },
      // TRIAL (job #748): mastered like any clip, kept under trial/ with NO course_audio row and NO clip_index entry.
      // The render's Cartesia word timings are KEPT (job #577, Watson for Tom 2026-11-07): returned in the answer, and
      // written beside the clip as trial/<UUID>.timings.json, so a trial clip can be lit word by word. Before this they
      // were dropped here, and a trial clip had no timings anywhere (no course_audio row to hold them).
      storeTrial: async ({ text, voiceId, audioBuffer, speed, tempo, wordTimings }) => {
        const paced = await applyPaceTempo(audioBuffer, wordTimings || null, tempo)
        audioBuffer = paced.audioBuffer
        const { buffer, durationMs } = await masterAudio(audioBuffer, text, await voiceConfigService.masteringOptsFor(voiceId))
        const s3Key = trialMode.trialKey(uuidv4(), speed)
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: buffer, ContentType: 'audio/mpeg', CacheControl: 'no-store' }))
        const audioId = trialMode.trialIdFromKey(s3Key)
        const timings = toWordTimingsColumn(paced.wordTimings)
        if (timings) await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key.replace(/\.mp3$/, '.timings.json'), Body: JSON.stringify(timings), ContentType: 'application/json', CacheControl: 'no-store' }))
        return { audioId, s3Key, durationMs, playPath: `/api/audio/trial/${audioId}`, wordTimings: timings }
      },
      // A POD CLIP (job #628, shared/pod-audio.cjs): the trial take just stored, filed as a pod-only course_audio row.
      filePodClip: async ({ courseCode, trialId, text, voiceId, side, piece }) => {
        const podAudio = require('../shared/pod-audio.cjs')
        const out = await podAudio.fileTrialClips({ courseCode, clips: [{ trialId, text, voiceId, side, piece }], dryRun: false }, podAudio.liveDeps({ sb: supabase, s3, bucket: S3_BUCKET }))
        const r = out.results[0]
        if (r.status === 'refused') throw new RenderRequestError(`rendered and stored as ${trialId}, but not filed: ${r.error}`, 409, r.code)
        return r
      },
      store: async ({ courseCode, text, language, role, voiceId, legoId, audioBuffer, wordBoundaries, wordTimings, tempo }) => {
        ;({ audioBuffer, wordTimings } = await applyPaceTempo(audioBuffer, wordTimings, tempo))
        const { buffer, durationMs } = await masterAudio(audioBuffer, text, await voiceConfigService.masteringOptsFor(voiceId))
        const s3Key = `mastered/${uuidv4().toUpperCase()}.mp3`
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: buffer, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
        return writePaidClipRow({ courseCode, text, language, role, voiceId, legoId, s3Key, durationMs, wordBoundaries, wordTimings })
      },
      // ADOPT (job #140): a paid render whose row never landed — file the S3 object as it is. No provider, no mastering.
      adopt: async ({ courseCode, text, language, role, voiceId, legoId, s3Key, dryRun, exception }) => {
        try { await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: s3Key })) } catch { throw new RenderRequestError(`${s3Key} is not in S3 — nothing to adopt`, 404, 'NO_OBJECT') }
        // ONE-OFF EXCEPTION (r-2026-10-28 deu_at Tamara 732, shared/adopt-exception.cjs): the listed trial object is copied to a
        // NEW mastered/<UUID>.mp3 and that key is what the course_audio row names; the trial object is left as it is, and no row
        // ever points under trial/. At the exception's speed 1 (NATURAL, the ruling) the bytes are stored unchanged: the app
        // applies speed at run-time (Easy 0.8, Fast 0.9), so a baked slow-down would compound with it. A speed other than 1
        // would be applied with audioProcessor.timeStretchAudio.
        if (exception) {
          if (dryRun) return { s3Key: null, fromTrialKey: s3Key, speed: exception.speed, wouldStore: 'mastered/<new UUID>.mp3' }
          const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }))
          const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'adopt-ex-'))
          try {
            const inF = path.join(dir, 'in.mp3'), outF = path.join(dir, 'out.mp3')
            await fs.writeFile(inF, Buffer.from(await r.Body.transformToByteArray()))
            if (exception.speed === 1) await fs.copyFile(inF, outF)
            else await audioProcessor.timeStretchAudio(inF, outF, 1 / exception.speed) // factor > 1 = slower
            const durationMs = Math.round((await audioProcessor.getAudioMetadata(outF)).duration * 1000)
            const newKey = `mastered/${uuidv4().toUpperCase()}.mp3`
            await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: newKey, Body: await fs.readFile(outF), ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
            const row = await writePaidClipRow({ courseCode, text, language, role, voiceId, legoId, s3Key: newKey, durationMs, wordBoundaries: null, wordTimings: null, adopted: true })
            return { ...row, fromTrialKey: s3Key, speed: exception.speed }
          } finally { await fs.remove(dir) }
        }
        const rec = paidWrite.findPaidUnsaved(s3Key)
        if (rec && (rec.courseCode !== courseCode || rec.role !== role || rec.text !== text || rec.voiceId !== voiceId)) {
          throw new RenderRequestError(`${s3Key} was paid for as ${rec.courseCode} ${rec.role} ${rec.voiceId} "${rec.text}" — not this request`, 409, 'ADOPT_MISMATCH')
        }
        const durationMs = rec && rec.durationMs ? rec.durationMs : await objectDurationMs(s3Key)
        if (dryRun) return { s3Key, durationMs, recorded: !!rec }
        return writePaidClipRow({ courseCode, text, language, role, voiceId, legoId, s3Key, durationMs,
          wordBoundaries: rec ? rec.wordBoundaries : null, wordTimings: rec ? rec.wordTimings : null, adopted: true })
      },
  }
  Object.assign(deps, sharedAudioDeps())
  // DICE AND SPLICE (job #516, Tom 2026-10-11): an English-known presentation intro is built from existing Charlotte clips.
  deps.spliceIntro = (req) => spliceIntroForRoute(req, deps)
  // HUMAN-SPLICED INTROS (Aran 2026-10-27, job #210): cym_nv2/sv2 intros in Aran's own voice, from his takes — never rendered.
  deps.humanIntro = (req) => humanIntroForRoute(req)
  return deps
}

/**
 * One human-spliced intro (services/shared/human-intro-splice.cjs) with this service's own reads and writes. Null for a
 * course not in voicing-policy humanSplicedIntros. Reads by key only; the stored clip is a course_audio row of the human
 * voice, origin human, spliced_from naming every take it is made of; the LEGO's presentation slot is filled only if EMPTY.
 */
async function humanIntroForRoute(req) {
  if (!humanIntro.humanIntroConfig(req.courseCode)) return null
  const hooks = {
    renderEnglish: (text) => renderClip({ courseCode: req.courseCode, role: 'known', language: 'eng', text,
      purpose: req.purpose, requestedBy: req.requestedBy, job: req.job }, buildRenderDeps()),
    loadLego: async (courseCode, legoId) => {
      const { data, error } = await supabase.from('course_legos').select('lego_id, known_text, target_text, target1_audio_id, target2_audio_id, presentation_audio_id')
        .eq('course_code', courseCode).eq('lego_id', legoId).maybeSingle()
      if (error) throw new Error(`course_legos unreadable: ${error.message}`)
      return data
    },
    // This voice's English takes of these words, any course and any slot but an intro, newest first per wording.
    findTakes: async (voiceId, texts) => {
      const keys = [...new Set(texts.flatMap((t) => audioKeyCandidates(normalizeForAudio(t))))]
      const out = new Map()
      if (!keys.length) return out
      const { data, error } = await supabase.from('course_audio').select('id, s3_key, text, text_normalized, created_at, origin, voice_id')
        .eq('language', 'eng').in('voice_id', voiceSpellings(voiceId)).in('text_normalized', keys).neq('role', 'presentation')
        .order('created_at', { ascending: false })
      if (error) throw new Error(`take lookup failed: ${error.message}`)
      for (const row of data || []) if (!out.has(row.text_normalized) && row.s3_key && !row.s3_key.startsWith('pending/')) out.set(row.text_normalized, row)
      return out
    },
    loadClip: async (id) => {
      const { data, error } = await supabase.from('course_audio').select('id, s3_key, text, origin').eq('id', id).maybeSingle()
      if (error) throw new Error(`course_audio unreadable: ${error.message}`)
      return data
    },
    findIntro: async (courseCode, text, voiceId) => {
      const { data, error } = await supabase.from('course_audio').select('id, s3_key').eq('course_code', courseCode).eq('role', 'presentation')
        .eq('language', 'eng').eq('voice_id', voiceId).eq('text_normalized', normalizeForAudio(text)).maybeSingle()
      if (error) throw new Error(`intro lookup failed: ${error.message}`)
      return data && data.s3_key && !data.s3_key.startsWith('pending/') ? data : null
    },
    fetchObject: async (key) => {
      const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }))
      return Buffer.from(await r.Body.transformToByteArray())
    },
    decode: introSplice.decodeMono,
    join: introSplice.joinPcm,
    encode: introSplice.encodeWav,
    master: async (wav, text) => masterAudio(wav, text, {}),
    store: async ({ courseCode, text, legoId, voiceId, buffer, durationMs, splicedFrom, origin = 'human' }) => {
      const s3Key = `mastered/${uuidv4().toUpperCase()}.mp3`
      await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: buffer, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
      const { data: row, error } = await supabase.from('course_audio').upsert({
        course_code: courseCode, text, text_normalized: normalizeForAudio(text), language: 'eng', role: 'presentation', voice_id: voiceId,
        lego_id: legoId, origin, s3_key: s3Key, duration_ms: durationMs, word_boundaries: null, spliced_from: splicedFrom,
      }, { onConflict: 'course_code,text_normalized,language,role,voice_id', ignoreDuplicates: origin === 'tts' }).select().single()
      if (error) throw new Error(`course_audio write failed for the human intro: ${error.message} (object ${s3Key} is in S3)`)
      await clipIndex.writeThrough(supabase, [{ id: row.id, text, language: 'eng', voice_id: voiceId, s3_key: s3Key, origin }], 'phase8:human-intro', logger)
      return { audioId: row.id, s3Key }
    },
    // FILL ONLY: an intro already linked (anyone's) is never displaced.
    linkFill: async (courseCode, legoId, audioId) => {
      const { data, error } = await supabase.from('course_legos').update({ presentation_audio_id: audioId })
        .eq('course_code', courseCode).eq('lego_id', legoId).is('presentation_audio_id', null).select('lego_id')
      if (error) throw new Error(`course_legos.presentation_audio_id link failed: ${error.message}`)
      return { linked: !!(data && data.length) }
    },
  }
  // Tom cs190 correction: v2 presentations use Aran's recorded carriers and his PRO clone, never Charlotte.
  // Tom-approved #282 method (cs #307·AT): pinned real Aran carriers + PRO clone English only, Resemble Enhance (background
  // threads → Holmes through remote.json), house loudness. No Welsh appended.
  if (require('../shared/welsh-approved-intro.cjs').COURSES.includes(req.courseCode)) {
    const { enhanceWav } = require('../shared/post-trim-enhance.cjs')
    return require('../shared/welsh-approved-intro.cjs').buildApprovedIntro(req, { ...hooks,
      enhance: (input, output) => enhanceWav(input, output, { background: true }),
      master: (input, output, lufs) => audioProcessor.masterToHouseLoudness(input, output, lufs),
      durationMs: async (file) => Math.round((await audioProcessor.getAudioMetadata(file)).duration * 1000) })
  }
  return humanIntro.buildHumanIntro({ courseCode: req.courseCode, legoId: req.legoId, text: req.text, dryRun: req.dryRun }, hooks)
}

/**
 * Build one presentation intro by dice and splice (services/shared/intro-splice.cjs) with this service's own pieces. Returns null when
 * the course is not taught from English or the text is not a standard intro (the caller then carries on down the normal path).
 * A missing piece (e.g. 'The Spanish for', once per base language) is rendered through the SAME route, so it is library-first,
 * spend-guarded and cached for every later intro and every variety; the spliced clip is a course_audio row flagged spliced_from.
 */
async function spliceIntroForRoute(req, deps) {
  const { data: course } = await supabase.from('courses').select('course_code, known_lang, target_lang').eq('course_code', req.courseCode).single()
  if (!course) return null
  const charlotte = voicingPolicy.config.englishVoice
  if (req.voiceId && req.voiceId.replace(/^cartesia_/, '') !== charlotte.replace(/^cartesia_/, '')) return null   // a spliced intro is Charlotte's; another voice named = not ours to splice
  const byText = new Map()
  const hooks = {
    findClip: async (text) => {
      const hit = await lookupSiblingClip(req.courseCode, text, 'eng', charlotte, { includeOwnCourse: true, voiceBound: true })
      return hit.status === 'error' ? Promise.reject(new Error(hit.error)) : (hit.clip && hit.clip.s3_key ? hit.clip : null)
    },
    renderPiece: ({ text, role }) => {
      if (!byText.has(text)) byText.set(text, renderClip({ courseCode: req.courseCode, role, text, language: 'eng', voiceId: charlotte, job: req.job,
        purpose: `spliced intro piece for ${req.courseCode} (job #516)`, requestedBy: req.requestedBy || 'intro-splice' }, { ...deps, spliceIntro: null }))
      return byText.get(text)
    },
    fetchObject: async (key) => {
      const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }))
      return Buffer.from(await r.Body.transformToByteArray())
    },
    master: async (wav, text) => masterAudio(wav, text, await voiceConfigService.masteringOptsFor(charlotte)),
    store: async ({ courseCode, text, legoId, buffer, durationMs, splicedFrom }) => {
      const s3Key = `mastered/${uuidv4().toUpperCase()}.mp3`
      await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: buffer, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
      // VERSIONED, NOT UPSERTED (cs #273·AL, the job #74·AA fix brought to the splice). A RE-splice of an intro this course
      // already holds — e.g. a piece refused for reuse after a pronunciation override (the Frisian word rule, 24 Nov) — lands
      // on the existing row. A plain upsert moved s3_key under an unchanged audio_revision, so the learner ref <uuid>.v<rev>
      // stayed the same and every device that had played the intro kept the old bytes (immutable HTTP cache, IndexedDB).
      // writeOrSwapClip swaps an existing row through swapClipInPlace: revision + 1, a course_audio_revisions row naming the
      // old object (kept in S3, the rollback), and a new identity is inserted exactly as before.
      const cols = { lego_id: legoId, origin: 'tts', duration_ms: durationMs, word_boundaries: null, spliced_from: splicedFrom }
      const attempt = async () => {
        try {
          const out = await writeOrSwapClip({
            supabase,
            identity: { course_code: courseCode, text_normalized: normalizeForAudio(text), language: 'eng', role: 'presentation', voice_id: charlotte, text },
            insertRow: { course_code: courseCode, text, text_normalized: normalizeForAudio(text), language: 'eng', role: 'presentation', voice_id: charlotte, s3_key: s3Key, ...cols },
            swapPatch: { text, ...cols },
            newS3Key: s3Key, durationMs,
            source: 'phase8:splice', acceptedBy: `${req.requestedBy || 'intro-splice'} via /api/audio/render`,
            reason: 're-spliced intro over an existing clip identity', logger,
          })
          return { data: { id: out.audioId, revision: out.revision }, error: null }
        } catch (e) { return { data: null, error: e } }
      }
      const { data: row, error } = await paidWrite.writeAfterPaid(attempt, { log: logger, label: `spliced intro ${courseCode} ${s3Key}` })
      if (error) throw new Error(`course_audio write failed for the spliced intro: ${error.message} (object ${s3Key} is in S3)`)
      await clipIndex.writeThrough(supabase, [{ id: row.id, text, language: 'eng', voice_id: charlotte, s3_key: s3Key, origin: 'tts' }], 'phase8:splice', logger)
      return { audioId: row.id, s3Key, revision: row.revision ?? null }
    },
  }
  return introSplice.spliceIntro({ text: req.text, course, courseCode: req.courseCode, legoId: req.legoId, dryRun: req.dryRun }, hooks)
}

// A trial clip's bytes (job #748). Read-only, by id; the id is an unguessable UUID and the object lives under trial/.
// ABAIR's voice list (job #525): metadata only, no tokens. The key stays in this process; the answer is id/name/sex/province.
app.get('/abair-voices', async (req, res) => {
  try { res.json({ ok: true, voices: await ttsService.listAbairVoices() }) }
  catch (e) { const m = /\((\d{3})\)/.exec(e.message); res.status(m ? Number(m[1]) : 502).json({ ok: false, error: e.message }) }
})

app.get('/trial-audio/:id', async (req, res) => {
  try {
    if (!/^trial_[0-9A-F-]{36}(_x\d+)?$/i.test(req.params.id)) return res.status(400).json({ ok: false, error: 'not a trial clip id' })
    const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: trialMode.keyFromTrialId(req.params.id) }))
    res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store')
    res.send(Buffer.from(await r.Body.transformToByteArray()))
  } catch (e) { res.status(e.name === 'NoSuchKey' ? 404 : 500).json({ ok: false, error: e.message }) }
})

app.get('/render-candidate/:id', async (req, res) => {
  try {
    const candidates = require('../shared/render-candidate.cjs')
    if (!await candidates.read(req.params.id)) return res.status(404).json({ ok: false, code: 'NO_CANDIDATE' })
    res.set('Content-Type', 'audio/mpeg'); res.set('Cache-Control', 'no-store')
    res.send(await candidates.bytes(req.params.id))
  } catch (e) { res.status(e.status || 500).json({ ok: false, code: e.code, error: e.message }) }
})

// RATE CAP ON THIS PORT TOO (job #706): production-api's POST /api/audio/render is capped (#699), but this
// port is reachable directly on loopback and one committed tool posted here — so the same limiter
// (services/shared/agent-rate-cap.cjs, one instance per process) guards it. Identity: x-agent-id /
// x-service-name, else the body's requestedBy (what production-api forwards), else 'anonymous'.
// Calls proxied from the capped API keep the same identity, so they pass within the same budget.
// Every refusal and every hold over 1 s goes to ops_events (source agent-rate-cap).
const phase8RenderRateCap = require('../shared/agent-rate-cap.cjs').createAgentRateCap()
const approvalOrigin = require('../shared/approval-origin.cjs')
const { opsEvent: phase8OpsEvent } = require('../shared/ops-event.cjs')
// The route's render, then its clip into the course's empty slots of the same words (cs #184·BD): the audio_autolink trigger
// alone left 361 recorded ita_for_eng phrases silent. Rule and wiring: services/shared/attach-rendered-clip.cjs.
async function renderClipAndAttach(input, deps) {
  return attachRendered({ db: supabase, req: input || {}, out: await renderClip(input, deps), logger })
}

app.post('/render', async (req, res) => {
  try {
    const who = String(req.get('x-agent-id') || req.get('x-service-name') || (req.body && req.body.requestedBy) || 'anonymous').trim().slice(0, 120)
    const dryRun = !!(req.body && req.body.dryRun)
    const cap = phase8RenderRateCap.admit(who, { dryRun })
    if (!cap.ok) {
      logger.warn(`[agent-rate-cap] phase8 /render refused ${cap.code} who=${who} dryRun=${dryRun}`)
      phase8OpsEvent('agent-rate-cap', 'refuse', `phase8 /render ${cap.code} who=${who} dryRun=${dryRun}`)
      return res.status(cap.status).json({ ok: false, code: cap.code, error: cap.error })
    }
    if (cap.waitMs > 1000) { logger.warn(`[agent-rate-cap] phase8 /render held ${cap.waitMs}ms who=${who}`); phase8OpsEvent('agent-rate-cap', 'held', `phase8 /render ${cap.waitMs}ms who=${who}`) }
    if (cap.waitMs > 0) await new Promise(r => setTimeout(r, cap.waitMs))
    // APPROVAL ORIGIN (job #116·AI): a kai:/tom: approval counts only if the sending conversation is on that seat — the
    // surface says so from the caller's x-cs-conv token (services/shared/approval-origin.cjs). Checked on this port because it
    // is reachable directly on loopback; production-api forwards the header. A request with no approval is untouched.
    let verifiedApproval = null
    if (req.body && req.body.approval) {
      const v = await approvalOrigin.verifyApprovalOrigin(String(req.body.approval), req.get('x-cs-conv'))
      logger.info(`[approval-origin] ${v.approver}: approval verified (seat ${v.seat}) who=${who}`)
      verifiedApproval = String(req.body.approval)
    }
    const out = await auditWriteLog.renderWithEditLog({ renderFn: renderClipAndAttach, input: req.body || {}, deps: buildRenderDeps({ verifiedApproval }), supabase, logger })
    res.json(out)
  } catch (error) {
    const tm = error && error.textMismatch ? { textMismatch: error.textMismatch } : {}   // cs #484·AQ: every refusal carries the warning it noticed
    if (error instanceof RenderRequestError) return res.status(error.status).json({ ok: false, code: error.code, error: error.message, ...(error.waitingOn ? { waitingOn: error.waitingOn } : {}), ...(error.expected ? { expected: error.expected } : {}), ...(error.existing ? { existing: error.existing } : {}), ...tm })
    if (error instanceof require('../shared/audio-tail-energy.cjs').TailEnergyError) return res.status(error.status).json({ ok: false, code: error.code, error: error.message, evidence: error.evidence, ...tm })
    if (error && /^(?:BAD_CANDIDATE|NO_CANDIDATE|CANDIDATE_)/.test(error.code || '')) return res.status(error.status || 409).json({ ok: false, code: error.code, error: error.message, ...tm })
    if (error && error.name === 'TrialRefusal') return res.status(error.status).json({ ok: false, code: error.code, error: error.message, ...tm })
    if (error && error.code === 'RERECORD_NOT_PERMITTED') return res.status(403).json({ ok: false, code: error.code, error: error.message, ...tm })
    // APPROVAL_UNVERIFIED (403) is final; APPROVAL_CHECK_UNAVAILABLE (503 + Retry-After) means the surface was down: ask again.
    const ao = approvalOrigin.approvalErrorResponse(error)
    if (ao) { logger.warn(`[approval-origin] ${error.code}: ${error.message.slice(0, 200)}`); return res.status(ao.status).set(ao.headers).json({ ...ao.json, ...tm }) }
    // A spend-guard refusal is a 402 carrying its own code; anything else is a 500.
    const refused = /\(402\)/.test(error.message)
    logger.error('Render error:', error)
    res.status(refused ? 402 : 500).json({ ok: false, code: error.code || (refused ? 'REFUSED' : 'RENDER_FAILED'), error: error.message, ...tm })
  }
})

// AN AGREED BATCH (cs #502·AK, r-2026-11-22-once-an-audio-job-is-agreed): one course, one job, up to 200 lines,
// reserved ONCE and rendered 15 at a time, each line through the same renderClip chain as POST /render
// (services/shared/audio-render-batch.cjs). Off unless TTS_SPEND_JOB_HOLDS=on (409 JOB_HOLDS_OFF), because its SQL
// is Tom's to apply. Each line still passes this port's rate cap, so the shared-DB backstop is unchanged.
const audioRenderBatch = require('../shared/audio-render-batch.cjs')
app.post('/render-batch', async (req, res) => {
  try {
    const who = String(req.get('x-agent-id') || req.get('x-service-name') || (req.body && req.body.requestedBy) || 'anonymous').trim().slice(0, 120)
    let verifiedApproval = null
    if (audioRenderBatch.holdsOn() && req.body && req.body.approval) {
      const v = await approvalOrigin.verifyApprovalOrigin(String(req.body.approval), req.get('x-cs-conv'))
      logger.info(`[approval-origin] ${v.approver}: approval verified (seat ${v.seat}) who=${who} (render-batch)`)
      verifiedApproval = String(req.body.approval)
    }
    const deps = buildRenderDeps({ verifiedApproval })
    const out = await audioRenderBatch.renderBatch({ ...(req.body || {}), requestedBy: who }, {
      guard: require('../shared/tts-spend-guard.cjs').spendGuard(),
      renderOne: (input) => auditWriteLog.renderWithEditLog({ renderFn: renderClipAndAttach, input, deps, supabase, logger }),
      admit: async () => {
        const cap = phase8RenderRateCap.admit(who, { dryRun: false })
        if (!cap.ok) { phase8OpsEvent('agent-rate-cap', 'refuse', `phase8 /render-batch ${cap.code} who=${who}`); return cap }
        if (cap.waitMs > 0) await new Promise(r => setTimeout(r, cap.waitMs))
        return { ok: true }
      },
      logger,
    })
    res.json(out)
  } catch (error) {
    if (error instanceof audioRenderBatch.BatchError || error instanceof RenderRequestError) return res.status(error.status).json({ ok: false, code: error.code, error: error.message })
    const ao = approvalOrigin.approvalErrorResponse(error)
    if (ao) return res.status(ao.status).set(ao.headers).json(ao.json)
    if (error && error.code === 'RERECORD_NOT_PERMITTED') return res.status(403).json({ ok: false, code: error.code, error: error.message })
    const refused = /\(402\)/.test(String(error && error.message))
    logger.error('Render batch error:', error)
    res.status(refused ? 402 : 500).json({ ok: false, code: (error && error.code) || (refused ? 'REFUSED' : 'RENDER_FAILED'), error: String((error && error.message) || error) })
  }
})

// =============================================================================
// POST REGENERATE-SINGLE - Regenerate a single audio file by UUID
// =============================================================================

app.post('/regenerate-single/:courseCode/:audioUuid', async (req, res) => {
  try {
    const { courseCode, audioUuid } = req.params

    if (isHumanVoiceCourse(courseCode)) {
      logger.info(`[/regenerate-single] SKIP ${courseCode}: human-voice-only course — no TTS (Tom's ruling 2026-07-25)`)
      return res.json({ skipped: true, reason: 'human-voice-only-course', courseCode })
    }

    // 1. Lookup the course_audio record
    const { data: audioRecord, error: audioError } = await supabase
      .from('course_audio')
      .select('id, text, role, language, voice_id, s3_key, origin')
      .eq('id', audioUuid)
      .eq('course_code', courseCode)
      .single()

    if (audioError || !audioRecord) {
      return res.status(404).json({ error: `Audio not found: ${audioUuid} in ${courseCode}` })
    }

    // PRECIOUS-AUDIO GUARD: human recordings are irreplaceable — never TTS over them.
    if (isHumanClip(audioRecord)) {
      logger.warn(`[Regen Single] SKIP ${audioUuid}: origin=human (precious) — refusing TTS overwrite`)
      return res.status(409).json({
        error: 'This clip is a human recording (origin=human, precious). TTS regeneration is blocked for human audio.',
        origin: 'human',
        audioUuid
      })
    }

    // 2. Get course voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      // voice_pool_key/dialect/known_dialect are the columns the cast key and the
      // TTS steer are computed from (services/shared/cast-language-key.cjs). A
      // narrow select made both silently degrade to the base language.
      .select('course_code, voice_config, known_lang, target_lang, voice_pool_key, dialect, known_dialect')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // This handler re-renders one clip, so it must use the cast voice.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })

    const { role, text, language } = audioRecord
    const voiceConfig = course.voice_config || {}
    const voiceSettings = voiceConfig.voices?.[role] || {}
    const voiceId = voiceSettings.voiceId || voiceConfig[role]
    const voiceProvider = decideProvider({ ...voiceSettings, voiceId }, { courseCode, role, language })
    const speed = courseVoiceConfig.renderSpeedFor(voiceConfig, role) // 1.0 on app-played speed (course-voice-config.cjs)
    // The identity spelling of the voice, as /regenerate-role and
    // /regenerate-presentation both compute it. This route referenced
    // storedVoiceId at its course_audio update without ever declaring it, so
    // every call threw "storedVoiceId is not defined" AFTER paying for the
    // render — which is why nothing in the dashboard calls this route.
    const storedVoiceId = canonicalClipVoiceId(voiceId, voiceProvider)

    if (!voiceId) {
      return res.status(400).json({ error: `No voice configured for role: ${role}` })
    }

    // ── A-137 REUSE ────────────────────────────────────────────────────────
    // This route is the "this clip is wrong, redo it" button, so reuse applies
    // ONLY when the row is holding audio in a voice the course no longer casts:
    // that is a cache miss in the new voice, not a repair, and a sibling course
    // may well have already paid for it. When the voice is unchanged the
    // operator is asking for DIFFERENT bytes and only a render can give them.
    const reuseOpts = reuseOptsFromRequest(req)
    const isRevoice = !sameVoice(storedVoiceId, audioRecord.voice_id)
    if (reuseOpts.enabled && isRevoice) {
      const reuseCounters = newReuseCounters()
      const reused = await reuseSiblingIntoCourse({
        courseCode, text, language, role, voiceId: storedVoiceId,
        updateRowId: audioUuid,
        excludeS3Keys: [audioRecord.s3_key],
        counters: reuseCounters, opts: reuseOpts, label: 'Regen Single',
      })
      if (reused) {
        return res.json({
          success: true,
          audioUuid,
          newS3Key: reused.s3Key,
          durationMs: reused.durationMs,
          reused: true,
          reusedFromRole: reused.fromRole,
          crossedRole: reused.crossedRole,
        })
      }
    }

    // 3. Get regen_count from audio_flags (default 0 if no flag exists)
    const { data: flagRecord } = await supabase
      .from('audio_flags')
      .select('regen_count')
      .eq('audio_uuid', audioUuid)
      .eq('course_code', courseCode)
      .maybeSingle()

    const regenCount = flagRecord?.regen_count || 0

    // 4. Gender expansion
    let textForTTS = text
    const lang = language || (role === 'known' ? course.known_lang : course.target_lang)
    // Read the STORED expansion, exactly as the bulk render does. This used to call
    // genderHaikuService.expandGender(), which does not exist and never has — every
    // call threw straight into the catch below, so a clip repaired through this route
    // came back speaking the wrong reading, silently. Fixed 2026-09-03. The DB is the
    // one authority for which reading each voice speaks; nothing is regenerated here.
    if (role === 'target1' || role === 'target2') {
      try {
        const gmap = await loadGenderMapMemo(courseCode, supabase)
        const storedReading = genderHaikuService.storedGenderReading(gmap, text, lang, role)
        if (storedReading) {
          textForTTS = storedReading
          logger.info(`Gender: "${text}" → "${textForTTS}" (${role})`)
        }
      } catch (e) {
        logger.warn(`Gender expansion lookup failed, using original text: ${e.message}`)
      }
    }
    // Fallback: marker-based expansion
    if (textForTTS === text && (role === 'target1' || role === 'target2') && genderService.hasGenderMarker(text)) {
      const markerResult = genderService.analyzeAndExpand(text, lang, role)
      if (markerResult.wasModified) {
        textForTTS = markerResult.expandedText
        logger.info(`Gender (marker): "${text}" → "${textForTTS}" (${role})`)
      }
    }

    // 5. TTS generate
    logger.info(`[Regen Single] "${text.substring(0, 40)}..." role=${role} voice=${voiceId} attempt=${regenCount}`)

    // One attempt: TTS AND master, as a closure — the veracity gate below
    // re-runs it on a failed check, and a re-render has to be a REAL re-render
    // rather than a re-master of the same defective bytes.
    const renderAndMaster = async () => {
      let rawAudioBuffer, wordBoundaries
      if (voiceProvider === 'azure') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
          door: { courseCode, intro: role === 'presentation', replacing: [audioRecord.s3_key, audioUuid], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
          subscriptionKey: process.env.AZURE_SPEECH_KEY,
          region: process.env.AZURE_SPEECH_REGION || 'westeurope',
          voiceName: voiceId,
          speed,
          regenerationAttempt: regenCount
        }))
      } else if (voiceProvider === 'elevenlabs') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
          door: { courseCode, intro: role === 'presentation', replacing: [audioRecord.s3_key, audioUuid], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
          apiKey: process.env.ELEVENLABS_API_KEY,
          voiceId: voiceId,
          speed
        }))
      } else if (voiceProvider === 'xai') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
          door: { courseCode, intro: role === 'presentation', replacing: [audioRecord.s3_key, audioUuid], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
          voiceId: voiceId,
          language: toBcp47(lang),
        }))
      } else if (voiceProvider === 'cartesia') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
          door: { courseCode, intro: role === 'presentation', replacing: [audioRecord.s3_key, audioUuid], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
          apiKey: process.env.CARTESIA_API_KEY,
          voiceId: voiceId,
          locale: ttsLocaleForRole(course, role, lang),
          speed
        }))
      } else {
        throw new Error(`Unknown TTS provider: ${voiceProvider}`)
      }

      // 6. Master audio
      const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceId))
      return { buffer, durationMs, wordBoundaries }
    }

    // ── RENDER ONCE, SAMPLE FOR THE REPORT ─────────────────────────────────
    // renderChecked never vetoes and never re-renders (Tom, 2026-09-28: no
    // automatic STT check may veto TTS audio). The course's reducing sample
    // decides whether Whisper listens, and only what it heard is recorded.
    const gated = await veracity.renderChecked({
      render: renderAndMaster,
      expectedText: textForTTS,
      language: lang,
      logger,
      meta: { courseCode, role, voiceId, audio_uuid: audioUuid, originalText: text },
    })
    if (!gated.published) {
      throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
    }
    const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

    // 7. Upload to S3
    const newAudioId = uuidv4().toUpperCase()
    const newS3Key = `mastered/${newAudioId}.mp3`

    await s3.send(new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: newS3Key,
      Body: masteredBuffer,
      ContentType: 'audio/mpeg',
      CacheControl: AUDIO_CACHE_CONTROL,
    }))

    // 8. Update course_audio record — VERSIONED, so the learner ref moves.
    // This route replaces the bytes under an existing row id. Writing s3_key
    // without bumping audio_revision leaves the learner-facing ref <uuid>.vN
    // unchanged, and a device that already played the clip keeps the old audio
    // behind `immutable` forever. swapClipInPlace bumps the revision and writes
    // the rollback ledger, exactly as reuseRenderClip below already does.
    const swap = await swapClipInPlace({
      supabase,
      audioId: audioUuid,
      newS3Key,
      durationMs,
      patch: {
        voice_id: storedVoiceId,
        origin: 'tts',
        word_boundaries: wordBoundaries || null,
        // The gate's verdict travels WITH the clip, as it does on the bulk path.
        ...veracity.verdictColumns(gated.verdict, {
          checker: 'phase8-regenerate-single',
          attempts: gated.attempts,
        }),
      },
      source: 'phase8-regenerate-single',
      acceptedBy: 'phase8 /regenerate-single',
      reason: 'operator regenerated a single clip',
      logger,
    })

    // 9. Update or create audio_flags with incremented regen_count
    if (flagRecord) {
      // Flag exists — just bump regen_count
      const { error: flagError } = await supabase
        .from('audio_flags')
        .update({ regen_count: regenCount + 1 })
        .eq('audio_uuid', audioUuid)
        .eq('course_code', courseCode)
      if (flagError) logger.warn(`Failed to update regen_count: ${flagError.message}`)
    } else {
      // No flag yet — create one
      const { error: flagError } = await supabase
        .from('audio_flags')
        .insert({
          audio_uuid: audioUuid,
          course_code: courseCode,
          status: 'flagged',
          regen_count: 1,
          reason: 'Inline regeneration',
          flagged_by: 'dashboard_user',
          created_at: new Date().toISOString()
        })
      if (flagError) logger.warn(`Failed to create audio flag: ${flagError.message}`)
    }

    logger.info(`[Regen Single] Done: "${text.substring(0, 30)}..." → ${newS3Key} (${durationMs}ms)`)

    res.json({
      success: true,
      audioUuid,
      newS3Key,
      durationMs,
      // The learner ref is <audioUuid>.v<revision>; without this moving, a
      // returning learner never re-fetches. Surfaced so a caller can prove it.
      revision: swap.revision,
      previousRevision: swap.previousRevision,
      regenCount: regenCount + 1
    })

  } catch (error) {
    logger.error('Regenerate single error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST REGENERATE-PRESENTATION - Surgical per-LEGO presentation edit + regen
// =============================================================================
// Single-LEGO scope of /regenerate-presentations. Edits the AUTHORITATIVE text
// store for intro audio (course_audio.text, role='presentation') for ONE lego_id,
// then regenerates JUST that row's TTS. No-op for every other row.
//
// Authority note: course-wide regen sources presentation text from the DB
// (course_legos + template) and writes it to course_audio.text — which the TTS
// step (/generate, /regenerate-role, /regenerate-single) reads verbatim. The S3
// introductions.json written by api/courses/.../introductions/[legoId].js is a
// SEPARATE store that the audio path never reads. So course_audio.text is
// authoritative here, and we follow the same recipe as the bulk path: whole
// presentation line → known-language presentation voice → master → S3 → row.
//
// Body: { text? }  — if provided, becomes the new presentation text (forces regen
//                    even if other content unchanged). If omitted, regenerates the
//                    existing row's text as-is (or computes default text if the row
//                    must be created).
// Returns: { success, lego_id, audio_id, duration_ms }
// =============================================================================
app.post('/regenerate-presentation/:courseCode/:legoId', async (req, res) => {
  const { courseCode, legoId } = req.params
  const { text: providedText } = req.body || {}

  try {
    // 1. Load course + voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      // voice_pool_key/dialect/known_dialect are the columns the cast key and the
      // TTS steer are computed from (services/shared/cast-language-key.cjs). A
      // narrow select made both silently degrade to the base language.
      .select('course_code, voice_config, known_lang, target_lang, voice_pool_key, dialect, known_dialect')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: `Course not found: ${courseCode}` })
    }

    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29) — the
    // same line its sibling /regenerate-lego has carried since that ruling.
    // This handler renders audio, so it reads the RESOLVED config rather than
    // whatever was frozen into courses.voice_config when the course was built.
    //
    // READ THIS BEFORE ASSUMING IT UNBLOCKS A PRESENTATION RENDER — IT DOES
    // NOT, TODAY. `presentation` is in EXCLUDED_ROLES in
    // services/shared/language-voice-cast.cjs ("the course's own presenter, not
    // a specimen of the language it teaches"), so resolveVoiceConfig returns the
    // presentation block untouched. On an xAI-era course that means the stored
    // voice is still a retired provider and the render is still refused:
    //   deu_for_eng/presentation asks for "gfzdpspr5fdp" (xai) →
    //   "[provider-policy] the configured voice ... cannot be carried onto
    //    azure ... Re-cast this role's voice in voice_config."
    // Found 2026-09-21 adding LEGO S0001L06 to deu_for_eng: the new LEGO could
    // not be given a presentation clip at all. It is NOT silent — the player
    // resolves an intro prompt as `presentation_id || known_id`
    // (packages/player-vue/src/providers/backendCyclesToRounds.ts) — but the
    // learner hears the bare known text instead of the narration.
    //
    // The two ways out are both somebody's decision, not this route's: re-cast
    // THIS course's presentation voice in courses.voice_config (the course
    // builder's call per course), or move `presentation` into CAST_ROLES, which
    // that module's own header says is "a DEFAULT chosen 2026-08-29, not a
    // ruling from Tom: one word from him moves it". The cast table already
    // names the English narrator of record (eng / slot=presentation / rank 0 =
    // Tom's Cartesia clone), so the answer exists; nothing is allowed to reach
    // for it yet.
    //
    // So this line is alignment, not a fix: it makes the route honour the cast
    // the moment the cast has anything to say about presentation, and with no
    // rows in voice_language_roles it returns the very same object, byte for
    // byte, changing nothing about this path.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    const knownLang = canonicalLanguage(course.known_lang)
    const voiceConfig = course.voice_config || {}
    const voiceSettings = voiceConfig.voices?.presentation || {}
    const voiceId = voiceSettings.voiceId || voiceConfig.presentation
    if (isKnownSideRenderRouteOnly({ courseCode, role: 'presentation' })) return res.status(409).json({ error: `${courseCode}: use /api/audio/render, which checks the line for Welsh (cs #855)`, code: 'HUMAN_VOICE_COURSE' })
    const voiceProvider = decideProvider({ ...voiceSettings, voiceId }, { courseCode, role: 'presentation', language: knownLang })
    const speed = courseVoiceConfig.renderSpeedFor(voiceConfig, 'presentation') // 1.0 on app-played speed (course-voice-config.cjs)

    if (!voiceId) {
      return res.status(400).json({ error: 'No voice configured for role: presentation' })
    }
    // Raw voiceId goes to the provider below; storedVoiceId is the identity.
    let storedVoiceId
    try {
      storedVoiceId = canonicalClipVoiceId(voiceId, voiceSettings.provider)
    } catch (identityErr) {
      return res.status(400).json({ error: `presentation voice: ${identityErr.message}` })
    }

    // 2. Parse lego_id → seed_number + lego_index (e.g. "S0001L03")
    const legoMatch = String(legoId).match(/S(\d+)L(\d+)/)
    if (!legoMatch) {
      return res.status(400).json({ error: `Invalid lego_id format: ${legoId}` })
    }
    const seedNumber = parseInt(legoMatch[1], 10)
    const legoIndex = parseInt(legoMatch[2], 10)

    // 3. Find the existing presentation row for THIS lego (the only row we touch).
    //    A LEGO can carry several rows (make-before-break leaves the superseded
    //    clip beside its replacement; a pending text row can sit beside both).
    //    .maybeSingle() over those errored and the route then INSERTED a fourth
    //    — which is how S0083L01 grew three rows. Prefer the row that already
    //    carries the words we are about to speak, else the newest rendered one.
    const { data: existingRows } = await supabase
      .from('course_audio')
      .select('id, text, s3_key, origin, voice_id, created_at')
      .eq('course_code', courseCode)
      .eq('role', 'presentation')
      .eq('lego_id', legoId)

    // HUMAN-AUTHORED LINE (Kai, 2026-09-21, job #506): its words come from the
    // mark, never from a stale row and never from the template. A caller that
    // supplies different words is editing the line: the mark is RETAINED and
    // updated with the new words (who, when, why), before any row is written —
    // the DB trigger refuses the row write in the other order.
    const presentationMark = await humanAuthored.loadMark(supabase, courseCode, legoId)
    let humanAuthoredNote = null
    if (presentationMark) {
      const supplied = (typeof providedText === 'string' && providedText.trim()) ? providedText.trim() : null
      if (supplied && !humanAuthored.sameWords(supplied, presentationMark.text)) {
        const { data: legoRow } = await supabase.from('course_legos').select('known_text, target_text')
          .eq('course_code', courseCode).eq('seed_number', seedNumber).eq('lego_index', legoIndex).maybeSingle()
        await humanAuthored.recordWordingEdit(supabase, presentationMark, {
          text: supplied, by: req.body?.editedBy || req.get('x-agent-id') || req.get('x-service-name') || 'phase8 /regenerate-presentation caller',
          why: 'new wording supplied to /regenerate-presentation', lego: legoRow || null,
        })
        humanAuthoredNote = `human-authored line: wording edited and the mark retained (was: "${presentationMark.text}")`
      } else {
        humanAuthoredNote = 'human-authored line: wording kept from the mark, audio re-rendered'
      }
      logger.info(`[Regen Presentation] ${courseCode}/${legoId} ${humanAuthoredNote}`)
    }
    const wantedWords = presentationMark
      ? ((typeof providedText === 'string' && providedText.trim()) ? providedText.trim() : presentationMark.text)
      : ((typeof providedText === 'string' && providedText.trim()) ? providedText.trim() : null)
    const existingRow = (existingRows || []).find(r => wantedWords && humanAuthored.sameWords(r.text, wantedWords))
      || newestRenderedPresentation(existingRows || [])
      || (existingRows || [])[existingRows ? existingRows.length - 1 : 0]
      || null

    // PRECIOUS-AUDIO GUARD: human recordings are irreplaceable — never TTS over them.
    if (isHumanClip(existingRow)) {
      logger.warn(`[Regen Presentation] SKIP ${courseCode}/${legoId}: origin=human (precious) — refusing TTS overwrite`)
      return res.status(409).json({
        error: `The presentation for ${legoId} is a human recording (origin=human, precious). TTS regeneration is blocked for human audio.`,
        origin: 'human',
        lego_id: legoId
      })
    }

    // 4. Resolve the presentation text to speak.
    //    - explicit text wins (and is persisted as the new authoritative text)
    //    - else reuse the existing row's text
    //    - else compute a default the same way the bulk path does (short template)
    let presentationText = (typeof providedText === 'string' && providedText.trim())
      ? providedText.trim()
      : (presentationMark ? presentationMark.text : (existingRow?.text || null))

    if (!presentationText) {
      // No row and no text supplied — compute default from template + lego known_text.
      const { data: lego } = await supabase
        .from('course_legos')
        .select('known_text')
        .eq('course_code', courseCode)
        .eq('seed_number', seedNumber)
        .eq('lego_index', legoIndex)
        .maybeSingle()

      if (!lego) {
        return res.status(404).json({ error: `LEGO not found and no text provided: ${legoId}` })
      }

      // Short form (no "as in" context) — matches the bulk path's no-context branch.
      presentationText = await presentationAuthor.defaultIntroText(supabase, {
        knownLang,
        targetLang: course.target_lang,
        knownText: lego.known_text
      })
    }

    // THE SOFT GUARD (job #247·AH): new words over an intro that carried
    // hand-authored wording (an "as in" example, a free line, a soft mark) are
    // reported in the answer — old vs new, plus a suggestion — never refused.
    // A hard-marked line is the hard guard's business above.
    let introWarning = null
    if (!presentationMark) {
      try {
        const { data: legoNow } = await supabase.from('course_legos').select('known_text')
          .eq('course_code', courseCode).eq('seed_number', seedNumber).eq('lego_index', legoIndex).maybeSingle()
        const introCtx = await introAuthorship.loadIntroContext(supabase, course)
        ;[introWarning = null] = introAuthorship.warningsFor(introCtx, [{
          lego_id: legoId, oldText: existingRow?.text || null, newText: presentationText, knownText: legoNow?.known_text || '',
        }])
        if (introWarning) logger.warn(`[IntroSoftGuard] ${courseCode}: ${introWarning.message}`)
      } catch (guardErr) {
        logger.warn(`[IntroSoftGuard] ${courseCode}/${legoId}: could not check the old wording (${guardErr.message}) — carrying on`)
      }
    }

    // ── A-137 REUSE ────────────────────────────────────────────────────────
    // Presentation lines NAME the target language ("The Romanian for: …"), so a
    // sibling match can only ever come from another course teaching the same
    // language — exact-text matching is what makes that safe, and it is why the
    // measured share rate for this role is the lowest in the estate (0.9%). Low
    // is not zero, and the query costs one round trip.
    //
    // Cache miss vs repair, as everywhere else: reuse applies when the row does
    // not exist, when the text has changed, or when the voice has changed. Ask
    // to regenerate the SAME text in the SAME voice and you get a real render,
    // because you are asking for different bytes.
    const reuseOpts = reuseOptsFromRequest(req)
    const isCacheMiss = !existingRow ||
      existingRow.text !== presentationText ||
      !sameVoice(storedVoiceId, existingRow.voice_id)

    let audioRowId = null
    let newS3Key = null
    let durationMs = null

    if (reuseOpts.enabled && isCacheMiss) {
      const reused = await reuseSiblingIntoCourse({
        courseCode, text: presentationText, language: knownLang, role: 'presentation',
        voiceId: storedVoiceId, legoId,
        updateRowId: existingRow?.id || null,
        excludeS3Keys: [existingRow?.s3_key],
        opts: reuseOpts, label: 'Regen Presentation',
        extraColumns: {
          text: presentationText,
          text_normalized: normalizeForAudio(presentationText),
          language: knownLang,
          lego_id: legoId,
        },
      })
      if (reused) {
        audioRowId = reused.audioId
        newS3Key = reused.s3Key
        durationMs = reused.durationMs
      }
    }

    // Reuse did not answer it — render. (Block kept at its original indentation
    // so the diff shows the guard and nothing else.)
    if (!audioRowId) {
    // 5. Generate TTS for the single presentation line (whole line → known voice).
    logger.info(`[Regen Presentation] ${courseCode}/${legoId} voice=${voiceId} "${presentationText.substring(0, 50)}..."`)

    // One attempt: TTS AND master, as a closure — the veracity gate below
    // re-runs it on a failed check, and a re-render has to be a REAL re-render
    // rather than a re-master of the same defective bytes.
    const renderAndMaster = async () => {
      let rawAudioBuffer, wordBoundaries
      if (voiceProvider === 'azure') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(presentationText, 'azure', {
          door: { courseCode, intro: true, voiceBound: true, replacing: [existingRow?.s3_key], individual: true },
          subscriptionKey: process.env.AZURE_SPEECH_KEY,
          region: process.env.AZURE_SPEECH_REGION || 'westeurope',
          voiceName: voiceId,
          speed
        }))
      } else if (voiceProvider === 'elevenlabs') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(presentationText, 'elevenlabs', {
          door: { courseCode, intro: true, voiceBound: true, replacing: [existingRow?.s3_key], individual: true },
          apiKey: process.env.ELEVENLABS_API_KEY,
          voiceId: voiceId,
          speed
        }))
      } else if (voiceProvider === 'xai') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(presentationText, 'xai', {
          door: { courseCode, intro: true, voiceBound: true, replacing: [existingRow?.s3_key], individual: true },
          voiceId: voiceId,
          language: toBcp47(knownLang)
        }))
      } else if (voiceProvider === 'cartesia') {
        ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(presentationText, 'cartesia', {
          door: { courseCode, intro: true, voiceBound: true, replacing: [existingRow?.s3_key], individual: true },
          apiKey: process.env.CARTESIA_API_KEY,
          voiceId: voiceId,
          locale: toBcp47(knownLang),
          speed
        }))
      } else {
        throw new Error(`Unknown TTS provider: ${voiceProvider}`)
      }

      // 6. Master audio (−16 LUFS, duration)
      const { buffer, durationMs } = await masterAudio(rawAudioBuffer, presentationText, await voiceConfigService.masteringOptsFor(voiceId))
      return { buffer, durationMs, wordBoundaries }
    }

    // ── RENDER ONCE, SAMPLE FOR THE REPORT ─────────────────────────────────
    // renderChecked never vetoes and never re-renders (Tom, 2026-09-28: no
    // automatic STT check may veto TTS audio). The course's reducing sample
    // decides whether Whisper listens, and only what it heard is recorded.
    const gated = await veracity.renderChecked({
      render: renderAndMaster,
      expectedText: presentationText,
      language: knownLang,
      logger,
      meta: { courseCode, role: 'presentation', voiceId, lego_id: legoId, originalText: presentationText },
    })
    if (!gated.published) {
      throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
    }
    const { buffer: masteredBuffer, durationMs: gatedDurationMs, wordBoundaries } = gated
    durationMs = gatedDurationMs

    // 7. Upload mastered audio to S3 (fresh UUID, UPPERCASE to match convention)
    const newAudioId = uuidv4().toUpperCase()
    newS3Key = `mastered/${newAudioId}.mp3`
    await s3.send(new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: newS3Key,
      Body: masteredBuffer,
      ContentType: 'audio/mpeg',
      CacheControl: AUDIO_CACHE_CONTROL,
    }))

    // 8. Update the existing row in place, or insert a new one for this lego.
    //    Either way: exactly one course_audio row is written.
    if (existingRow) {
      // The row survives and its bytes change — so the learner ref must move,
      // or every device that already played this intro keeps the old one.
      // Unlike the other five, this route legitimately rewrites the row's TEXT
      // (it is the authoritative presentation-text store), so text and its
      // dependents are written here rather than through the swap helper, which
      // refuses to touch them.
      const { error: textError } = await supabase
        .from('course_audio')
        .update({
          text: presentationText,
          text_normalized: normalizeForAudio(presentationText),
          language: knownLang,
        })
        .eq('id', existingRow.id)
      if (textError) throw textError

      await swapClipInPlace({
        supabase,
        audioId: existingRow.id,
        newS3Key,
        durationMs,
        patch: {
          voice_id: storedVoiceId,
          origin: 'tts',
          word_boundaries: wordBoundaries || null,
          // The gate's verdict travels WITH the clip, as it does on the bulk path.
          ...veracity.verdictColumns(gated.verdict, {
            checker: 'phase8-regenerate-presentation',
            attempts: gated.attempts,
          }),
        },
        source: 'phase8-regenerate-presentation',
        acceptedBy: 'phase8 /regenerate-presentation',
        reason: 'per-LEGO presentation regeneration',
        logger,
      })
      audioRowId = existingRow.id
    } else {
      const { data: inserted, error: insertError } = await supabase
        .from('course_audio')
        .insert({
          course_code: courseCode,
          text: presentationText,
          text_normalized: normalizeForAudio(presentationText),
          language: knownLang,
          role: 'presentation',
          voice_id: storedVoiceId,
          origin: 'tts',
          s3_key: newS3Key,
          duration_ms: durationMs,
          lego_id: legoId,
          word_boundaries: wordBoundaries || null,
          // The gate's verdict travels WITH the clip, as it does on the bulk path.
          ...veracity.verdictColumns(gated.verdict, {
            checker: 'phase8-regenerate-presentation',
            attempts: gated.attempts,
          }),
        })
        .select('id')
        .single()
      if (insertError) throw insertError
      audioRowId = inserted.id
    }
    }

    // 9. Bind presentation_audio_id on course_legos + lego_introductions (same as
    //    the bulk path) so the learning app resolves the fresh clip for this lego.
    await supabase
      .from('course_legos')
      .update({ presentation_audio_id: audioRowId })
      .eq('course_code', courseCode)
      .eq('seed_number', seedNumber)
      .eq('lego_index', legoIndex)

    const { error: introError } = await supabase
      .from('lego_introductions')
      .upsert({
        course_code: courseCode,
        lego_id: legoId,
        presentation_audio_id: audioRowId,
        audio_uuid: audioRowId
      }, { onConflict: 'course_code,lego_id', ignoreDuplicates: false })
    if (introError) logger.warn(`Could not upsert lego_introductions for ${legoId}: ${introError.message}`)

    // 10. Bust production-api stats cache + bump course version (matches bulk path)
    try {
      await fetch(`http://localhost:3470/api/production/${courseCode}/audio-stats?fresh=1`, {
        headers: {}
      })
    } catch (e) { /* production-api may not be running */ }
    await bumpCourseVersion(supabase, courseCode, 'patch')

    logger.info(`[Regen Presentation] Done: ${legoId} → ${newS3Key} (${durationMs}ms), audio_id=${audioRowId}`)

    res.json({
      success: true,
      lego_id: legoId,
      audio_id: audioRowId,
      duration_ms: durationMs,
      text: presentationText,
      created: !existingRow,
      ...(humanAuthoredNote ? { humanAuthored: humanAuthoredNote } : {}),
      ...(introWarning ? { introWarning } : {})
    })

  } catch (error) {
    logger.error('Regenerate presentation error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST REGENERATE-PHRASE - Surgical per-PHRASE text edit + audio regen (auto-approve)
// =============================================================================
// Clones /regenerate-presentation's recipe but targets a course_practice_phrases
// row (component_practice / build / use phrases) instead of presentation intros.
//
// THE LOAD-BEARING TRAP this endpoint exists to avoid:
//   /regenerate-single RE-READS course_audio.text and re-TTSes the OLD text, so it
//   CANNOT be used after a TEXT edit (stale audio under new text = audio/text desync).
//   This endpoint takes the NEW text, TTSes IT, persists course_audio.text +
//   text_normalized = the NEW text, mints a FRESH uuid + S3 key, and rebinds the
//   phrase pointer. No accept step (PODs auto-approve model). Old S3 never deleted.
//
// Roles map to course_practice_phrases columns + voice_config.voices:
//   'known'   → known_text   → known_audio_id    → voices.known   (known_lang)
//   'target1' → target_text  → target1_audio_id  → voices.target1 (target_lang)
//   'target2' → target_text  → target2_audio_id  → voices.target2 (target_lang)
// (target1 & target2 are two voices of the SAME target text.)
//
// Body: { known_text?, target_text?, roles: ['known'|'target1'|'target2', ...] }
//   - Persists known_text/target_text to course_practice_phrases IF passed (so DB
//     text + audio text agree). Idempotent: the UI may also PATCH text separately;
//     we only write text columns that were passed AND actually differ, then rebind.
//   - Regenerates ONLY the requested roles. Untouched roles keep their existing id.
// Returns: { known_audio_id, target1_audio_id, target2_audio_id,
//            durations: { known?, target1?, target2? } }
// =============================================================================

app.post('/regenerate-phrase/:courseCode/:phraseId', async (req, res) => {
  const { courseCode, phraseId } = req.params
  const { known_text: knownText, target_text: targetText, roles } = req.body || {}

  try {
    // 0. Validate roles
    const VALID_ROLES = ['known', 'target1', 'target2']
    const requestedRoles = Array.isArray(roles) ? [...new Set(roles)] : []
    if (requestedRoles.length === 0 || requestedRoles.some(r => !VALID_ROLES.includes(r))) {
      return res.status(400).json({
        error: `roles must be a non-empty subset of ${JSON.stringify(VALID_ROLES)}`
      })
    }

    // 1. Load course + voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      // voice_pool_key/dialect/known_dialect are the columns the cast key and the
      // TTS steer are computed from (services/shared/cast-language-key.cjs). A
      // narrow select made both silently degrade to the base language.
      .select('course_code, voice_config, known_lang, target_lang, voice_pool_key, dialect, known_dialect')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: `Course not found: ${courseCode}` })
    }
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // This handler renders phrase audio, so it must use the cast voice.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    const knownLang = canonicalLanguage(course.known_lang)
    const targetLang = canonicalLanguage(course.target_lang)
    const voiceConfig = course.voice_config || {}
    const voices = voiceConfig.voices || voiceConfig  // support nested + flat

    // 2. Load the phrase row (PK = id, the deterministic text id e.g. fra_for_eng:S0042L03U05)
    const { data: phrase, error: phraseError } = await supabase
      .from('course_practice_phrases')
      .select('id, course_code, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id, seed_number, lego_index, lego_id, phrase_role')
      .eq('id', phraseId)
      .eq('course_code', courseCode)
      .maybeSingle()

    if (phraseError) throw phraseError
    if (!phrase) {
      return res.status(404).json({ error: `Phrase not found: ${phraseId} in ${courseCode}` })
    }

    // 3. Persist edited text FIRST (only columns passed AND actually changed).
    //    Order matters: the course_practice_phrases trigger nulls the matching
    //    *_audio_id when text changes — so we let that fire here, then rebind the
    //    fresh uuid in step 6. Idempotent: a no-op (same text) writes nothing, so
    //    a prior UI PATCH of the same text won't re-null our binding.
    const textPatch = {}
    if (typeof knownText === 'string' && knownText !== phrase.known_text) {
      textPatch.known_text = knownText
    }
    if (typeof targetText === 'string' && targetText !== phrase.target_text) {
      textPatch.target_text = targetText
    }
    if (Object.keys(textPatch).length > 0) {
      const { error: textErr } = await supabase
        .from('course_practice_phrases')
        .update(textPatch)
        .eq('id', phraseId)
        .eq('course_code', courseCode)
      if (textErr) throw textErr
    }

    // Authoritative text to speak per role (explicit body wins, else current row).
    const effectiveKnown = (typeof knownText === 'string') ? knownText : phrase.known_text
    const effectiveTarget = (typeof targetText === 'string') ? targetText : phrase.target_text

    // 3b. The phrase's female/male reading must exist BEFORE the render looks for it:
    //     course_gender_expansions is keyed by the text, so an edited (or new) phrase
    //     has no row until this writes one. An existing row — a hand fix included —
    //     is never touched (gender-haiku-service.ensureExpansionForText). A failure
    //     here never blocks the render: it speaks the plain text as it always did.
    if (requestedRoles.some(r => r !== 'known')) {
      try {
        const ensured = await genderHaikuService.ensureExpansionForText(courseCode, effectiveTarget, supabase)
        if (ensured.status === 'written' || ensured.status === 'llm-failed') logger.info(`[Regen Phrase] gender expansion for ${phraseId}: ${ensured.status}`)
        _gmapMemo = { courseCode: null, at: 0, map: null }   // a row may have been written by another process (the edit PATCH); read fresh
      } catch (e) {
        logger.warn(`[Regen Phrase] gender expansion refresh failed for ${phraseId}: ${e.message}`)
      }
    }

    // 4. Regenerate each requested role. Reuses the EXACT recipe of the bulk role
    //    path: gender expansion (target only) → provider TTS → master → S3 → mint
    //    course_audio row with NEW text → rebind phrase pointer.
    const PHRASE_AUDIO_COLUMN = { known: 'known_audio_id', target1: 'target1_audio_id', target2: 'target2_audio_id' }

    // Start with the existing ids so untouched roles round-trip unchanged.
    const result = {
      known_audio_id: phrase.known_audio_id || null,
      target1_audio_id: phrase.target1_audio_id || null,
      target2_audio_id: phrase.target2_audio_id || null,
      durations: {}
    }
    const skippedHumanRoles = []
    const reuseOpts = reuseOptsFromRequest(req)
    const reuseCounters = newReuseCounters()

    for (const role of requestedRoles) {
      const isKnown = role === 'known'
      const text = isKnown ? effectiveKnown : effectiveTarget
      const language = isKnown ? knownLang : targetLang

      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({
          error: `No text available for role "${role}" (need ${isKnown ? 'known_text' : 'target_text'})`
        })
      }

      // Resolve voice for this role (voiceId / provider / speed).
      // course_audio.voice_id is stored PREFIXED — `${provider}_${voiceName}` — because
      // that is what the bulk path's getVoiceForRole writes and what the unique key
      // (course, text_normalized, language, role, voice_id) is keyed on. Writing the
      // bare name here mints a row no link/dedup pass can match to its siblings.
      // Config may hold either form, so normalise both ways: prefixed for storage,
      // bare for TTS dispatch.
      // Gendered known languages: a known line's voice follows its text when the
      // course has byGender voices (services/shared/known-voice-gender.cjs);
      // otherwise the role entry, exactly as before.
      const genderedKnown = isKnown ? knownVoiceEntryForClip(await knownGenderContextFor(courseCode, voices), { role, text }) : null
      const voiceSettings = (genderedKnown && genderedKnown.voice) || voices?.[role] || {}
      const rawVoice = voiceSettings.voiceId || (typeof voices?.[role] === 'string' ? voices[role] : null)
      if (!rawVoice) {
        return res.status(400).json({ error: `No voice configured for role: ${role}` })
      }
      // The hand-rolled version of this took `rawVoice.split('_')[0]` as the
      // provider, which turns an unprefixed name into its own provider. One
      // canonicaliser now decides the stored spelling and the dispatch pair
      // reads back out of it.
      let voiceId
      try {
        voiceId = canonicalClipVoiceId(rawVoice, voiceSettings.provider)
      } catch (identityErr) {
        return res.status(400).json({ error: `voice for role ${role}: ${identityErr.message}` })
      }
      const voiceProvider = voiceId.slice(0, voiceId.indexOf('_'))
      const voiceName = voiceId.slice(voiceProvider.length + 1)
      const speed = courseVoiceConfig.renderSpeedFor(voiceConfig, role) // 1.0 on app-played speed (course-voice-config.cjs)

      const column = PHRASE_AUDIO_COLUMN[role]

      // Flagging a role in the edit modal is an EXPLICIT request to regenerate
      // (e.g. apply a changed voice config, or replace a bad take), so we ALWAYS
      // render fresh TTS for every requested role — no dedup reuse-skip. The
      // unique-key collision (reverting to prior text, double-regen of identical
      // text, etc.) is handled by the upsert-on-conflict at the write below, which
      // UPDATES the existing row's s3_key/duration/text in place rather than 500ing.
      const textNormalized = normalizeForAudio(text)

      // PRECIOUS-AUDIO GUARD: if a human recording occupies this exact audio key,
      // the upsert below would flip it back to TTS. Keep the human take — rebind
      // the phrase pointer to it and skip TTS for this role.
      const guardedHuman = await humanRowAtAudioKey(courseCode, textNormalized, language, role, voiceId)
      if (guardedHuman) {
        const { error: humanBindError } = await supabase
          .from('course_practice_phrases')
          .update({ [column]: guardedHuman.id })
          .eq('id', phraseId)
          .eq('course_code', courseCode)
        if (humanBindError) throw humanBindError
        result[column] = guardedHuman.id
        skippedHumanRoles.push(role)
        logger.info(`[Regen Phrase] SKIP ${phraseId} ${role}: human recording ${guardedHuman.id} holds this key — phrase rebound to the human take`)
        continue
      }

      if (isKnownSideRenderRouteOnly({ courseCode, role })) return res.status(409).json({ error: `${courseCode} ${role}: use /api/audio/render, which checks the line for Welsh (cs #855)`, code: 'HUMAN_VOICE_COURSE' })

      // ── A-137 CROSS-COURSE REUSE ──────────────────────────────────────────
      // The paragraph above is about OWN-course dedup and still holds: a flagged
      // role is an explicit regeneration request and must not be answered by the
      // row already sitting under it. Cross-course reuse is a different question
      // — "has any other course already paid to say this exact new text in this
      // exact voice?" — and it is only asked when the TEXT ACTUALLY CHANGED,
      // which is what this endpoint exists for. Regenerate unchanged text and
      // you are asking for different bytes, so you get a render.
      const previousText = isKnown ? phrase.known_text : phrase.target_text
      if (reuseOpts.enabled && text !== previousText) {
        const reused = await reuseSiblingIntoCourse({
          courseCode, text, language, role, voiceId,
          legoId: phrase.lego_id || null,
          counters: reuseCounters, opts: reuseOpts, label: 'Regen Phrase',
          lookupOpts: PHRASE_REUSE_LOOKUP,
        })
        if (reused) {
          const { error: reuseBindError } = await supabase
            .from('course_practice_phrases')
            .update({ [column]: reused.audioId })
            .eq('id', phraseId)
            .eq('course_code', courseCode)
          if (reuseBindError) throw reuseBindError
          result[column] = reused.audioId
          result.durations[role] = reused.durationMs
          continue
        }
      }

      // Gender expansion (target1/target2 only) — Haiku first, marker regex fallback.
      let textForTTS = text
      // Stored expansion, same as the bulk render. Was expandGender() — a function
      // that does not exist, so this branch always threw and the clip came back in
      // the wrong reading with only a warning. Fixed 2026-09-03.
      if (role === 'target1' || role === 'target2') {
        try {
          const gmap = await loadGenderMapMemo(courseCode, supabase)
          const storedReading = genderHaikuService.storedGenderReading(gmap, text, language, role)
          if (storedReading) {
            textForTTS = storedReading
            logger.info(`Gender: "${text}" → "${textForTTS}" (${role})`)
          }
        } catch (e) {
          logger.warn(`Gender expansion lookup failed, using original text: ${e.message}`)
        }
      }
      if (textForTTS === text && (role === 'target1' || role === 'target2') && genderService.hasGenderMarker(text)) {
        const mr = genderService.analyzeAndExpand(text, language, role)
        if (mr.wasModified) {
          textForTTS = mr.expandedText
          logger.info(`Gender (marker): "${text}" → "${textForTTS}" (${role})`)
        }
      }

      // TTS generate (same provider branches as the bulk path).
      logger.info(`[Regen Phrase] ${courseCode}/${phraseId} role=${role} voice=${voiceId} "${textForTTS.substring(0, 40)}..."`)
      // One attempt: TTS AND master, as a closure — the veracity gate below
      // re-runs it on a failed check, and a re-render has to be a REAL re-render
      // rather than a re-master of the same defective bytes.
      const renderAndMaster = async () => {
        let rawAudioBuffer, wordBoundaries
        if (voiceProvider === 'azure') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
            door: phraseRenderDoor({ courseCode, role, replacing: [phrase[column]], individual: true }),
            subscriptionKey: process.env.AZURE_SPEECH_KEY,
            region: process.env.AZURE_SPEECH_REGION || 'westeurope',
            voiceName,
            speed
          }))
        } else if (voiceProvider === 'elevenlabs') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
            door: phraseRenderDoor({ courseCode, role, replacing: [phrase[column]], individual: true }),
            apiKey: process.env.ELEVENLABS_API_KEY,
            voiceId: voiceName,
            speed
          }))
        } else if (voiceProvider === 'xai') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
            door: phraseRenderDoor({ courseCode, role, replacing: [phrase[column]], individual: true }),
            voiceId: voiceName,
            language: toBcp47(language)
          }))
        } else if (voiceProvider === 'cartesia') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
            door: phraseRenderDoor({ courseCode, role, replacing: [phrase[column]], individual: true }),
            apiKey: process.env.CARTESIA_API_KEY,
            voiceId: voiceName,
            locale: ttsLocaleForRole(course, role, language),
            speed
          }))
        } else {
          throw new Error(`Unknown TTS provider: ${voiceProvider}`)
        }

        // Master audio (−16 LUFS, duration).
        const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceName))
        return { buffer, durationMs, wordBoundaries }
      }

      // ── RENDER ONCE, SAMPLE FOR THE REPORT ─────────────────────────────────
      // renderChecked never vetoes and never re-renders (Tom, 2026-09-28: no
      // automatic STT check may veto TTS audio). The course's reducing sample
      // decides whether Whisper listens, and only what it heard is recorded.
      const gated = await veracity.renderChecked({
        render: renderAndMaster,
        expectedText: textForTTS,
        language: language,
        logger,
        meta: { courseCode, role, voiceId: voiceName, phrase_id: phraseId, originalText: text },
      })
      if (!gated.published) {
        throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
      }
      const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

      // Upload mastered audio to S3 (fresh UUID, UPPERCASE per convention).
      const newAudioId = uuidv4().toUpperCase()
      const newS3Key = `mastered/${newAudioId}.mp3`
      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: newS3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))

      // Mint a course_audio row carrying the NEW text — or, when the text did
      // NOT change, swap the bytes under the row that already holds this key.
      //
      // Those are two different writes and the difference is the whole bug. A
      // changed text mints a fresh uuid, so the learner ref changes and every
      // cache misses correctly. UNCHANGED text collides on
      // unique_course_audio_per_voice and lands on the EXISTING row — same id,
      // same ref — so unless audio_revision moves, a learner who already played
      // it keeps the old bytes forever. The previous UPSERT could not tell the
      // two cases apart, so it silently did the second one unversioned.
      const verdictColumns = veracity.verdictColumns(gated.verdict, {
        checker: 'phase8-regenerate-phrase',
        attempts: gated.attempts,
      })
      const swapPatch = {
        voice_id: voiceId,
        origin: 'tts',
        word_boundaries: wordBoundaries || null,
        // The SAME authoritative new text the insert branch carries. The swap
        // branch is reached when the new text keys to the row that already
        // exists — a punctuation- or case-only edit — so without this the row
        // ends up holding the new audio under the old label. text_normalized is
        // deliberately absent: it is the identity key and this is the same clip.
        text,
        ...verdictColumns,
      }

      const { audioId: audioRowId } = await writeOrSwapClip({
        supabase,
        identity: {
          course_code: courseCode,
          text_normalized: textNormalized,
          language,
          role,
          voice_id: voiceId,
        },
        insertRow: {
          course_code: courseCode,
          text,                                   // authoritative NEW text
          text_normalized: textNormalized,
          language,
          role,
          voice_id: voiceId,
          origin: 'tts',
          s3_key: newS3Key,
          duration_ms: durationMs,
          word_boundaries: wordBoundaries || null,
          // The gate's verdict travels WITH the clip, as it does on the bulk path.
          ...verdictColumns,
        },
        swapPatch,
        newS3Key,
        durationMs,
        source: 'phase8-regenerate-phrase',
        acceptedBy: `phase8 /regenerate-phrase (${role})`,
        reason: 'phrase regeneration onto an existing clip key',
        logger,
      })

      // Rebind the phrase pointer to the fresh uuid (single-column update so the
      // text-change trigger can't fire here and re-null our binding).
      const { error: bindError } = await supabase
        .from('course_practice_phrases')
        .update({ [column]: audioRowId })
        .eq('id', phraseId)
        .eq('course_code', courseCode)
      if (bindError) throw bindError

      result[column] = audioRowId
      result.durations[role] = durationMs
      logger.info(`[Regen Phrase] Done: ${phraseId} ${role} → ${newS3Key} (${durationMs}ms), audio_id=${audioRowId}`)
    }

    // 5. Bust production-api stats cache + bump course version (matches bulk paths).
    try {
      await fetch(`http://localhost:3470/api/production/${courseCode}/audio-stats?fresh=1`, {
        headers: {}
      })
    } catch (e) { /* production-api may not be running */ }
    await bumpCourseVersion(supabase, courseCode, 'patch')

    // Additive field — only present when a human take was preserved.
    if (skippedHumanRoles.length > 0) result.skipped_human = skippedHumanRoles

    res.json(result)

  } catch (error) {
    logger.error('Regenerate phrase error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST REGENERATE-LEGO - Surgical per-LEGO AUDIO regen (text is LOCKED)
// =============================================================================
// Clones /regenerate-phrase's recipe against course_legos, with the "persist
// edited text" step DELETED ON PURPOSE.
//
// TOM'S RULING, 2026-08-07, verbatim:
//   "we must NOT allow people to edit the lego TEXT - we have done this before -
//    we just add the punctuation to the TTS job, not to the canonical LEGO text"
// Every BUILD phrase contains its LEGO's text, so editing course_legos.known_text
// / target_text would rightly cascade across the course. This endpoint NEVER
// writes those columns. If you are about to add that back: don't — you break the
// cascade guarantee this endpoint exists to hold.
//
// Why it exists: isolated short clips (single LEGO words, fragments like "ob",
// "mit dir") are read by the voice as if they were whole sentences. The
// tts_* overrides let a trailing "." / "," / "…" reach the VOICE ONLY, so the
// reading can be A/B'd by ear without touching course content.
//
// Roles map to course_legos columns + voice_config.voices:
//   'known'   → known_text   → known_audio_id    → voices.known   (known_lang)
//   'target1' → target_text  → target1_audio_id  → voices.target1 (target_lang)
//   'target2' → target_text  → target2_audio_id  → voices.target2 (target_lang)
// (target1 & target2 are two voices of the SAME target text.)
//
// Body: { roles: ['known'|'target1'|'target2', ...], tts_known_text?, tts_target_text? }
//   - tts_* is the SPOKEN text for that side; when absent/blank the LEGO's own
//     canonical text is spoken. This is the ONLY place the override may reach.
// Returns: { known_audio_id, target1_audio_id, target2_audio_id,
//            durations: { known?, target1?, target2? }, spoken: { ... } }
// =============================================================================

app.post('/regenerate-lego/:courseCode/:legoId', async (req, res) => {
  const { courseCode, legoId } = req.params
  const { roles, tts_known_text: ttsKnownText, tts_target_text: ttsTargetText } = req.body || {}

  try {
    // 0. Validate roles
    const VALID_ROLES = ['known', 'target1', 'target2']
    const requestedRoles = Array.isArray(roles) ? [...new Set(roles)] : []
    if (requestedRoles.length === 0 || requestedRoles.some(r => !VALID_ROLES.includes(r))) {
      return res.status(400).json({
        error: `roles must be a non-empty subset of ${JSON.stringify(VALID_ROLES)}`
      })
    }

    if (isHumanVoiceCourse(courseCode)) {
      logger.info(`[/regenerate-lego] SKIP ${courseCode}: human-voice-only course — no TTS (Tom's ruling 2026-07-25)`)
      return res.json({ skipped: true, reason: 'human-voice-only-course', courseCode })
    }

    // 1. Load course + voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      // voice_pool_key/dialect/known_dialect are the columns the cast key and the
      // TTS steer are computed from (services/shared/cast-language-key.cjs). A
      // narrow select made both silently degrade to the base language.
      .select('course_code, voice_config, known_lang, target_lang, voice_pool_key, dialect, known_dialect')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: `Course not found: ${courseCode}` })
    }
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // This handler renders LEGO audio, so it must use the cast voice.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })
    const knownLang = canonicalLanguage(course.known_lang)
    const targetLang = canonicalLanguage(course.target_lang)
    const voiceConfig = course.voice_config || {}
    const voices = voiceConfig.voices || voiceConfig  // support nested + flat

    // 2. Load the LEGO row (PK column is lego_id, e.g. fra_for_eng:S0042L03)
    const { data: lego, error: legoError } = await supabase
      .from('course_legos')
      .select('lego_id, course_code, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id')
      .eq('lego_id', legoId)
      .eq('course_code', courseCode)
      .maybeSingle()

    if (legoError) throw legoError
    if (!lego) {
      return res.status(404).json({ error: `LEGO not found: ${legoId} in ${courseCode}` })
    }

    // 3. (deliberately absent) NO text persistence — see the ruling above.

    // Spoken text per side: explicit non-blank override wins, else canonical.
    const spokenKnown = (typeof ttsKnownText === 'string' && ttsKnownText.trim())
      ? ttsKnownText : lego.known_text
    const spokenTarget = (typeof ttsTargetText === 'string' && ttsTargetText.trim())
      ? ttsTargetText : lego.target_text

    const LEGO_AUDIO_COLUMN = { known: 'known_audio_id', target1: 'target1_audio_id', target2: 'target2_audio_id' }

    const result = {
      lego_id: legoId,
      known_audio_id: lego.known_audio_id || null,
      target1_audio_id: lego.target1_audio_id || null,
      target2_audio_id: lego.target2_audio_id || null,
      durations: {},
      spoken: {}
    }
    const skippedHumanRoles = []
    const reuseOpts = reuseOptsFromRequest(req)
    const reuseCounters = newReuseCounters()

    for (const role of requestedRoles) {
      const isKnown = role === 'known'
      const text = isKnown ? spokenKnown : spokenTarget
      const language = isKnown ? knownLang : targetLang

      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({
          error: `No text available for role "${role}" (LEGO has no ${isKnown ? 'known_text' : 'target_text'})`
        })
      }

      // PRECIOUS-AUDIO GUARD (currently-bound clip): a human recording is
      // irreplaceable — refuse rather than rebind away from / TTS over it.
      const boundId = lego[LEGO_AUDIO_COLUMN[role]]
      let boundAudio = null
      if (boundId) {
        ;({ data: boundAudio } = await supabase
          .from('course_audio')
          .select('id, origin, text, voice_id, s3_key')
          .eq('id', boundId)
          .maybeSingle())
        if (isHumanClip(boundAudio)) {
          logger.warn(`[Regen Lego] REFUSE ${courseCode}/${legoId} ${role}: bound clip ${boundId} origin=human (precious)`)
          return res.status(409).json({
            error: `The ${role} clip for ${legoId} is a human recording (origin=human, precious). TTS regeneration is blocked for human audio.`,
            origin: 'human',
            lego_id: legoId,
            role
          })
        }
      }

      // Resolve voice for this role (voiceId / provider / speed) — same
      // canonicalisation as /regenerate-phrase, so the stored voice_id matches
      // what every link/dedup pass expects.
      // Gendered known languages: a known line's voice follows its text when the
      // course has byGender voices (services/shared/known-voice-gender.cjs);
      // otherwise the role entry, exactly as before.
      const genderedKnown = isKnown ? knownVoiceEntryForClip(await knownGenderContextFor(courseCode, voices), { role, text }) : null
      const voiceSettings = (genderedKnown && genderedKnown.voice) || voices?.[role] || {}
      const rawVoice = voiceSettings.voiceId || (typeof voices?.[role] === 'string' ? voices[role] : null)
      if (!rawVoice) {
        return res.status(400).json({ error: `No voice configured for role: ${role}` })
      }
      let voiceId
      try {
        voiceId = canonicalClipVoiceId(rawVoice, voiceSettings.provider)
      } catch (identityErr) {
        return res.status(400).json({ error: `voice for role ${role}: ${identityErr.message}` })
      }
      const voiceProvider = voiceId.slice(0, voiceId.indexOf('_'))
      const voiceName = voiceId.slice(voiceProvider.length + 1)
      const speed = courseVoiceConfig.renderSpeedFor(voiceConfig, role) // 1.0 on app-played speed (course-voice-config.cjs)

      const column = LEGO_AUDIO_COLUMN[role]
      const textNormalized = normalizeForAudio(text)

      // PRECIOUS-AUDIO GUARD (target key): if a human recording already occupies
      // the key we are about to upsert, keep it — rebind and skip TTS.
      const guardedHuman = await humanRowAtAudioKey(courseCode, textNormalized, language, role, voiceId)
      if (guardedHuman) {
        const { error: humanBindError } = await supabase
          .from('course_legos')
          .update({ [column]: guardedHuman.id })
          .eq('lego_id', legoId)
          .eq('course_code', courseCode)
        if (humanBindError) throw humanBindError
        result[column] = guardedHuman.id
        skippedHumanRoles.push(role)
        logger.info(`[Regen Lego] SKIP ${legoId} ${role}: human recording ${guardedHuman.id} holds this key — LEGO rebound to the human take`)
        continue
      }

      // ── A-137 CROSS-COURSE REUSE ──────────────────────────────────────────
      // Cache miss, not repair: the LEGO has no clip bound for this role, or the
      // clip it IS bound to says something else, or it is in a voice the course
      // no longer casts. Ask to redo the same words in the same voice and you
      // want different bytes, so you get a render.
      const isCacheMiss = !boundAudio ||
        boundAudio.text !== text ||
        !sameVoice(voiceId, boundAudio.voice_id)
      if (reuseOpts.enabled && isCacheMiss) {
        const reused = await reuseSiblingIntoCourse({
          courseCode, text, language, role, voiceId, legoId,
          excludeS3Keys: [boundAudio?.s3_key],
          counters: reuseCounters, opts: reuseOpts, label: 'Regen Lego',
        })
        if (reused) {
          const { error: reuseBindError } = await supabase
            .from('course_legos')
            .update({ [column]: reused.audioId })
            .eq('lego_id', legoId)
            .eq('course_code', courseCode)
          if (reuseBindError) throw reuseBindError
          result[column] = reused.audioId
          result.durations[role] = reused.durationMs
          result.spoken[role] = text
          continue
        }
      }

      // Gender expansion (target1/target2 only) — Haiku first, marker regex fallback.
      let textForTTS = text
      // Stored expansion, same as the bulk render. Was expandGender() — a function
      // that does not exist, so this branch always threw and the clip came back in
      // the wrong reading with only a warning. Fixed 2026-09-03.
      if (role === 'target1' || role === 'target2') {
        try {
          const gmap = await loadGenderMapMemo(courseCode, supabase)
          const storedReading = genderHaikuService.storedGenderReading(gmap, text, language, role)
          if (storedReading) {
            textForTTS = storedReading
            logger.info(`Gender: "${text}" → "${textForTTS}" (${role})`)
          }
        } catch (e) {
          logger.warn(`Gender expansion lookup failed, using original text: ${e.message}`)
        }
      }
      if (textForTTS === text && (role === 'target1' || role === 'target2') && genderService.hasGenderMarker(text)) {
        const mr = genderService.analyzeAndExpand(text, language, role)
        if (mr.wasModified) {
          textForTTS = mr.expandedText
          logger.info(`Gender (marker): "${text}" → "${textForTTS}" (${role})`)
        }
      }

      logger.info(`[Regen Lego] ${courseCode}/${legoId} role=${role} voice=${voiceId} "${textForTTS.substring(0, 40)}..."`)
      // One attempt: TTS AND master, as a closure — the veracity gate below
      // re-runs it on a failed check, and a re-render has to be a REAL re-render
      // rather than a re-master of the same defective bytes.
      const renderAndMaster = async () => {
        let rawAudioBuffer, wordBoundaries
        if (voiceProvider === 'azure') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
            door: { courseCode, intro: role === 'presentation', replacing: [boundAudio?.s3_key], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            subscriptionKey: process.env.AZURE_SPEECH_KEY,
            region: process.env.AZURE_SPEECH_REGION || 'westeurope',
            voiceName,
            speed
          }))
        } else if (voiceProvider === 'elevenlabs') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
            door: { courseCode, intro: role === 'presentation', replacing: [boundAudio?.s3_key], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            apiKey: process.env.ELEVENLABS_API_KEY,
            voiceId: voiceName,
            speed
          }))
        } else if (voiceProvider === 'xai') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
            door: { courseCode, intro: role === 'presentation', replacing: [boundAudio?.s3_key], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            voiceId: voiceName,
            language: toBcp47(language)
          }))
        } else if (voiceProvider === 'cartesia') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
            door: { courseCode, intro: role === 'presentation', replacing: [boundAudio?.s3_key], voiceBound: true, individual: true }, // an explicit regenerate asks for THIS voice's bytes — see phrase-render-door.cjs
            apiKey: process.env.CARTESIA_API_KEY,
            voiceId: voiceName,
            locale: ttsLocaleForRole(course, role, language),
            speed
          }))
        } else {
          throw new Error(`Unknown TTS provider: ${voiceProvider}`)
        }

        // Master audio (−16 LUFS, duration).
        const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceName))
        return { buffer, durationMs, wordBoundaries }
      }

      // ── RENDER ONCE, SAMPLE FOR THE REPORT ─────────────────────────────────
      // renderChecked never vetoes and never re-renders (Tom, 2026-09-28: no
      // automatic STT check may veto TTS audio). The course's reducing sample
      // decides whether Whisper listens, and only what it heard is recorded.
      const gated = await veracity.renderChecked({
        render: renderAndMaster,
        expectedText: textForTTS,
        language: language,
        logger,
        meta: { courseCode, role, voiceId: voiceName, lego_id: legoId, originalText: text },
      })
      if (!gated.published) {
        throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
      }
      const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

      // Upload mastered audio to S3 (fresh UUID, UPPERCASE per convention).
      // Make-before-break: nothing old is touched, ever — no S3 delete here.
      const newAudioId = uuidv4().toUpperCase()
      const newS3Key = `mastered/${newAudioId}.mp3`
      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: newS3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))

      // Mint a course_audio row carrying the SPOKEN text (the punctuated variant),
      // matching the generic path — the audio row stays an honest record of what
      // was actually said.
      //
      // CAVEAT, measured 2026-08-07: the upsert key uses text_normalized, and
      // normalizeForAudio STRIPS a trailing full stop ("I want." → "i want") while
      // KEEPING a comma or ellipsis ("irrid…" → "irrid…"). So a "." variant shares
      // its identity key with the unpunctuated clip: re-rendering the plain text
      // later on the same voice upserts the same row and overwrites the tuned
      // s3_key. "," and "…" get their own rows and survive. Tuning done with "."
      // is therefore not durable against a later course-wide pass — prefer "…"/","
      // if the tuning must stick, until the clip-identity key is revisited.
      //
      // This endpoint LOCKS the text, so landing on an existing row is not the
      // edge case here — it is the normal case: re-rendering a lego's own text
      // on the same voice always collides on unique_course_audio_per_voice and
      // overwrites in place. Same row id, same learner ref <uuid>.vN. Without
      // an audio_revision bump the operator hears their new take (they fetch
      // the object) and every learner who already played the lego does not.
      // That is why this route needs the versioned swap most of the six.
      const verdictColumns = veracity.verdictColumns(gated.verdict, {
        checker: 'phase8-regenerate-lego',
        attempts: gated.attempts,
      })
      const swapPatch = {
        voice_id: voiceId,
        origin: 'tts',
        word_boundaries: wordBoundaries || null,
        // The spoken text, on the swap branch too. This route LOCKS the text
        // and therefore lands on the existing row as its normal case, so it is
        // the route where a stale label survives longest — the audio is the
        // punctuated variant and the row must say so.
        text,
        ...verdictColumns,
      }

      const { audioId: audioRowId } = await writeOrSwapClip({
        supabase,
        identity: {
          course_code: courseCode,
          text_normalized: textNormalized,
          language,
          role,
          voice_id: voiceId,
        },
        insertRow: {
          course_code: courseCode,
          text,
          text_normalized: textNormalized,
          language,
          role,
          voice_id: voiceId,
          origin: 'tts',
          s3_key: newS3Key,
          duration_ms: durationMs,
          word_boundaries: wordBoundaries || null,
          // The gate's verdict travels WITH the clip, as it does on the bulk path.
          ...verdictColumns,
        },
        swapPatch,
        newS3Key,
        durationMs,
        source: 'phase8-regenerate-lego',
        acceptedBy: `phase8 /regenerate-lego (${role})`,
        reason: 'lego regeneration onto an existing clip key',
        logger,
      })

      // Rebind ONLY this LEGO's own pointer column. No text column is written.
      const { error: bindError } = await supabase
        .from('course_legos')
        .update({ [column]: audioRowId })
        .eq('lego_id', legoId)
        .eq('course_code', courseCode)
      if (bindError) throw bindError

      result[column] = audioRowId
      result.durations[role] = durationMs
      result.spoken[role] = textForTTS
      logger.info(`[Regen Lego] Done: ${legoId} ${role} → ${newS3Key} (${durationMs}ms), audio_id=${audioRowId}`)
    }

    // Bust production-api stats cache + bump course version (matches neighbours).
    try {
      await fetch(`http://localhost:3470/api/production/${courseCode}/audio-stats?fresh=1`, {
        headers: {}
      })
    } catch (e) { /* production-api may not be running */ }
    await bumpCourseVersion(supabase, courseCode, 'patch')

    if (skippedHumanRoles.length > 0) result.skipped_human = skippedHumanRoles

    res.json(result)

  } catch (error) {
    logger.error('Regenerate lego error:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// POST GENERATE-COMPONENTS - Generate audio for M-LEGO component phrases
// =============================================================================

app.post('/generate-components/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { dryRun = false, concurrency: requestedConcurrency } = req.body

    const concurrencyToUse = requestedConcurrency
      ? Math.max(1, Math.min(20, parseInt(requestedConcurrency, 10) || CONCURRENCY))
      : CONCURRENCY

    if (currentWork.active) {
      return res.status(409).json({
        error: 'Another job is already running',
        activeJob: { operation: currentWork.operation, courseCode: currentWork.courseCode }
      })
    }

    // 1. Load course + voice config
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    // THE LANGUAGE CAST IS APPLIED ONCE, HERE (Tom's ruling, 2026-08-29).
    // This handler renders component audio, so it must use the cast voice.
    // Everything below reads `course.voice_config`, so resolving it at the
    // fetch is the single seam rather than at each use. With no rows in
    // voice_language_roles this returns the very same object, byte for byte,
    // and nothing about this path changes.
    course.voice_config = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config, course, courseCode,
    })

    const voiceConfig = course.voice_config || {}
    const voices = voiceConfig.voices || voiceConfig
    const missingVoiceRoles = ['known', 'target1'].filter(r => !voices[r] || !voices[r].voiceId)
    if (missingVoiceRoles.length) {
      return res.status(400).json({ error: 'Course missing voice configuration', missingRoles: missingVoiceRoles, voiceConfig })
    }

    // Canonical, same as /generate. This used to default the provider to
    // 'azure' whenever the config omitted one, which spells a bare xAI voice
    // 'azure_leo' — a voice id that exists nowhere and dispatches to the wrong
    // provider. canonicalClipVoiceId only accepts a provider it can justify.
    const getVoiceForRole = (role) => {
      const v = voices[role]
      if (!v) return null
      const raw = typeof v === 'string' ? v : v.voiceId
      if (!raw) return null // empty voiceId → null, never the config object
      const canonical = tryCanonicalClipVoiceId(raw, typeof v === 'string' ? undefined : v.provider)
      if (!canonical) {
        logger.warn(`[Components] getVoiceForRole(${role}): cannot canonicalise voice ${JSON.stringify(raw)} — fix the course voice_config`)
        return null
      }
      return canonical
    }
    // Render speed: 1.0 on a course whose target voices carry an app-played
    // playbackSpeed (Tom 2026-09-26: the app slows target voices; speed is
    // never baked into audio); the legacy per-slot settings.speed otherwise.
    const getSpeedForRole = (role) => courseVoiceConfig.renderSpeedFor(voiceConfig, role)

    // Identity columns — canonical from here down, so the guard, the sibling
    // reuse read and the upsert all agree on one spelling.
    const knownLang = canonicalLanguage(course.known_lang)
    const targetLang = canonicalLanguage(course.target_lang)
    const targetLangName = getLocalisedLangName(targetLang, knownLang)

    // 2. Load component phrases
    const { data: components, error: compError } = await supabase
      .from('course_practice_phrases')
      .select('id, seed_number, lego_index, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id, presentation_audio_id')
      .eq('course_code', courseCode)
      .eq('phrase_role', 'component')
      .order('seed_number')
      .order('lego_index')

    if (compError) throw compError
    if (!components?.length) {
      return res.json({ success: true, message: 'No component phrases found', count: 0 })
    }

    logger.info(`[Components] Found ${components.length} component phrases for ${courseCode}`)

    // 3. Load parent M-LEGOs for presentation context
    const parentKeys = [...new Set(components.map(c => `${c.seed_number}:${c.lego_index}`))]
    const parentSeedNumbers = [...new Set(components.map(c => c.seed_number))]
    const parentLegoIndices = [...new Set(components.map(c => c.lego_index))]

    const { data: parentLegos } = await supabase
      .from('course_legos')
      .select('seed_number, lego_index, known_text, target_text')
      .eq('course_code', courseCode)
      .eq('type', 'M')
      .in('seed_number', parentSeedNumbers)

    const parentMap = new Map()
    for (const l of (parentLegos || [])) {
      parentMap.set(`${l.seed_number}:${l.lego_index}`, l)
    }

    // 4. No presentation template is fetched: components are never introduced
    //    (Tom, 2026-08-06), so this endpoint has no presentation text to build.

    // 5. Collect all unique texts we need audio for
    const needed = []
    // Always empty — kept because linkComponentAudio takes it and must bind
    // no component presentation clip.
    const compPresTexts = new Map()

    for (const comp of components) {
      // known audio
      if (!isPunctuationOnly(comp.known_text)) {
        needed.push({
          text: comp.known_text,
          language: knownLang,
          role: 'known',
          voiceId: getVoiceForRole('known'),
          speed: getSpeedForRole('known'),
          componentId: comp.id
        })
      }

      // target1 + target2 audio
      if (!isPunctuationOnly(comp.target_text)) {
        for (const role of ['target1', 'target2']) {
          needed.push({
            text: comp.target_text,
            language: targetLang,
            role,
            voiceId: getVoiceForRole(role),
            speed: getSpeedForRole(role),
            componentId: comp.id
          })
        }
      }

      // NO presentation audio. Components are never introduced (Tom,
      // 2026-08-06). This is where the per-component "as in" narration used to
      // be built from the parent M-LEGO and queued for TTS. The known/target
      // clips above stay — those are tile data, not an introduction.
      // `compPresTexts` is left empty, so linkComponentAudio binds nothing.
    }

    // 6. Dedup against existing course_audio (targeted query by unique texts)
    const uniqueTexts = [...new Set(needed.map(n => normalizeText(n.text)))]

    // Query existing audio in batches of 200 texts
    const existingSet = new Set()
    const TEXT_BATCH = 200
    for (let i = 0; i < uniqueTexts.length; i += TEXT_BATCH) {
      const batch = uniqueTexts.slice(i, i + TEXT_BATCH)
      const { data: existing } = await supabase
        .from('course_audio')
        .select('text_normalized, language, role, s3_key')
        .eq('course_code', courseCode)
        .in('text_normalized', batch)

      for (const a of (existing || [])) {
        if (!a.s3_key || !a.s3_key.startsWith('pending/')) {
          existingSet.add(`${normalizeText(a.text_normalized)}|${a.language}|${a.role}`)
        }
      }
    }

    // Also check sibling courses for cross-course sharing candidates
    // (the generateItem function handles actual sharing, this is just for counting)

    // Filter out items that already have audio
    const missing = needed.filter(n => {
      const key = `${normalizeText(n.text)}|${n.language}|${n.role}`
      return !existingSet.has(key)
    })

    // Deduplicate by text|language|role
    const uniqueNeeded = [...new Map(
      missing.map(n => [`${n.text}|${n.language}|${n.role}`, n])
    ).values()]

    logger.info(`[Components] ${needed.length} total needed, ${existingSet.size} already exist, ${uniqueNeeded.length} to generate`)

    // Breakdown by role
    const byRole = {}
    for (const n of uniqueNeeded) {
      byRole[n.role] = (byRole[n.role] || 0) + 1
    }
    logger.info(`[Components] By role: ${JSON.stringify(byRole)}`)

    if (dryRun) {
      return res.json({
        dryRun: true,
        courseCode,
        totalComponents: components.length,
        alreadyHaveAudio: existingSet.size,
        wouldGenerate: uniqueNeeded.length,
        byRole,
        samples: uniqueNeeded.slice(0, 15).map(n => ({
          text: n.text.substring(0, 80),
          role: n.role,
          language: n.language
        }))
      })
    }

    if (uniqueNeeded.length === 0) {
      // Nothing to generate — just link existing audio
      const linkResult = await linkComponentAudio(courseCode, knownLang, targetLang, components, compPresTexts)
      return res.json({
        status: 'completed',
        courseCode,
        generated: 0,
        message: 'All component audio already exists',
        linked: linkResult
      })
    }

    // 7. Start generation
    startWork('generate-components', courseCode, uniqueNeeded.length)

    // Load pre-computed gender expansions from DB.
    // Loaded UNCONDITIONALLY (2026-09-03). GENDERED_LANGUAGES means "this language
    // agrees with the SPEAKER's gender" and gates the Haiku expander; it is the wrong
    // question for the two-voice referent mechanism, where the known side leaves a
    // third-person referent open and the target (e.g. English) must choose his/her.
    // The map is course-scoped and comes back empty for every course with no rows,
    // so nothing changes anywhere else. Do NOT add 'eng' to GENDERED_LANGUAGES —
    // that would set the expander generating speaker-gender English estate-wide.
    let genderMap = new Map()
    genderMap = await genderHaikuService.loadGenderMap(courseCode, supabase)
    logger.info(`Loaded ${genderMap.size} gender expansions from DB`)

    const results = { success: 0, failed: 0, errors: [] }
    const reuseOpts = reuseOptsFromRequest(req)
    results.reuse = newReuseCounters()
    results.veracity = veracity.newStats()
    veracity.announceStatus(logger)
    // Course boundary for graduated sampling (Tom, 2026-08-13): trust accrues
    // course by course through a run, so the sampler has to be told where one
    // course ends and the next begins.
    const sampleRate = veracity.startCourse(courseCode)
    logger.info(`[audio-veracity] ${courseCode}: Whisper hears ${veracity.sampleRateLabel(sampleRate.rate)} TTS clips to start, relaxing by tens while clean, never Welsh, record-only (Tom, r-2026-11-07)`); void sampleRate

    // Generate items using the same pattern as /generate
    const generateItem = async (item) => {
      // PRECIOUS-AUDIO GUARD: never TTS over a human recording at this key.
      // (No voiceId → no upsert key to collide with; fails at dispatch as before.)
      if (item.voiceId) {
        const guardedHuman = await humanRowAtAudioKey(
          courseCode, normalizeForAudio(item.text), item.language, item.role, item.voiceId
        )
        if (guardedHuman) {
          updateWork(item.text, true)
          logger.info(`[PreciousAudio] SKIP generate-components: "${item.text.substring(0, 40)}" (${item.role}) — human recording ${guardedHuman.id} holds this key`)
          return { success: true, item, skippedHuman: true }
        }
      }

      // THE ONE REUSE PATH, per language (see /generate): any course
      // including this one, role-agnostic (A-137), unconditional on a fill
      // pass, fail-closed (job #383).
      {
        const lookup = await lookupSiblingClip(
          courseCode, item.text, item.language, item.voiceId,
          { includeOwnCourse: true, ownCourseOnly: item.role === 'presentation' })
        if (lookup.status === 'error') {
          results.reuse.lookupErrors++
          throw new Error(`reuse lookup failed, not rendering blind: ${lookup.error}`)
        }
        const siblingAudio = lookup.clip

        if (siblingAudio?.s3_key && isThisSlotsOwnRow(siblingAudio, courseCode, item.role)) {
          results.reuse.ownCourse++
          updateWork(item.text, true)
          return { success: true, item, shared: true }
        }
        if (siblingAudio?.s3_key) {
          const { data: insertedAudio, error: insertError } = await supabase
            .from('course_audio')
            .upsert({
              course_code: courseCode,
              text: item.text,
              text_normalized: normalizeForAudio(item.text),
              language: item.language,
              role: item.role,
              voice_id: tryCanonicalClipVoiceId(item.voiceId) || item.voiceId, // the slot's cast voice; the lookup is voice-bound, so the clip speaks it
              origin: 'tts',
              s3_key: siblingAudio.s3_key,
              duration_ms: siblingAudio.duration_ms,
              word_boundaries: siblingAudio.word_boundaries || null
            }, {
              onConflict: 'course_code,text_normalized,language,role,voice_id'
            })
            .select('id')
            .single()

          if (!insertError && insertedAudio) {
            updateWork(item.text, true)
            results.reuse.reused++
            logger.info(`Shared: ${item.role} - "${item.text.substring(0, 40)}..." (sibling)`)
            return { success: true, item, shared: true }
          }
          results.reuse.linkErrors++
          throw new Error(`pointer to existing clip ${siblingAudio.s3_key} failed, not rendering blind: ${insertError?.message || 'no row'}`)
        }
      }

      // TTS generation
      if (typeof item.voiceId !== 'string' || !item.voiceId) {
        throw new Error(`No voice configured for role ${item.role} — fill in the course voice_config`)
      }
      const [provider, voiceName] = item.voiceId.split('_', 2)
      const speed = item.speed || 1.0

      // Gender expansion
      let textForTTS = item.text
      const storedReading = genderHaikuService.storedGenderReading(genderMap, item.text, item.language, item.role)
      if (storedReading) {
        textForTTS = storedReading
      } else if ((item.role === 'target1' || item.role === 'target2') && genderService.hasGenderMarker(item.text)) {
        const markerResult = genderService.analyzeAndExpand(item.text, item.language, item.role)
        if (markerResult.wasModified) textForTTS = markerResult.expandedText
      }

      const renderAndMaster = async () => {
        let rawAudioBuffer, wordBoundaries
        if (provider === 'azure') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true },
            subscriptionKey: process.env.AZURE_SPEECH_KEY,
            region: process.env.AZURE_SPEECH_REGION || 'westeurope',
            voiceName, speed
          }))
        } else if (provider === 'elevenlabs') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true },
            apiKey: process.env.ELEVENLABS_API_KEY,
            voiceId: voiceName, speed
          }))
        } else if (provider === 'xai') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true },
            voiceId: voiceName,
            language: toBcp47(item.language),
          }))
        } else if (provider === 'cartesia') {
          ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
            door: { courseCode, intro: item.role === 'presentation', voiceBound: true },
            apiKey: process.env.CARTESIA_API_KEY,
            voiceId: voiceName,
            locale: ttsLocaleForRole(course, item.role, item.language),
            speed
          }))
        } else {
          throw new Error(`Unknown TTS provider: ${provider}`)
        }

        const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS, await voiceConfigService.masteringOptsFor(voiceName))
        return { buffer, durationMs, wordBoundaries }
      }

      // RENDER ONCE, SAMPLE FOR THE REPORT — see the same block in /generate.
      const gated = await veracity.renderChecked({
        render: renderAndMaster,
        expectedText: textForTTS,
        language: item.language,
        stats: results.veracity,
        logger,
        meta: { courseCode, role: item.role, voiceId: item.voiceId, originalText: item.text },
      })
      if (!gated.published) {
        throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer})`)
      }
      const { buffer: masteredBuffer, durationMs, wordBoundaries } = gated

      const audioId = uuidv4().toUpperCase()
      const s3Key = `mastered/${audioId}.mp3`

      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: s3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))

      const { data: insertedAudio, error: insertError } = await supabase
        .from('course_audio')
        .upsert({
          course_code: courseCode,
          text: item.text,
          text_normalized: normalizeForAudio(item.text),
          language: item.language,
          role: item.role,
          voice_id: item.voiceId,
          origin: 'tts',
          s3_key: s3Key,
          duration_ms: durationMs,
          word_boundaries: wordBoundaries || null,
          ...veracity.verdictColumns(gated.verdict, {
            checker: 'phase8-generate-components',
            attempts: gated.attempts,
          })
        }, {
          onConflict: 'course_code,text_normalized,language,role,voice_id'
        })
        .select('id')
        .single()

      if (insertError) throw insertError

      updateWork(item.text, true)
      logger.info(`Generated: ${item.role} - "${item.text.substring(0, 30)}..."`)
      return { success: true, item }
    }

    // Process in parallel batches with timeout
    for (let i = 0; i < uniqueNeeded.length; i += concurrencyToUse) {
      if (currentWork.cancelled) break

      const batch = uniqueNeeded.slice(i, i + concurrencyToUse)
      const batchNum = Math.floor(i / concurrencyToUse) + 1
      const totalBatches = Math.ceil(uniqueNeeded.length / concurrencyToUse)
      logger.info(`[Components] Batch ${batchNum}/${totalBatches} (${batch.length} items)`)

      const withTimeout = (fn, ms = 120_000) => Promise.race([
        fn(),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms / 1000}s`)), ms))
      ])

      const batchResults = await Promise.allSettled(batch.map(item => withTimeout(() => generateItem(item))))

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j]
        if (result.status === 'fulfilled') {
          results.success++
        } else {
          results.failed++
          const item = batch[j]
          results.errors.push({
            text: item.text.substring(0, 50),
            role: item.role,
            error: result.reason?.message || 'Unknown error'
          })
          updateWork(item.text, false, result.reason?.message)
        }
      }
    }

    const wasCancelled = currentWork.cancelled
    endWork()

    // 8. Link audio IDs back to component phrases
    let linkResult = {}
    if (!wasCancelled) {
      linkResult = await linkComponentAudio(courseCode, knownLang, targetLang, components, compPresTexts)
    }

    if (!wasCancelled && results.success > 0) {
      await bumpCourseVersion(supabase, courseCode, 'patch')
      // Integer revalidation key — once per run — so the app picks up the
      // new component audio.
      await bumpCourseRevalidation(supabase, courseCode)
    }

    // Pre-publish veracity gate counts — see the same block in /generate.
    const vLine = veracity.formatStats(results.veracity)
    if (results.veracity.quarantined > 0 || results.veracity.unchecked > 0) logger.error(`[audio-veracity] ${courseCode}: ${vLine}`)
    else logger.info(`[audio-veracity] ${courseCode}: ${vLine}`)

    const compLog = await auditWriteLog.recordFillPass({ supabase, courseCode, surface: 'phase8:POST /generate-components', results, logger })
    res.json({
      editEventId: compLog.eventId, ...(compLog.editLogError ? { editLogError: compLog.editLogError } : {}),
      status: wasCancelled ? 'cancelled' : 'completed',
      courseCode,
      total: uniqueNeeded.length,
      success: results.success,
      failed: results.failed,
      cancelled: wasCancelled,
      veracity: results.veracity,
      errors: results.errors.slice(0, 10),
      linked: linkResult
    })

  } catch (error) {
    logger.error('Generate components error:', error)
    endWork()
    res.status(500).json({ error: error.message })
  }
})

/**
 * Link audio IDs from course_audio to component phrases
 * Targeted linking — only touches component rows, not all phrases
 */
async function linkComponentAudio(courseCode, knownLang, targetLang, components, compPresTexts) {
  const result = { known: 0, target1: 0, target2: 0, presentation: 0 }

  // Build audio lookup from ALL course_audio for this course
  // Using .in('text_normalized', batch) with long Unicode strings can exceed
  // PostgREST URL length limits, causing silent failures. Instead, fetch all
  // audio for the relevant roles and build the map locally.
  const audioMap = new Map() // "normalized|lang|role" -> preferred course_audio row

  for (const role of ['known', 'target1', 'target2', 'presentation']) {
    let offset = 0
    while (true) {
      const { data, error } = await supabase
        .from('course_audio')
        .select('id, text_normalized, language, role, s3_key, origin, created_at')
        .eq('course_code', courseCode)
        .eq('role', role)
        .not('s3_key', 'like', 'pending/%')
        .range(offset, offset + 999)
      if (error || !data?.length) break
      for (const a of data) {
        // human > newest > deterministic — never arbitrary when keys collide
        const key = `${normalizeText(a.text_normalized)}|${a.language}|${a.role}`
        audioMap.set(key, pickPreferredAudioRow(audioMap.get(key), a))
      }
      if (data.length < 1000) break
      offset += 1000
    }
  }

  logger.info(`[LinkComponents] Audio map has ${audioMap.size} entries`)

  // Update each component phrase
  for (const comp of components) {
    const updates = {}

    const knownAudioId = audioMap.get(`${normalizeText(comp.known_text)}|${knownLang}|known`)?.id
    if (knownAudioId && comp.known_audio_id !== knownAudioId) {
      updates.known_audio_id = knownAudioId
      result.known++
    }

    const t1AudioId = audioMap.get(`${normalizeText(comp.target_text)}|${targetLang}|target1`)?.id
    if (t1AudioId && comp.target1_audio_id !== t1AudioId) {
      updates.target1_audio_id = t1AudioId
      result.target1++
    }

    const t2AudioId = audioMap.get(`${normalizeText(comp.target_text)}|${targetLang}|target2`)?.id
    if (t2AudioId && comp.target2_audio_id !== t2AudioId) {
      updates.target2_audio_id = t2AudioId
      result.target2++
    }

    const presText = compPresTexts.get(comp.id)
    if (presText) {
      const presAudioId = audioMap.get(`${normalizeText(presText)}|${knownLang}|presentation`)?.id
      if (presAudioId && comp.presentation_audio_id !== presAudioId) {
        updates.presentation_audio_id = presAudioId
        result.presentation++
      }
    }

    if (Object.keys(updates).length > 0) {
      await supabase
        .from('course_practice_phrases')
        .update(updates)
        .eq('id', comp.id)
    }
  }

  logger.info(`[LinkComponents] Linked: known=${result.known}, target1=${result.target1}, target2=${result.target2}, presentation=${result.presentation}`)
  return result
}

// =============================================================================
// COMPONENT AUDIO SPLICING — extract component words from parent M-LEGO audio
// =============================================================================

/**
 * Download an audio file from S3 and return as Buffer
 * @param {string} s3Key - S3 key (e.g. "mastered/UUID.mp3")
 * @returns {Promise<Buffer>}
 */
async function downloadFromS3(s3Key) {
  const response = await s3.send(new GetObjectCommand({
    Bucket: S3_BUCKET,
    Key: s3Key
  }))
  const chunks = []
  for await (const chunk of response.Body) {
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/**
 * Find word boundary entries matching component text within parent word boundaries.
 * Handles multi-word components by finding consecutive matching boundaries.
 *
 * @param {string} componentText - The component word/phrase to find (e.g. "speak")
 * @param {Array<{text: string, offset: number, duration: number}>} wordBoundaries - Parent word boundaries
 * @returns {{startMs: number, endMs: number}|null} Start and end timestamps, or null if not found
 */
function findComponentBoundaries(componentText, wordBoundaries) {
  if (!wordBoundaries?.length || !componentText) return null

  const compWords = componentText.trim().toLowerCase().split(/\s+/)

  // Try exact multi-word match first
  for (let i = 0; i <= wordBoundaries.length - compWords.length; i++) {
    let allMatch = true
    for (let j = 0; j < compWords.length; j++) {
      const wbText = wordBoundaries[i + j].text.toLowerCase()
      if (wbText !== compWords[j]) {
        allMatch = false
        break
      }
    }
    if (allMatch) {
      const first = wordBoundaries[i]
      const last = wordBoundaries[i + compWords.length - 1]
      return {
        startMs: first.offset,
        endMs: last.offset + last.duration
      }
    }
  }

  // Fallback: single-word component, try partial match (e.g. punctuation differences)
  if (compWords.length === 1) {
    const target = compWords[0].replace(/[^\p{L}\p{N}]/gu, '')
    for (const wb of wordBoundaries) {
      const wbClean = wb.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
      if (wbClean === target) {
        return { startMs: wb.offset, endMs: wb.offset + wb.duration }
      }
    }
  }

  return null
}

/**
 * Splice a segment from parent audio using ffmpeg.
 * Uses simple volume normalization (not loudnorm) to avoid minimum-duration issues.
 *
 * @param {Buffer} parentAudioBuffer - Full parent audio
 * @param {number} startMs - Start offset in milliseconds
 * @param {number} endMs - End offset in milliseconds
 * @param {number} paddingMs - Padding to add before/after the splice (default 20ms)
 * @returns {Promise<{buffer: Buffer, durationMs: number}>}
 */
async function spliceAudio(parentAudioBuffer, startMs, endMs, paddingMs = 20) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'audio-splice-'))
  const parentPath = path.join(tempDir, 'parent.mp3')
  const splicedPath = path.join(tempDir, 'spliced.mp3')

  try {
    await fs.writeFile(parentPath, parentAudioBuffer)

    // Add padding but don't go below 0
    const actualStart = Math.max(0, startMs - paddingMs)
    const durationMs = (endMs + paddingMs) - actualStart

    // Extract the segment and encode via the real LAME binary. ffmpeg's MP3
    // muxer writes an ID3v2 + bogus LAME-extension header that breaks
    // iOS/AVPlayer playback — every other encode site pipes ffmpeg→lame for
    // this reason; this splicer was the last one still using the bad muxer.
    // Trim with atrim (sample-accurate) and no loudnorm: component words can be
    // shorter than loudnorm's ~400ms minimum, and the slice must keep the
    // parent's level so it matches how the word sounds inside its phrase.
    // ANTI_CLICK_FADE: both cut points land mid-waveform in the parent, so
    // without the 8ms boundary fades every splice starts/ends on a step.
    const startSec = actualStart / 1000
    const endSec = (actualStart + durationMs) / 1000
    await audioProcessor.ffmpegFilterToLameMp3(parentPath, splicedPath, {
      filterChain: `atrim=start=${startSec}:end=${endSec},asetpts=PTS-STARTPTS,${audioProcessor.ANTI_CLICK_FADE}`
    })

    // Get actual duration from the spliced file
    const metadata = await audioProcessor.getAudioMetadata(splicedPath)
    const actualDurationMs = Math.round(metadata.duration * 1000)

    const splicedBuffer = await fs.readFile(splicedPath)

    return { buffer: splicedBuffer, durationMs: actualDurationMs }
  } finally {
    await fs.remove(tempDir)
  }
}

/**
 * POST /splice-components/:courseCode
 *
 * For each component phrase missing target1/target2 audio:
 * 1. Find the parent M-LEGO's course_audio record (has word_boundaries)
 * 2. Download the parent audio from S3
 * 3. Find the component word(s) in word_boundaries
 * 4. Splice out the segment with ffmpeg
 * 5. Upload splice to S3, create course_audio record
 * 6. Link audio ID to the component phrase
 */
// VERACITY-EXEMPT, deliberately. This route synthesises nothing: it downloads
// clips that already passed the gate and cuts them on their own word
// boundaries, so the bytes it writes are a slice of verified audio. Whisper
// on a one-word slice is noise, not evidence — CER against a single token is
// dominated by decode variance. The parent's verdict is the slice's warrant.
app.post('/splice-components/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { dryRun = false, roles = ['target1', 'target2'] } = req.body || {}

    if (currentWork.active) {
      return res.status(409).json({
        error: 'Another job is already running',
        activeJob: { operation: currentWork.operation, courseCode: currentWork.courseCode }
      })
    }

    // 1. Load course
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('course_code, known_lang, target_lang')
      .eq('course_code', courseCode)
      .single()

    if (courseError || !course) {
      return res.status(404).json({ error: 'Course not found' })
    }

    const { target_lang: targetLang } = course

    // 2. Load component phrases missing audio for requested roles
    const { data: components, error: compError } = await supabase
      .from('course_practice_phrases')
      .select('id, seed_number, lego_index, known_text, target_text, target1_audio_id, target2_audio_id')
      .eq('course_code', courseCode)
      .eq('phrase_role', 'component')
      .order('seed_number')
      .order('lego_index')

    if (compError) throw compError
    if (!components?.length) {
      return res.json({ success: true, message: 'No component phrases found', spliced: 0 })
    }

    // Filter to those actually missing audio
    const needsSplice = components.filter(c => {
      if (roles.includes('target1') && !c.target1_audio_id) return true
      if (roles.includes('target2') && !c.target2_audio_id) return true
      return false
    })

    if (!needsSplice.length) {
      return res.json({ success: true, message: 'All component phrases already have audio', spliced: 0 })
    }

    // 3. Load parent M-LEGOs for these components
    const parentSeedNumbers = [...new Set(needsSplice.map(c => c.seed_number))]
    const { data: parentLegos } = await supabase
      .from('course_legos')
      .select('seed_number, lego_index, target_text, type')
      .eq('course_code', courseCode)
      .eq('type', 'M')
      .in('seed_number', parentSeedNumbers)

    const parentMap = new Map()
    for (const l of (parentLegos || [])) {
      parentMap.set(`${l.seed_number}:${l.lego_index}`, l)
    }

    // 4. Load parent M-LEGO audio records (with word boundaries)
    const parentTexts = [...new Set([...(parentLegos || [])].map(l => normalizeForAudio(l.target_text)))]

    // Batch query parent audio
    const parentAudioMap = new Map() // normalizedText -> {s3_key, word_boundaries}
    const BATCH = 200
    for (let i = 0; i < parentTexts.length; i += BATCH) {
      const batch = parentTexts.slice(i, i + BATCH)
      for (const role of roles) {
        const { data: audioRows } = await supabase
          .from('course_audio')
          .select('text_normalized, s3_key, word_boundaries')
          .eq('course_code', courseCode)
          .eq('language', targetLang)
          .eq('role', role)
          .not('s3_key', 'like', 'pending/%')
          .not('word_boundaries', 'is', null)
          .in('text_normalized', batch)

        for (const row of (audioRows || [])) {
          parentAudioMap.set(`${row.text_normalized}|${role}`, row)
        }
      }
    }

    // 5. Build splice plan
    const splicePlan = []
    const skipped = { noParent: 0, noParentAudio: 0, noBoundaries: 0, noMatch: 0 }

    for (const comp of needsSplice) {
      const parent = parentMap.get(`${comp.seed_number}:${comp.lego_index}`)
      if (!parent) { skipped.noParent++; continue }

      const parentTextNorm = normalizeForAudio(parent.target_text)

      for (const role of roles) {
        // Skip if this component already has audio for this role
        if (role === 'target1' && comp.target1_audio_id) continue
        if (role === 'target2' && comp.target2_audio_id) continue

        const parentAudio = parentAudioMap.get(`${parentTextNorm}|${role}`)
        if (!parentAudio) { skipped.noParentAudio++; continue }
        if (!parentAudio.word_boundaries?.length) { skipped.noBoundaries++; continue }

        const bounds = findComponentBoundaries(comp.target_text, parentAudio.word_boundaries)
        if (!bounds) { skipped.noMatch++; continue }

        splicePlan.push({
          componentId: comp.id,
          componentText: comp.target_text,
          parentText: parent.target_text,
          parentS3Key: parentAudio.s3_key,
          parentWordBoundaries: parentAudio.word_boundaries,
          role,
          language: targetLang,
          startMs: bounds.startMs,
          endMs: bounds.endMs
        })
      }
    }

    logger.info(`[Splice] Plan: ${splicePlan.length} splices, skipped: ${JSON.stringify(skipped)}`)

    if (dryRun) {
      return res.json({
        dryRun: true,
        courseCode,
        totalComponents: components.length,
        needingSplice: needsSplice.length,
        wouldSplice: splicePlan.length,
        skipped,
        samples: splicePlan.slice(0, 15).map(s => ({
          component: s.componentText,
          parent: s.parentText.substring(0, 60),
          role: s.role,
          startMs: s.startMs,
          endMs: s.endMs,
          durationMs: s.endMs - s.startMs
        }))
      })
    }

    if (!splicePlan.length) {
      return res.json({
        success: true,
        message: 'No spliceable components found',
        spliced: 0,
        skipped
      })
    }

    // 6. Execute splices
    startWork('splice-components', courseCode, splicePlan.length)

    // Cache downloaded parent audio to avoid re-downloading the same file
    const parentAudioCache = new Map() // s3Key -> Buffer
    const results = { success: 0, failed: 0, errors: [] }

    // Process sequentially to manage memory (parent audio files can be large)
    for (const splice of splicePlan) {
      if (currentWork.cancelled) break

      try {
        // PRECIOUS-AUDIO GUARD: if a human recording occupies this component's
        // audio key, keep it — link the phrase to the human take, never splice over.
        const guardedHuman = await humanRowAtAudioKey(
          courseCode, normalizeForAudio(splice.componentText), splice.language, splice.role, 'spliced'
        )
        if (guardedHuman) {
          const humanAudioCol = splice.role === 'target1' ? 'target1_audio_id' : 'target2_audio_id'
          await supabase
            .from('course_practice_phrases')
            .update({ [humanAudioCol]: guardedHuman.id })
            .eq('id', splice.componentId)
          results.success++
          updateWork(`${splice.componentText} (${splice.role})`, true)
          logger.info(`[PreciousAudio] SKIP splice: "${splice.componentText}" (${splice.role}) — human recording ${guardedHuman.id} holds this key, linked instead`)
          continue
        }

        // Download parent audio (with cache)
        let parentBuffer = parentAudioCache.get(splice.parentS3Key)
        if (!parentBuffer) {
          parentBuffer = await downloadFromS3(splice.parentS3Key)
          parentAudioCache.set(splice.parentS3Key, parentBuffer)
        }

        // Splice out the component
        const { buffer: splicedBuffer, durationMs } = await spliceAudio(
          parentBuffer, splice.startMs, splice.endMs
        )

        // Upload to S3
        const audioId = uuidv4().toUpperCase()
        const s3Key = `mastered/${audioId}.mp3`

        await s3.send(new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: s3Key,
          Body: splicedBuffer,
          ContentType: 'audio/mpeg',
          CacheControl: AUDIO_CACHE_CONTROL,
        }))

        // Insert course_audio record
        const { data: insertedAudio, error: insertError } = await supabase
          .from('course_audio')
          .upsert({
            course_code: courseCode,
            text: splice.componentText,
            text_normalized: normalizeForAudio(splice.componentText),
            language: splice.language,
            role: splice.role,
            voice_id: 'spliced',
            origin: 'tts',
            s3_key: s3Key,
            duration_ms: durationMs
          }, {
            onConflict: 'course_code,text_normalized,language,role,voice_id'
          })
          .select('id')
          .single()

        if (insertError) throw insertError

        // Link audio ID directly to the component phrase
        const audioCol = splice.role === 'target1' ? 'target1_audio_id' : 'target2_audio_id'
        await supabase
          .from('course_practice_phrases')
          .update({ [audioCol]: insertedAudio.id })
          .eq('id', splice.componentId)

        results.success++
        updateWork(`${splice.componentText} (${splice.role})`, true)
        logger.info(`[Splice] OK: "${splice.componentText}" from "${splice.parentText.substring(0, 30)}..." (${splice.role}, ${durationMs}ms)`)

      } catch (err) {
        results.failed++
        results.errors.push({
          component: splice.componentText,
          parent: splice.parentText.substring(0, 50),
          role: splice.role,
          error: err.message
        })
        updateWork(`${splice.componentText} (${splice.role})`, false, err.message)
        logger.error(`[Splice] FAIL: "${splice.componentText}" - ${err.message}`)
      }
    }

    const wasCancelled = currentWork.cancelled
    endWork()

    if (!wasCancelled && results.success > 0) {
      await bumpCourseVersion(supabase, courseCode, 'patch')
      // Integer revalidation key — once per run — so the app picks up the
      // spliced component audio.
      await bumpCourseRevalidation(supabase, courseCode)
    }

    res.json({
      status: wasCancelled ? 'cancelled' : 'completed',
      courseCode,
      total: splicePlan.length,
      success: results.success,
      failed: results.failed,
      skipped,
      errors: results.errors.slice(0, 20)
    })

  } catch (err) {
    endWork()
    logger.error('[Splice] Error:', err)
    res.status(500).json({ error: err.message })
  }
})

// =============================================================================
// POD AUDIO GENERATION (Layer 2 listening pods)
// =============================================================================
// Uses the same masterAudio + S3 + course_audio pipeline as course audio.
// Pod sentences live in listening_pod_sentences. Both target and known audio
// use per-speaker voice assignments from listening_pods.speakers (set by
// pod-sync, sourced from app_config.pod_voice_pools).
//
// Pod speakers schema (set by tools/pod-sync.cjs):
//   { [speaker]: { gender, target: {provider,voice_id,name}, known: {...} } }
// Legacy shape (pre-2026-05-05 pods) had `{ provider, voice_id, gender }`
// with no known assignment. Those fall through to ctx.knownVoice for known
// audio — preserves existing audio on previously-shipped pods.

// xAI's published rate, docs.x.ai/docs/pricing (checked 2026-07-28): Text to
// Speech $15.00 / 1M chars. The old value here was $4.20/1M — the figure from
// launch press coverage, never a billed rate — which under-estimated every xAI
// cost projection in the repo by 3.6x. Azure S0 is $4/1M by comparison
// (services/audio-generation-planner.cjs), so xAI is ~3.75x Azure, NOT
// "near-identical" as the old comment claimed.
const POD_CHARS_TO_COST = 15.00 / 1_000_000

// Safe ceiling for concurrent xAI TTS calls during pod generation. xAI's
// /v1/tts throws intermittent 500 "Timeout expired" / ECONNRESET under heavy
// fan-out, so we keep the worker pool small. The /generate-pods endpoint
// clamps any caller-supplied concurrency to this ceiling.
const POD_GEN_CONCURRENCY_DEFAULT = 5
const POD_GEN_CONCURRENCY_MAX = 6

// Default Azure neural voice per Azure locale, used as the safety-net voice
// when xAI synthesis fails for a clip and we fall back to Azure. These are
// standard, broadly-available neural voices; the map covers the SSi launch
// languages plus Croatian. Unlisted locales fall through to a null lookup and
// the clip is left for xAI to retry on a later run (no silent wrong-voice).
const DEFAULT_AZURE_VOICE_BY_LOCALE = {
  'en-GB': 'en-GB-SoniaNeural',
  'en-US': 'en-US-JennyNeural',
  'cy-GB': 'cy-GB-NiaNeural',
  'es-ES': 'es-ES-ElviraNeural',
  'es-MX': 'es-MX-DaliaNeural',
  'fr-FR': 'fr-FR-DeniseNeural',
  'de-DE': 'de-DE-KatjaNeural',
  'it-IT': 'it-IT-ElsaNeural',
  'pt-PT': 'pt-PT-RaquelNeural',
  'pt-BR': 'pt-BR-FranciscaNeural',
  'nl-NL': 'nl-NL-ColetteNeural',
  'pl-PL': 'pl-PL-ZofiaNeural',
  'tr-TR': 'tr-TR-EmelNeural',
  'hr-HR': 'hr-HR-GabrijelaNeural',
}

/**
 * Pick the Azure safety-net voice for a clip whose primary (xAI) provider
 * failed after all retries.
 *
 * Resolution order:
 *   1. A course-configured Azure voice for this track, if one is Azure already
 *      (known track → ctx.knownVoice; either track → the course voice_config
 *      role voice). This reuses the voice the course author actually chose.
 *   2. A standard default Azure neural voice for the clip's language locale
 *      (DEFAULT_AZURE_VOICE_BY_LOCALE).
 *
 * Returns { voice_id, provider:'azure', gender } or null if no Azure voice can
 * be determined (caller then leaves the clip unsynthesised rather than guess).
 *
 * @param {object} ctx - course context from getCourseContext (knownVoice, voiceConfig)
 * @param {('target'|'known')} track - which pod track failed
 * @param {string} language - the clip's language code (target or known lang)
 */
function pickAzureFallbackVoice(ctx, track, language) {
  // 1a. Known track: the course's known voice is often already Azure.
  if (track === 'known' && ctx.knownVoice && (ctx.knownVoice.provider || 'azure') === 'azure' && ctx.knownVoice.voice_id) {
    return { voice_id: ctx.knownVoice.voice_id, provider: 'azure', gender: ctx.knownVoice.gender || 'n' }
  }

  // 1b. Either track: if the course voice_config role voice is Azure, reuse it.
  const voices = (ctx.voiceConfig && (ctx.voiceConfig.voices || ctx.voiceConfig)) || {}
  const roleVoice = track === 'target' ? (voices.target1 || voices.target) : voices.known
  if (roleVoice && (roleVoice.provider || 'azure') === 'azure') {
    const vid = roleVoice.voiceId || roleVoice.voice_id
    if (vid) return { voice_id: vid, provider: 'azure', gender: roleVoice.gender || 'n' }
  }

  // 2. Standard default Azure neural voice for the language's Azure locale.
  let locale = null
  try {
    locale = getAzureLocale(language)
  } catch (_) {
    locale = null  // language not Azure-configured
  }
  const voiceId = locale ? DEFAULT_AZURE_VOICE_BY_LOCALE[locale] : null
  if (voiceId) {
    return { voice_id: voiceId, provider: 'azure', gender: 'n' }
  }

  return null
}

// Canonical speaker name = parens stripped. Mirrors tools/pod-sync.cjs so the
// same key collapses timed/gendered variants ("Susjed (08:00)" / "Susjed (M)"
// → "Susjed") into one voice assignment.
function canonicalSpeakerName(speaker) {
  return (speaker || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Resolve the voice for a pod sentence's audio on a given track.
 * track: 'target' | 'known'
 * Returns { voice_id, provider, gender } or null if unresolvable for this track.
 */
function resolvePodSpeakerVoice(podSpeakers, speaker, track) {
  const mapping = podSpeakers || {}
  // Try canonical first (new pods), fall back to raw key (legacy pods that
  // stored raw speaker names), fall back to _default.
  const canon = canonicalSpeakerName(speaker)
  const entry = mapping[canon] || mapping[speaker] || mapping._default
  if (!entry) return null

  // New shape (per-track). `locale` is the explicit TTS handle the coverage map
  // resolved (e.g. pt-PT for European Portuguese, es-MX, native fr, Azure hr-HR);
  // it overrides the default toBcp47() mapping in buildPodTTSConfig so regional
  // variants render correctly instead of collapsing to the base language.
  if (entry[track] && entry[track].voice_id) {
    return {
      voice_id: entry[track].voice_id,
      provider: entry[track].provider || 'azure',
      gender: entry.gender || 'n',
      locale: entry[track].locale || null,
    }
  }
  // Legacy shape only carries the target voice.
  //
  // The unset default here used to be 'xai', which was true when the legacy
  // shape was written and became a trapdoor when xAI was retired (Tom,
  // 2026-08-27): an old cast entry with no provider would have defaulted
  // straight onto a provider no new render may use, and tts-service.generate()
  // would refuse it deep in the call. 'azure' matches the modern branch above
  // and is the ladder's own fallback, so an entry that never said now lands
  // where the policy would have put it anyway. An entry that DOES name xai
  // still says so and is still refused — loudly, and at the chokepoint, which
  // is the readable place to find out a cast needs updating.
  if (track === 'target' && entry.voice_id) {
    return {
      voice_id: entry.voice_id,
      provider: entry.provider || 'azure',
      gender: entry.gender || 'n',
    }
  }
  return null
}

/**
 * Build the TTS config for a single audio generation call.
 */
function buildPodTTSConfig(voice, language, courseCode) {
  // courseCode is carried into the TTS config so tts-service's chokepoint can
  // refuse human-voice-only courses (assertNotHumanVoiceCourse) — defence in
  // depth behind the entry-point guards.
  const base = { voiceId: voice.voice_id, speed: 1.0, courseCode }
  if (voice.provider === 'xai') {
    // Prefer the coverage-map locale carried on the voice (pt-PT, es-MX, ar-EG,
    // native fr/zh, …). toBcp47() strips region (pt-PT→pt=Brazilian), so only
    // use it as the fallback when a voice has no explicit locale.
    base.language = voice.locale || toBcp47(language)
  } else if (voice.provider === 'cartesia') {
    // Without this branch a Cartesia voice fell through to the Azure arm below
    // and was dispatched as an Azure voiceName — a bare UUID Azure has never
    // heard of. It would not have rendered in Tom's voice; it would have failed,
    // or worse, been rescued by a fallback and shipped in somebody else's.
    // The course path (voice-config-service.buildTTSConfig) grew its Cartesia
    // branch on 2026-08-27; the pod path did not, and pods resolve their voices
    // here instead.
    base.apiKey = process.env.CARTESIA_API_KEY
    // Cartesia REQUIRES an explicit BCP-47 steer — generateCartesia throws
    // without one, deliberately, because an unsteered multilingual clone reads
    // cross-language words with English phonology while looking correct in the
    // database. Same precedence as the xAI arm: the cast's own locale wins.
    base.locale = voice.locale || toBcp47(language)
    base.language = base.locale
    // WORD TIMINGS (Tom, 2026-09-12): pod immersion display keeps pace within
    // a sentence, so every Cartesia POD render asks for timestamps. This flag
    // moves the call to Cartesia's SSE endpoint (the only one that emits them)
    // and lands `word_timings` on the course_audio row — see
    // services/shared/word-timings.cjs for the contract. Course-phrase renders
    // go through voice-config-service, not here, and stay on /tts/bytes.
    base.wordTimings = true
  } else if (voice.provider === 'elevenlabs') {
    base.apiKey = process.env.ELEVENLABS_API_KEY
  } else {
    // azure (or unspecified)
    base.subscriptionKey = process.env.AZURE_SPEECH_KEY
    base.region = process.env.AZURE_SPEECH_REGION || 'westeurope'
    base.voiceName = voice.voice_id
  }
  return base
}

/**
 * Look up existing course_audio for one clip. Returns the matching row, or
 * null. `findExistingAudio` is the id-returning wrapper the tools use; this core
 * exists so the pod path can also see WHICH course owns the clip it matched.
 *
 * TWO SCOPES, chosen by `opts.scope`:
 *
 *   'course'   (default, the tools' contract) — this course's own rows, at this
 *              role, in this voice. Bit-for-bit the read it always was.
 *
 *   'language' (the pod path, always) — POD KNOWN-SIDE AUDIO IS PER LANGUAGE.
 *              Tom's ruling, 2026-09-13, verbatim: "English audio is the same
 *              for all languages that use English. So we have the English.
 *              Recordings are per language. Courses re-use languages as
 *              appropriate." And, on a proposal to render 220 English pod lines
 *              whose clips already existed under fra/spa pod-1: "This is utter
 *              crap. We have all recordings already. We just create IDs per
 *              course so that the per course IDs point to the same recordings."
 *
 *              So after the own-course read, the lookup goes ESTATE-WIDE by
 *              canonical language + normalised text, regardless of course_code
 *              — and for a KNOWN clip regardless of voice_id too (English
 *              recordings are shared across every course that uses English,
 *              whatever voice made them). A TARGET clip still requires the same
 *              voice: pod speakers are cast per character, and a Welsh line in
 *              the other speaker's voice IS a wrong clip. The old condition —
 *              only pods on the core slug, only lines proved byte-identical to
 *              canonical_pod_scenarios, only the identical voice — was the
 *              accounting bug made executable, not a constraint; it is gone,
 *              and nothing replaces it as a gate.
 *
 * What still protects the learner from hearing the WRONG WORDS, in every scope:
 *   - the stored row's `text` must be byte-identical to the text we would
 *     otherwise synthesise (`text`), or to one of `opts.altTexts` — the pod
 *     path passes the un-paused original so a clip rendered before the " … "
 *     pause cue existed still matches; both spellings are the same words;
 *   - the row must point at real, non-pending audio (`s3_key`);
 *   - language matches canonically.
 *
 * Preference among several estate-wide matches (taste-safe default, flagged in
 * the 2026-09-13 report): a clip a LIVE sibling pod of the same slug already
 * serves (`opts.preferIds`) first, then a clip in the preferred voice. Never by
 * role: known and target are not told apart (Tom, 2026-09-26 21:45Z). The
 * pod's own voice binding (a target line only in its speaker's voice) is set by
 * the caller per pod TRACK via `shareVoices`, never read off a stored row.
 */
async function findAudioRowForClip(courseCode, text, language, voiceId, opts = {}) {
  // Normalise ONCE — normalizeForAudio collapses internal whitespace and
  // normalizeForDb must not, so pre-normalising made the DB-convention candidate
  // unreachable for any text carrying a double space. Same fix as
  // findSiblingCourseClip.
  // #522: the key set carries every acceptable spelling — the text we would
  // synthesise AND each altText (the pod path's un-paused original). Keying on
  // the paused text alone meant a clip stored under the original was never
  // FETCHED, so the altTexts filter below had nothing to accept and a paid
  // render followed for words the estate already spoke.
  const acceptableTexts = new Set([text, ...(opts.altTexts || [])].filter(Boolean))
  const keys = [...new Set([...acceptableTexts].flatMap(audioKeyCandidates))]
  // Neither read is scoped by role: a pod line is answered by the identical
  // words already rendered as any main-course known/target clip.
  const readCandidates = async (scopeToCourse) => {
    let q = supabase
      .from('course_audio')
      .select('id, course_code, text, language, voice_id, s3_key, role')
    if (scopeToCourse) q = q.eq('course_code', courseCode)
    const { data, error } = await q.in('text_normalized', keys).limit(SIBLING_LOOKUP_LIMIT)
    if (error) {
      // Fail CLOSED: a swallowed lookup error used to fall through to the upsert,
      // which on a key conflict would overwrite the existing row (including a
      // precious origin='human' one). Failing the clip is recoverable; a clobbered
      // human recording is not.
      throw new Error(`[Pod] findExistingAudio failed: ${error.message}`)
    }
    return data || []
  }

  // Language and voice are matched canonically, in JS: an .eq() on one spelling
  // could not see the same clip stored under the other, and "clip does not
  // exist" here means a second paid render.
  const identityMatches = (row) =>
    sameLanguage(language, row.language) && sameVoice(voiceId, row.voice_id)

  // The words and the audio are checked in EVERY scope, own course included
  // (#522, verifier #520): an own-course row is only a hit when its stored text
  // is byte-identical to an acceptable spelling and its audio is real. A
  // 'pending/' placeholder is a silent clip — returning it linked the line to
  // silence and skipped the render; a drifted text is the wrong words.
  const sameWords = (row) => acceptableTexts.has(row.text)
  const isReal = (row) => row.s3_key && !String(row.s3_key).startsWith('pending/')

  const own = (await readCandidates(true)).find(row => identityMatches(row) && sameWords(row) && isReal(row))
  if (own) return own

  if (opts.scope !== 'language') return null

  // Known clips share across voices (Tom's per-language rule); target clips
  // share across courses only in the same voice (per-speaker cast).
  const shareAcrossVoices = opts.shareVoices === true
  const shareable = (await readCandidates(false)).filter(row =>
    sameWords(row) && isReal(row) && sameLanguage(language, row.language) &&
    (shareAcrossVoices || sameVoice(voiceId, row.voice_id)))
  if (!shareable.length) return null

  // preferIds = clips a LIVE sibling pod of the same slug already serves, any
  // course. On the 2026-09-13 cym_n pod-1 relink (verifier #520): of the 215
  // reused clips, 94 were served by the French or Spanish pod-1 and all 215 by
  // SOME live pod-1 sibling — the #511 report's "all 215 by fra/spa" overstated.
  const preferIds = opts.preferIds instanceof Set ? opts.preferIds : null
  const servedBySibling = preferIds ? shareable.filter(row => preferIds.has(row.id)) : []
  const inVoice = (row) => (sameVoice(voiceId, row.voice_id) ? 0 : 1)
  const ranked = [...servedBySibling.sort((a, b) => inVoice(a) - inVoice(b)),
    ...shareable.filter(row => !servedBySibling.includes(row)).sort((a, b) => inVoice(a) - inVoice(b))]
  return ranked[0] || null
}

/**
 * Look up existing course_audio by (course_code, text_normalized, language, voice_id).
 * Returns the audio row's id if a match exists, else null.
 * See findAudioRowForClip for `opts` (`scope: 'language'` for the pod path).
 */
async function findExistingAudio(courseCode, text, language, voiceId, opts) {
  const row = await findAudioRowForClip(courseCode, text, language, voiceId, opts)
  return row?.id || null
}

/**
 * The clip ids that LIVE sibling pods of the same slug (other courses) already
 * serve on the given track. Handed to findAudioRowForClip as `preferIds`, so
 * when several estate-wide clips carry the same words the one learners of
 * French and Spanish already hear is the one linked — the taste-safe choice,
 * and the one that keeps sibling pods pointing at one recording per line.
 *
 * Also returns, per served known clip id, the sibling row's
 * `sentence_known_audio_ids` (when it carries real ones), so a relinked line can
 * take its split-play ids along with its clip.
 *
 * Read-only; an unreadable sibling set costs preference, never correctness.
 */
async function siblingPodClipIds(courseCode, slug, track) {
  const column = track === 'known' ? 'known_audio_id' : 'target_audio_id'
  const out = { ids: new Set(), sentenceIdsByClip: new Map() }
  if (!slug) return out
  const { data: pods, error: pErr } = await supabase
    .from('listening_pods').select('id, course_code')
    .eq('slug', slug).eq('visibility', 'live').neq('course_code', courseCode)
  if (pErr || !pods || !pods.length) return out
  const { data: rows, error: sErr } = await supabase
    .from('listening_pod_sentences')
    .select(`${column}, sentence_known_audio_ids`)
    .in('pod_id', pods.map(p => p.id)).not(column, 'is', null)
  if (sErr) return out
  for (const r of rows || []) {
    out.ids.add(r[column])
    if (track === 'known' && Array.isArray(r.sentence_known_audio_ids) && r.sentence_known_audio_ids.length
        && !out.sentenceIdsByClip.has(r[column])) {
      out.sentenceIdsByClip.set(r[column], r.sentence_known_audio_ids)
    }
  }
  return out
}
/**
 * Split a pod TURN into its sentences, for the pause-cue insertion below.
 *
 * This expression is deliberately IDENTICAL to the one the splicer cuts on
 * (tools/pods/splice-sentence-clips.cjs SENTENCE_SPLIT, and the same in
 * tools/render-sentence-takes.cjs). Whatever puts the pause cue IN and whatever
 * cuts ON it must agree, or the splicer looks for a silence the generator never
 * engineered — which is exactly the bug this replaces: the old Latin-only
 * /(?<=[.!?…])\s+/ has neither the CJK terminals 。！？ nor a way to fire
 * without following whitespace, so NO Chinese or Japanese turn ever received a
 * pause cue. The 2026-08-24 Pod 1 splice pass had to withdraw 3 Chinese turns
 * because of it: with no engineered sentence pause, the splice margin could not
 * tell a comma pause from a sentence end (1.75 broken vs 1.65 fine).
 *
 * CJK terminals split with or without a following space; Latin marks keep
 * requiring whitespace, so "3.5" and abbreviations stay safe; Arabic ؟ behaves
 * like a Latin ?. Korean uses Latin marks with spaces and was never affected.
 *
 * NOT handled, deliberately: the Devanagari danda ।/॥ — the splicer does not
 * handle it either, and consistency between the two is worth more than a
 * unilateral improvement here. Changing both in one commit is the follow-up.
 *
 * Exported purely so it can be unit-tested without standing up TTS and S3.
 *
 * @param {string} text
 * @returns {string[]} trimmed, non-empty sentences
 */
// The text a pod TURN is synthesised (and stored) as: sentences joined by the pause cue. One definition, in
// services/shared/text-normalize.cjs, because the clip lookup (existingClipsInLanguage, job #352) must find a turn by it too.
const { podTtsText, splitPodTurnSentences } = require('../shared/text-normalize.cjs')

/**
 * Generate one audio clip and insert into course_audio. Returns the audio_id.
 *
 * Resilience: the primary voice (often xAI for known/English clips) is tried
 * first via generateWithRetry (backoff + jitter on transient 5xx/ECONNRESET).
 * If it still fails after all retries AND the primary was xAI, we fall back to
 * an Azure voice for that one clip so it generates rather than staying NULL.
 * The Azure voice is chosen by pickAzureFallbackVoice (course voice → default).
 *
 * IDENTITY vs TTS CUE — one parameter used to do both jobs, and that is where
 * `language='auto'` came from on 7,847 course_audio rows across 36 courses (all
 * of them role='pod_explainer'). `language` was handed to buildPodTTSConfig as
 * the xAI language CUE — where 'auto', 'fr' and 'pt-PT' are legitimate,
 * Tom-validated tuning (tools/pod-voice-coverage.cjs resolveExplainerLanguage,
 * 2026-06-07) — and written verbatim into the identity column, where 'auto' is
 * not a language at all. They are now two parameters:
 *
 *   language        the clip's IDENTITY. Canonicalised; throws on 'auto'.
 *                   Callers resolve it from the course, never from the cue.
 *   ttsLanguageCue  what the provider is told. Unvalidated, passed through
 *                   untouched. Defaults to `language` so every caller that
 *                   never had a cue keeps its exact current behaviour.
 *
 * Nothing about the rendered audio changes: the cue that reaches the provider
 * is the same string it was before.
 *
 * @param {object} args
 * @param {string} args.language - the clip's identity language (canonical)
 * @param {string} [args.ttsLanguageCue] - provider language cue; defaults to `language`
 * @param {object} [args.ctx] - course context (for Azure fallback voice pick)
 * @param {('target'|'known')} [args.track] - which pod track this clip is
 * @param {string} [args.sentenceId] - pod sentence id (for the fallback log line)
 */
// Veracity counters for the pod render in flight. Module-level because
// generatePodAudio is called from several places inside a pod run and none of
// them thread a stats object through; /generate-pods resets it per run and
// reports it, exactly as /generate does with its own results.veracity.
let podVeracityStats = veracity.newStats()

async function generatePodAudio({ courseCode, text, language, ttsLanguageCue, role, voice, ctx, track, sentenceId, force, preferIds, linkOnly }) {
  const identityLanguage = canonicalLanguage(language)
  const cue = (ttsLanguageCue === undefined || ttsLanguageCue === null) ? language : ttsLanguageCue
  // Pod TURN whole-takes: insert a pause cue (" … ") between sentences so the
  // engine PAUSES at each boundary, making the take cleanly splittable per
  // sentence (the newer ElevenLabs/xAI voices otherwise run sentences together,
  // leaving silence-detect nothing to cut on). ONE generation → no cross-sentence
  // voice drift (Tom 2026-06-30). Only multi-sentence target/known turns are
  // affected — atom slices / single-sentence clips are untouched. The pause cue
  // is the canonical text for the clip (dedup + storage below), so a paused take
  // never collides with an old un-paused one; pod display text comes from
  // listening_pod_sentences, not course_audio, so it stays clean.
  const ttsText = (track === 'target' || track === 'known') ? podTtsText(text) : text

  // Reuse FIRST, estate-wide — keyed on the ACTUAL synthesised text, and on the
  // un-paused original too (a clip rendered before the pause cue existed is the
  // same words). Pod audio is per LANGUAGE (Tom, 2026-09-13; see
  // findAudioRowForClip): a known clip is borrowed from any course in any voice,
  // a target clip from any course in the same voice. A render is only ever the
  // answer for a line no clip in the estate already speaks.
  // force: re-synthesise even when the row exists — the upsert below hits the
  // same conflict key, so the row (and every link to its id) is kept and just
  // gets fresh audio + word_boundaries. Used by the Take G rescue pass.
  const existingRow = await findAudioRowForClip(
    courseCode, ttsText, identityLanguage, voice && voice.voice_id, {
      scope: 'language',
      altTexts: [text],
      shareVoices: track === 'known',
      preferIds,
    })
  if (existingRow && !force) {
    const crossCourse = existingRow.course_code !== courseCode
    if (crossCourse) {
      logger.info(`[Pods] language reuse: ${sentenceId || '?'} ${track || role} → clip ${existingRow.id} owned by ${existingRow.course_code} (no render)`)
    }
    return { id: existingRow.id, reused: true, crossCourse }
  }
  // link_only: the caller asked for pointers, never for synthesis. A line with
  // no clip anywhere in the estate is reported back by id and text, not rendered.
  if (linkOnly) return { id: null, reused: false, unmatched: true }
  if (!voice || !voice.voice_id) {
    throw new Error(`[STAGE=voice] no ${track || role} voice to render ${sentenceId || '?'} on — cast one in the Voice Lab`)
  }

  // Deliberately NOT routed through decideProvider, unlike the course paths.
  // A pod cast still naming xAI now fails at tts-service.generate()'s
  // retirement guard — which throws BEFORE any HTTP call, so it costs nothing
  // and reaches no vendor — and the xAI→Azure safety net immediately below
  // catches it and re-renders on a properly chosen Azure voice via
  // pickAzureFallbackVoice. That is the ladder's own answer (rung 3, Azure)
  // arrived at by machinery that already exists and already picks the right
  // voice for the language. Replacing it with a policy call that could only
  // throw would turn a self-healing path into a broken one, so the retirement
  // is enforced at the chokepoint here rather than re-plumbed at this site.
  let provider = voice.provider || 'azure'
  let activeVoice = voice

  // One attempt: TTS (with the xAI→Azure safety net) AND master. Shaped as a
  // closure because the veracity gate below re-runs it on a failed check — a
  // re-render has to be a REAL re-render, provider fallback and all, not a
  // re-master of the same defective bytes.
  const renderAndMaster = async () => {
    // Each attempt starts from the configured voice: a previous attempt's
    // fallback must not silently pin every retry to Azure.
    provider = voice.provider || 'azure'
    activeVoice = voice
    let audioBuffer, wordBoundaries, wordTimings = null
    try {
      const ttsConfig = { ...buildPodTTSConfig(activeVoice, cue, courseCode), door: { courseCode, voiceBound: true } }
      ;({ audioBuffer, wordBoundaries, wordTimings = null } = await ttsService.generateWithRetry(ttsText, provider, ttsConfig))
    } catch (primaryErr) {
      // xAI is PRIMARY (more natural voices); Azure is the safety net. Only fall
      // back when the primary was xAI — Azure failing has nowhere better to go,
      // and elevenlabs failures aren't in scope for this safety net.
      if (provider !== 'xai') { primaryErr.message = `[STAGE=tts:${provider}] ${primaryErr.message}`; throw primaryErr }

      const kind = track || (role === 'known' ? 'known' : 'target')
      // The fallback voice is picked from a real language, never from the cue —
      // getAzureLocale('auto') has no answer, and that is how an explainer that
      // lost xAI used to fall back to a voice chosen without a locale at all.
      const azureVoice = ctx ? pickAzureFallbackVoice(ctx, kind, identityLanguage) : null
      if (!azureVoice) {
        // No Azure voice determinable — surface the original xAI failure so the
        // clip is recorded as failed (not silently wrong-voiced).
        primaryErr.message = `[STAGE=tts:xai,no-azure-fallback] ${primaryErr.message}`; throw primaryErr
      }

      logger.info(`[Pods] fallback xAI→Azure for ${sentenceId || '?'} ${kind} voice=${azureVoice.voice_id} (${primaryErr.message})`)
      provider = 'azure'
      activeVoice = azureVoice
      const azureConfig = { ...buildPodTTSConfig(activeVoice, cue, courseCode), door: { courseCode, voiceBound: true } }
      try {
        // An Azure rescue has no word timings; whatever the failed primary
        // attempt may have set must not travel with somebody else's bytes.
        wordTimings = null
        ;({ audioBuffer, wordBoundaries } = await ttsService.generateWithRetry(ttsText, 'azure', azureConfig))
      } catch (e) { e.message = `[STAGE=tts:azure-fallback,xai-also-failed] ${e.message}`; throw e }
    }
    try {
      // masterAudio only ever cuts the TAIL (trimToEndOfSpeech) and re-levels;
      // the head is untouched, so timings measured on the raw render still
      // describe the mastered clip.
      const { buffer, durationMs } = await masterAudio(audioBuffer, ttsText)
      return { buffer, durationMs, wordBoundaries, wordTimings }
    } catch (e) {
      // Empty/corrupt TTS buffer (buflen=0) usually means a cross-language voice
      // mismatch (e.g. an English voice handed non-English text) — keep prov/voice
      // /buflen so the failure is self-diagnosing.
      e.message = `[STAGE=master prov=${provider} voice=${activeVoice?.voice_id} lang=${identityLanguage} cue=${cue} buflen=${audioBuffer ? audioBuffer.length : -1}] ${e.message}`
      throw e
    }
  }

  // ── RENDER ONCE, SAMPLE FOR THE REPORT ───────────────────────────────────
  // Same as /generate: the run's graduated sampler listens to some pod clips
  // and records what it heard; it never vetoes or re-renders listening content
  // (Tom, 2026-09-28). /generate-pods calls veracity.startCourse() so pods take
  // part in the run's graduated sampling.
  //
  // Checked against ttsText, not text: the " … " pause cue is what the voice
  // was actually asked to say, and it is the canonical text stored below.
  const gated = await veracity.renderChecked({
    render: renderAndMaster,
    expectedText: ttsText,
    language: identityLanguage,
    stats: podVeracityStats,
    logger,
    meta: { courseCode, role, voiceId: activeVoice?.voice_id, sentenceId: sentenceId || null, track: track || null, originalText: text },
  })
  if (!gated.published) {
    throw new Error(`[STAGE=veracity] quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer}, heard ${JSON.stringify(String(gated.verdict?.decode || '').slice(0, 60))})`)
  }
  const { buffer: masteredBuffer, durationMs, wordBoundaries, wordTimings } = gated
  voice = activeVoice  // course_audio row records the voice that actually produced the clip

  const audioId = uuidv4().toUpperCase()
  const s3Key = `mastered/${audioId}.mp3`
  // Retry the upload: after a long TTS synthesis the pooled S3 socket can
  // come back with a transient ECONNRESET — losing a paid render to that is
  // worse than a second attempt on a fresh connection.
  for (let attempt = 1; ; attempt++) {
    try {
      await s3.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: s3Key,
        Body: masteredBuffer,
        ContentType: 'audio/mpeg',
        CacheControl: AUDIO_CACHE_CONTROL,
      }))
      break
    } catch (e) {
      if (attempt >= 3) { e.message = `[STAGE=s3 after ${attempt} attempts] ${e.message}`; throw e }
      await new Promise((r) => setTimeout(r, 600 * attempt))
    }
  }

  const { data: inserted, error: insertError } = await supabase
    .from('course_audio')
    .upsert({
      course_code: courseCode,
      text: ttsText,
      text_normalized: normalizeForAudio(ttsText),
      language: identityLanguage,
      role,
      // The voice that actually produced the clip, canonically spelt. The raw
      // id above is what the provider was handed; this is what the identity is.
      voice_id: canonicalClipVoiceId(voice.voice_id, voice.provider || provider),
      origin: 'tts',
      s3_key: s3Key,
      duration_ms: durationMs,
      word_boundaries: wordBoundaries && wordBoundaries.length ? wordBoundaries : null,
      // Inserted with NO timings on purpose — the follow-up update below
      // writes them only once the row is known to hold OUR bytes.
      word_timings: null,
      // The gate's verdict travels WITH the clip — see the same call in
      // /generate. Three-state: true/false/NULL-for-not-sampled.
      ...veracity.verdictColumns(gated.verdict, {
        checker: 'phase8-generate-pods',
        attempts: gated.attempts,
      }),
    }, {
      onConflict: 'course_code,text_normalized,language,role,voice_id',
    })
    .select('id, s3_key')
    .single()

  if (insertError) throw new Error(`course_audio insert failed: ${insertError.message}`)

  // Word timings are written ONLY after the row is known to hold the bytes
  // they were measured on. The function course_audio_link_canonical_clip exists
  // in the DB and, if ever wired as a BEFORE INSERT trigger, would point a
  // brand-new row at the estate's canonical bytes for this line instead of the
  // ones just rendered (as of 2026-09-12 NO trigger on course_audio calls it —
  // verified against pg_trigger — but the insert path must not assume that).
  // Timings from our render do not describe other bytes. So: insert without
  // timings, then update them iff the row came back with the key we uploaded.
  // If that update fails the row simply has NO timings (the app treats NULL as
  // none) — never WRONG timings. Wrong timings are worse than none (Tom,
  // 2026-09-12; cold-verify #411).
  const timingsColumn = toWordTimingsColumn(wordTimings)
  if (timingsColumn && inserted && inserted.s3_key === s3Key) {
    const { error: wtErr } = await supabase
      .from('course_audio')
      .update({ word_timings: timingsColumn })
      .eq('id', inserted.id)
      .eq('s3_key', s3Key)   // the bytes must still be ours at write time
    if (wtErr) logger.warn(`[Pods] clip ${inserted.id} minted without word_timings (update failed): ${wtErr.message}`)
  } else if (timingsColumn && inserted) {
    logger.info(`[Pods] clip ${inserted.id} holds bytes other than this render (${inserted.s3_key}) — word_timings not written`)
  }
  return { id: inserted.id, reused: false, bytes: masteredBuffer.length, chars: text.length }
}

/**
 * Load pod(s) + their sentences for a course. If podIds specified, filter.
 */
async function loadPodsForPlan(courseCode, podIds) {
  let podQuery = supabase.from('listening_pods').select('*').eq('course_code', courseCode)
  if (podIds && podIds.length) podQuery = podQuery.in('id', podIds)
  const { data: loaded, error: podsErr } = await podQuery
  if (podsErr) throw new Error(`load pods: ${podsErr.message}`)
  // A retired pod is never rendered for any language (Tom, 2026-09-27: the Method pod
  // "should be removed from the canonical pods as well") — asked for by id or not.
  const pods = (loaded || []).filter(p => {
    if (!isRetiredPod(p.slug || p.id)) return true
    logger.info(`[Pods] ${p.id} is a retired pod — not planned, not rendered`)
    return false
  })

  // Load sentences for these pods in one go
  if (!pods || pods.length === 0) return []
  const { data: sentences, error: sErr } = await supabase
    .from('listening_pod_sentences')
    .select('*')
    .in('pod_id', pods.map(p => p.id))
    .order('pod_id').order('global_order')
  if (sErr) throw new Error(`load sentences: ${sErr.message}`)

  const byPod = {}
  for (const p of pods) byPod[p.id] = { ...p, sentences: [] }
  for (const s of sentences) byPod[s.pod_id]?.sentences.push(s)
  return Object.values(byPod)
}

/**
 * Get the course's known/target languages + known voice config.
 */
async function getCourseContext(courseCode) {
  const { data: course, error } = await supabase
    .from('courses').select('known_lang, target_lang, voice_config').eq('course_code', courseCode).single()
  if (error) throw new Error(`course not found: ${error.message}`)
  // Resolved, not stored: pod known-side audio is a render, and a render takes
  // the language's cast voice (Tom's ruling, 2026-08-29).
  const vc = await voiceConfigService.resolveVoiceConfig({
    voiceConfig: course.voice_config, course: { ...course, course_code: courseCode }, courseCode,
  }) || {}
  const knownVoiceRaw = vc.voices?.known || {}
  // THE LAB CASTS THE KNOWN SIDE (Tom, 2026-09-13 14:43Z): "If we do not have
  // any recordings we use the Cartesia clones to fill in any gaps. It is my
  // voice from now on for Cartesia clones. And there is a female voice already
  // chosen if we need any female voice clips. The voices for English have been
  // cast in the voice lab." So the known-language cast is read here, by gender,
  // straight from voice_language_roles — never hardcoded — and it is what a pod
  // line renders on when its own cast is a human with no recording of that line.
  const knownCast = await knownCastByGender({ ...course, course_code: courseCode })
  // voice_id stays RAW here: this object is handed to the TTS providers, which
  // want their own spelling. The canonical spelling is composed at the DB
  // boundary in generatePodAudio.
  //
  // NO AZURE DEFAULT. This used to fall to 'en-GB-SoniaNeural' whenever the
  // resolved known voice was empty — which is exactly the state of every
  // human-recorded Welsh course, whose known role the cast rightly declines to
  // speak over — so an English known side landed on Azure silently while a lab
  // cast existed. Now: the resolved voice if there is one, else the lab's cast
  // for the known language at the role's gender, else nothing — and a render
  // with nothing fails loudly at generatePodAudio rather than on a voice nobody
  // chose.
  const resolvedId = knownVoiceRaw.voiceId || knownVoiceRaw.voice_id || null
  const gender = knownVoiceRaw.gender || (knownCast.f ? 'f' : 'm')
  // Bare id for the provider, as pod casts spell theirs: a lab-cast voice
  // arrives here as 'cartesia_<uuid>' and Cartesia refuses that spelling.
  const knownVoice = resolvedId && knownVoiceRaw.provider !== 'human'
    ? { voice_id: String(resolvedId).replace(POD_PROVIDER_PREFIX, ''), provider: knownVoiceRaw.provider || 'azure', gender }
    : (knownCast[gender] || knownCast.m || knownCast.f || null)
  return {
    knownLang: course.known_lang,
    targetLang: course.target_lang,
    knownVoice,
    knownCast,
    voiceConfig: vc,  // raw voice_config — pickAzureFallbackVoice reads role voices for the Azure safety net
  }
}

/**
 * The Voice Lab's cast for a course's KNOWN language, one voice per gender:
 * `{ m: {voice_id, provider, gender, name} | null, f: … }`. Read from
 * voice_language_roles (phrase slot, rank 0 winning, backup only when the
 * primary is unusable — pickCastVoice's own rule) through the same cached load
 * voice-config-service uses, keyed on the course's known DIALECT entity.
 */
const POD_PROVIDER_PREFIX = /^(cartesia|xai|azure|elevenlabs|google)_/
async function knownCastByGender(course) {
  const out = { m: null, f: null }
  let cast
  try { cast = await voiceConfigService.loadCast() } catch (e) { return out }
  if (!cast || !cast.roles || !cast.roles.length) return out
  const language = castKeyForCourse(course, 'known')
  if (!language) return out
  const voiceById = new Map((cast.voices || []).map(v => [v.voice_id, v]))
  for (const gender of ['m', 'f']) {
    const pick = pickCastVoice(cast.roles, voiceById, language, gender, 'phrase')
    if (!pick) continue
    const provider = providerOfVoice(pick.voice) || null
    out[gender] = {
      // BARE provider id, as every pod cast entry spells it and as the provider
      // wants it — the lab row holds the estate spelling ('cartesia_<uuid>'),
      // and Cartesia refuses that as "voice ID must be a valid UUID" (seen
      // 2026-09-13). The canonical spelling is put back at the DB boundary by
      // canonicalClipVoiceId, exactly as for a pod speaker's own entry.
      voice_id: String(pick.voice.voice_id).replace(POD_PROVIDER_PREFIX, ''),
      provider,
      gender,
      name: pick.voice.display_name || pick.voice.human_name || pick.voice.voice_id,
      castFrom: { slot: 'phrase', language, gender, rank: pick.rank },
    }
  }
  return out
}

/**
 * The voice a pod line's KNOWN track renders on, if it has to render at all.
 *
 * The pod's own cast first (per speaker). A speaker cast to a HUMAN on the
 * known track — every Welsh pod casts Aran and Catrin on both tracks — has no
 * synthesiser behind it: where a recording exists the reuse read finds it
 * before this voice is ever consulted, and where none exists the line renders
 * on the lab's cast for the known language at the SPEAKER's gender (Tom,
 * 2026-09-13: Cartesia clones fill the gaps; male on his clone, female on the
 * chosen female voice). A pod with no cast entry falls to the course context,
 * which is the same lab cast at the role's gender.
 */
function podKnownRenderVoice(pod, sentence, ctx) {
  const own = resolvePodSpeakerVoice(pod.speakers, sentence.speaker, 'known')
  if (own && own.provider !== 'human') return own
  const gender = own && (own.gender === 'm' || own.gender === 'f') ? own.gender : null
  const cast = ctx.knownCast || {}
  if (gender && cast[gender]) return cast[gender]
  if (!gender && ctx.knownVoice) return ctx.knownVoice
  return cast.m || cast.f || ctx.knownVoice || null
}

// =============================================================================
// GET /plan-pods/:courseCode — what pod audio needs generating
// =============================================================================

app.get('/plan-pods/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const podIds = req.query.pods ? req.query.pods.split(',') : null
    const roles = req.query.roles ? req.query.roles.split(',') : ['target', 'known']

    const ctx = await getCourseContext(courseCode)
    const pods = await loadPodsForPlan(courseCode, podIds)

    // Surfaced here too, so the uncast-speaker refusal is visible from the plan
    // rather than only when you try to render. Advisory in /plan-pods (which
    // spends nothing); the refusal itself lives in /generate-pods.
    const uncastSpeakers = podApprovals.findUncastSpeakers(pods)

    const podPlans = []
    let totalChars = 0
    let totalMissing = 0
    let totalLink = 0
    let totalRender = 0

    let totalBlockedTarget = 0

    for (const pod of pods) {
      const missing = { target: [], known: [] }
      let blockedTarget = 0
      for (const s of pod.sentences) {
        if (roles.includes('target') && !s.target_audio_id) {
          // TEXT APPROVAL GATE (A-109). Gate the estimate exactly as the render
          // gates it — an estimate that promises clips /generate-pods then
          // refuses is a confusing lie about what a run will cost.
          if (!podTextApproval.targetTextRenderable(s)) {
            blockedTarget++
          } else {
            const voice = resolvePodSpeakerVoice(pod.speakers, s.speaker, 'target')
            missing.target.push({ id: s.id, speaker: s.speaker, voice_id: voice?.voice_id, chars: (s.target_text || '').length, text: s.target_text })
          }
        }
        if (roles.includes('known') && !s.known_audio_id) {
          const voice = podKnownRenderVoice(pod, s, ctx)
          missing.known.push({ id: s.id, speaker: s.speaker, voice_id: voice?.voice_id, provider: voice?.provider, chars: (s.known_text || '').length, text: s.known_text })
        }
      }

      // LINK before RENDER (Tom, 2026-09-13). A "missing" id is not a render:
      // it is a pointer nobody has written yet. The plan runs the same estate-
      // wide read the run will, and reports the two halves apart, with cost on
      // the render half only. Read-only — nothing is linked here.
      const links = { target: [], known: [] }
      const renders = { target: [], known: [] }
      for (const track of ['target', 'known']) {
        const sibling = await siblingPodClipIds(courseCode, pod.slug, track)
        const language = track === 'target' ? ctx.targetLang : ctx.knownLang
        const role = track === 'target' ? 'target1' : 'known'
        for (const m of missing[track]) {
          const found = await findAudioRowForClip(courseCode, podTtsText(m.text), canonicalLanguage(language), m.voice_id, {
            scope: 'language', altTexts: [m.text], shareVoices: track === 'known', preferIds: sibling.ids,
          })
          if (found) {
            links[track].push({ id: m.id, speaker: m.speaker, text: m.text, clip_id: found.id, clip_owner: found.course_code, clip_voice: found.voice_id, clip_role: found.role, clip_text: found.text, served_by_sibling: sibling.ids.has(found.id) })
          } else {
            renders[track].push(m)
          }
        }
      }
      const renderChars = renders.target.reduce((a, b) => a + b.chars, 0) + renders.known.reduce((a, b) => a + b.chars, 0)
      podPlans.push({
        pod_id: pod.id,
        title: pod.title,
        pod_type: pod.pod_type,
        total_sentences: pod.sentences.length,
        sentences_needing_target: missing.target.length,
        sentences_needing_known: missing.known.length,
        link: { target: links.target.length, known: links.known.length, lines: [...links.target.map(l => ({ track: 'target', ...l })), ...links.known.map(l => ({ track: 'known', ...l }))] },
        render: { target: renders.target.length, known: renders.known.length, lines: [...renders.target.map(r => ({ track: 'target', ...r })), ...renders.known.map(r => ({ track: 'known', ...r }))] },
        blocked_unapproved_target: blockedTarget,
        chars: renderChars,
        estimated_cost_usd: +(renderChars * POD_CHARS_TO_COST).toFixed(4),
        distinct_speakers: [...new Set(pod.sentences.map(s => s.speaker))],
      })
      totalChars += renderChars
      totalMissing += missing.target.length + missing.known.length
      totalLink += links.target.length + links.known.length
      totalRender += renders.target.length + renders.known.length
      totalBlockedTarget += blockedTarget
    }

    res.json({
      course_code: courseCode,
      course_context: { known_lang: ctx.knownLang, target_lang: ctx.targetLang, known_voice: ctx.knownVoice, known_cast: ctx.knownCast },
      roles,
      total_missing: totalMissing,
      // Missing ids the run will LINK to a clip the estate already holds (no
      // render, no cost) versus the ones only a render can answer.
      total_clips_to_link: totalLink,
      total_clips_to_generate: totalRender,
      total_chars: totalChars,
      estimated_cost_usd: +(totalChars * POD_CHARS_TO_COST).toFixed(4),
      // Target clips this plan does NOT promise, because their words are still
      // unapproved drafts (A-109). Excluded from the counts and the cost above.
      blocked_unapproved_target: totalBlockedTarget,
      pods: podPlans,
      uncast_speakers: uncastSpeakers,
      blocked_by_uncast_speakers: uncastSpeakers.length > 0,
    })
  } catch (err) {
    logger.error(`[Pods /plan-pods] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// =============================================================================
// POST /generate-pods/:courseCode — actually generate missing audio
// =============================================================================
// Body: { pod_ids?: string[], roles?: ('target'|'known')[], concurrency?: number,
//         sample_limit?: number }
// Default: all pods for the course, both roles, concurrency=5.
//
// SAMPLE-FIRST HARD GATE (Tom's ruling, 2026-08-07). Two modes, and the run
// says which one it is in its first log line:
//
//   SAMPLE — body.sample_limit is a positive integer (capped at
//     POD_SAMPLE_LIMIT_MAX server-side). Skips the approval check and TRUNCATES
//     the work queue to that many clips, picking distinct voices first so the
//     sample actually exercises the casting you are being asked to approve.
//     Always allowed: without it the gate would be unopenable.
//
//   BULK — anything else, INCLUDING a run narrowed by pod_ids or roles. Refused
//     with HTTP 409 unless app_config.pod_voice_approvals holds an approval for
//     this course whose cast_fingerprint equals the live casting. Recast the
//     course and the fingerprint moves, so a stale approval stops counting on
//     its own (services/pod-voice-approvals.cjs; tests alongside it).
//
// Why: 16 eng_for_* courses are cast with Chinese voices on English targets
// right now (docs/pods/pod-redo-scope-2026-08-07.md §4a). A bulk run on that
// casting fails 100% and burns ~19 hours of whisper for nothing.

const POD_SAMPLE_LIMIT_MAX = 10
const podApprovals = require('../pod-voice-approvals.cjs')
const podPicks = require('../pod-voice-picks.cjs')

// TEXT approval gate (Tom's A-109 ruling, 2026-08-16). The voice gate above says
// the voices sound right; it says nothing about whether the WORDS are finished.
// This one refuses the target track of any line still marked as an unread draft
// unless a verifier has approved it. Applies in BULK and SAMPLE alike, never
// touches the known track, and never fails a run — blocked lines are counted and
// reported. See services/pod-text-approval.cjs.
const podTextApproval = require('../pod-text-approval.cjs')

app.post('/generate-pods/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const body = req.body || {}
    const podIds = body.pod_ids || null
    const roles = body.roles || ['target', 'known']
    // LINK-ONLY (Tom, 2026-09-13): write pointers to clips the estate already
    // holds and REFUSE to render the remainder, which comes back by id and text.
    // Renders nothing, so the voice-approval gate (which approves a CAST) has
    // nothing to approve and is not consulted; the human-voice and text gates
    // are about synthesis and never reached.
    const linkOnly = body.link_only === true

    // --- Mode resolution ----------------------------------------------------
    const modeDecision = podApprovals.parseSampleLimit(body.sample_limit, POD_SAMPLE_LIMIT_MAX)
    if (modeDecision.mode === 'error') return res.status(400).json({ error: modeDecision.message })
    const sampleLimit = modeDecision.mode === 'sample' ? modeDecision.limit : null

    if (linkOnly) {
      logger.info(`[Pods] LINK-ONLY mode ${courseCode}: pointers to existing clips only, no render, approval check not needed`)
    } else if (sampleLimit === null) {
      const gate = await podApprovals.checkApproval(supabase, courseCode)
      if (!gate.ok) {
        logger.warn(`[Pods] BULK REFUSED ${courseCode}: ${gate.reason} (live cast ${gate.live_fingerprint})`)
        return res.status(409).json({
          error: 'pod_voices_not_approved',
          reason: gate.reason,
          message: gate.message,
          course_code: courseCode,
          live_cast_fingerprint: gate.live_fingerprint,
          approval: gate.approval,
          sample_first: {
            how: `POST /generate-pods/${courseCode} with {"sample_limit": 5}`,
            max: POD_SAMPLE_LIMIT_MAX,
          },
        })
      }
      logger.info(`[Pods] BULK mode ${courseCode}: approved by ${gate.approval.approved_by} at ${gate.approval.approved_at}, cast ${gate.live_fingerprint}`)
    } else {
      logger.info(`[Pods] SAMPLE mode ${courseCode}: limit ${sampleLimit} clip(s), approval check skipped`)
    }
    // Cap fan-out: xAI TTS is flaky under heavy concurrency, so clamp to a
    // small safe ceiling (POD_GEN_CONCURRENCY_MAX) regardless of caller input.
    const concurrency = Math.max(1, Math.min(POD_GEN_CONCURRENCY_MAX, body.concurrency || POD_GEN_CONCURRENCY_DEFAULT))

    const ctx = await getCourseContext(courseCode)

    // Pod clips go through the same pre-publish veracity gate and the same
    // graduated sampler as course audio (generatePodAudio). Announce and start
    // the course here so pods bank trust in the run alongside /generate rather
    // than each clip landing on whatever counter the last run left behind.
    podVeracityStats = veracity.newStats()
    veracity.announceStatus(logger)
    const podSampleRate = veracity.startCourse(courseCode)
    logger.info(`[audio-veracity] ${courseCode}: Whisper hears ${veracity.sampleRateLabel(podSampleRate.rate)} pod clips to start, relaxing by tens while clean, never Welsh, record-only (Tom, r-2026-11-07)`)

    // Optional per-run voice overrides. Useful when you want pod audio to use
    // a different provider (e.g. xAI) than the course's canonical voice_config.
    // Shape: { voice_id: string, provider: 'xai'|'azure'|'elevenlabs', gender?: string }
    if (body.known_voice) {
      ctx.knownVoice = { ...ctx.knownVoice, ...body.known_voice }
      logger.info(`[Pods] Known voice override: ${JSON.stringify(ctx.knownVoice)}`)
    }

    const pods = await loadPodsForPlan(courseCode, podIds)

    // UNCAST-SPEAKER HARD GATE (Tom's ruling, 2026-08-14 — the Thai cast gap).
    // Runs in BOTH modes, and BEFORE any spend: a speaker label that appears in
    // the sentence rows but has no key in listening_pods.speakers resolves to
    // speakers._default in resolvePodSpeakerVoice() and renders on the wrong
    // voice, silently. Sample mode is not exempt — a sample that renders an
    // uncast role on the default voice is precisely the thing being approved by
    // mistake. General check, no per-course special cases.
    const uncast = podApprovals.findUncastSpeakers(pods)
    if (uncast.length) {
      logger.warn(`[Pods] UNCAST SPEAKERS REFUSED ${courseCode}: ${uncast.map(u => `${u.speaker}×${u.lines}`).join(', ')}`)
      return res.status(409).json({
        error: 'pod_speakers_uncast',
        course_code: courseCode,
        message: podApprovals.describeUncastSpeakers(uncast),
        uncast_speakers: uncast,
      })
    }

    // ── THE PER-LANGUAGE PICK GATE (Tom's ruling, 2026-09-19) ──────────────
    //
    //   "But I want to choose proper voices for them. I listened to the Italian
    //    one on the plane yesterday and the female Italian voice was a shocker.
    //    So I am going to choose all the voices carefully myself. We CAN do all
    //    the translations and leave the pod TTS as pending."
    //
    // Pods are per LANGUAGE, not per course, so the pick is too: no bulk pod
    // audio renders in a language whose pod voice Tom has not chosen, and none
    // renders when the pod has since been cast off that choice. SAMPLE mode is
    // deliberately exempt — the sample is how the pick gets made by ear, and a
    // gate you cannot open is a wall.
    //
    // LINK-ONLY renders nothing, so it has no voice decision to hold up.
    //
    // The pick is made in the POD VOICES lane of the Voice Lab and stored in
    // app_config.pod_voice_picks (services/pod-voice-picks.cjs). pod-sync casts
    // through the same record, so a picked language reaching this gate refused
    // means the pod really is cast on something else.
    //
    // Required lazily: tools/pod-sync.cjs runs dotenv at import and builds its
    // own Supabase client on first use, and phase8 must not pay either at boot.
    if (!linkOnly && sampleLimit === null) {
      const { loadVoicePools, poolKeysForCourse } = require('../../tools/pod-sync.cjs')
      const { data: courseRow } = await supabase
        .from('courses').select('course_code, target_lang, known_lang, voice_pool_key')
        .eq('course_code', courseCode).maybeSingle()
      if (!courseRow) throw new Error(`no courses row for ${courseCode}`)
      const [pools, picks] = await Promise.all([loadVoicePools(), podPicks.loadPicks(supabase)])
      const keys = poolKeysForCourse(pools, courseRow)
      const required = podPicks.requiredPicks(pods, {
        targetLanguage: keys.target, knownLanguage: keys.known, roles,
      })
      const verdict = podPicks.evaluatePicks(picks, required)
      if (!verdict.ok) {
        logger.warn(`[Pods] PICK REFUSED ${courseCode}: ${verdict.reason} `
          + `(${[...verdict.missing, ...verdict.drifted].map((m) => `${m.language}/${m.gender}`).join(', ')})`)
        return res.status(409).json({
          error: 'pod_voices_not_picked',
          reason: verdict.reason,
          message: verdict.message,
          course_code: courseCode,
          languages: { target: keys.target, known: keys.known },
          missing_picks: verdict.missing.map(({ track, language, gender }) => ({ track, language, gender })),
          // speaker/pod named: drift is per SPEAKER, so "which one" is the
          // first thing the operator needs.
          drifted_picks: verdict.drifted.map(({ track, language, gender, speaker, pod, picked, live }) => ({ track, language, gender, speaker, pod, picked, live })),
          pick_here: 'the POD VOICES lane of the Voice Lab (/admin/labs/voice)',
          sample_first: { how: `POST /generate-pods/${courseCode} with {"sample_limit": 5}`, max: POD_SAMPLE_LIMIT_MAX },
        })
      }
      logger.info(`[Pods] PICK ok ${courseCode}: ${required.map((r) => `${r.language}/${r.gender}`).join(', ')}`)

      // ── THE ONE-TEXT-PER-LANGUAGE GATE (Tom's ruling, 2026-09-20) ────────
      // "All pods will be exactly the same for the language." The store makes a
      // fork impossible; this refuses to SPEND on one that predates the store.
      // Same exemptions as the pick gate above: sample and link-only never reach
      // here, and a language with no canonical text yet is not refused.
      const podLangText = require('../shared/pod-language-text.cjs')
      for (const pod of pods) {
        const facts = await podLangText.readLanguageTextFacts(supabase, courseCode, pod.id)
        const refusal = podLangText.languageTextRefusal(facts)
        if (refusal) {
          logger.warn(`[Pods] TEXT REFUSED ${courseCode}: ${refusal.reason}`)
          return res.status(409).json({
            error: refusal.reason,
            course_code: courseCode,
            pod_id: pod.id,
            target_lang: facts.targetLang,
            lines_off_canon: facts.offCanon,
            message: refusal.message,
          })
        }
      }
    }

    // LANGUAGE-LEVEL REUSE FOR EVERY POD (Tom, 2026-09-13). No canon ceremony,
    // no slug gate: every line's reuse read is estate-wide by language (see
    // findAudioRowForClip). What the run carries per pod and track is the set of
    // clips LIVE sibling pods of the same slug already serve, as a preference
    // among equal matches — and their split-play ids, so a relinked known line
    // can take those along.
    const siblingByPodTrack = new Map()
    for (const pod of pods) {
      for (const track of ['target', 'known']) {
        if (!roles.includes(track)) continue
        siblingByPodTrack.set(`${pod.id}|${track}`, await siblingPodClipIds(courseCode, pod.slug, track))
      }
    }

    // Build a flat work queue: each item is one audio clip to link or generate.
    const workQueue = []
    for (const pod of pods) {
      for (const s of pod.sentences) {
        if (roles.includes('target') && !s.target_audio_id) {
          workQueue.push({
            kind: 'target',
            sentence_id: s.id,
            speaker: s.speaker,
            pod_id: pod.id,
            text: s.target_text,
            language: ctx.targetLang,
            role: 'target1',
            voice: resolvePodSpeakerVoice(pod.speakers, s.speaker, 'target'),
            link_column: 'target_audio_id',
            sibling: siblingByPodTrack.get(`${pod.id}|target`),
          })
        }
        if (roles.includes('known') && !s.known_audio_id) {
          workQueue.push({
            kind: 'known',
            sentence_id: s.id,
            speaker: s.speaker,
            pod_id: pod.id,
            text: s.known_text,
            language: ctx.knownLang,
            role: 'known',
            voice: podKnownRenderVoice(pod, s, ctx),
            link_column: 'known_audio_id',
            has_sentence_ids: Array.isArray(s.sentence_known_audio_ids) && s.sentence_known_audio_ids.length > 0,
            sibling: siblingByPodTrack.get(`${pod.id}|known`),
          })
        }
      }
    }

    // TEXT APPROVAL GATE (Tom's A-109 ruling, 2026-08-16). Withhold the target
    // track of any line whose words are not settled — still a machine-written
    // draft, and not yet approved by a verifier. Applied BEFORE sample
    // truncation, so a sample cannot render words a bulk run would refuse.
    const sentencesById = podTextApproval.indexSentences(pods.flatMap(p => p.sentences))
    const textGate = podTextApproval.partitionWorkQueue(workQueue, sentencesById)
    const blockedUnapprovedTarget = textGate.blocked.length
    if (blockedUnapprovedTarget) {
      workQueue.length = 0
      workQueue.push(...textGate.allowed)
      logger.warn(`[Pods] TEXT GATE ${courseCode}: ${blockedUnapprovedTarget} target clip(s) withheld — unapproved draft target_text (verify with tools/pods/verify-pod-text.cjs)`)
    }

    // SAMPLE truncation. Take the first clip of each distinct
    // (voice, provider, track) before any second clip of a voice already
    // covered — a 5-clip sample that happened to be five lines from one
    // character would approve nothing about the rest of the cast.
    const queuedBeforeSample = workQueue.length
    if (sampleLimit !== null && !linkOnly) {
      const sample = podApprovals.selectSample(workQueue, sampleLimit)
      workQueue.length = 0
      workQueue.push(...sample)
      logger.info(`[Pods] SAMPLE ${courseCode}: truncated ${queuedBeforeSample} → ${workQueue.length} clip(s)`)
    }

    const modeName = linkOnly ? 'LINK-ONLY' : sampleLimit === null ? 'BULK' : 'SAMPLE'
    logger.info(`[Pods] ${modeName} ${courseCode}: ${workQueue.length} clips queued across ${pods.length} pod(s) at concurrency ${concurrency}`)

    const startMs = Date.now()
    let generated = 0, reused = 0, failed = 0, reusedCrossCourse = 0, unmatchedCount = 0, sentenceIdsCopied = 0, driftSkipped = 0
    const errors = []
    const unmatched = []
    const linked = []

    // Simple parallel batch processor — process `concurrency` items at a time
    async function worker(items) {
      for (const item of items) {
        try {
          const result = await generatePodAudio({
            courseCode,
            text: item.text,
            language: item.language,
            role: item.role,
            voice: item.voice,
            ctx,                  // enables Azure fallback when xAI fails
            track: item.kind,     // 'target' | 'known'
            sentenceId: item.sentence_id,
            preferIds: item.sibling ? item.sibling.ids : null,
            linkOnly,
          })
          if (result.unmatched) {
            unmatchedCount++
            unmatched.push({ sentence_id: item.sentence_id, kind: item.kind, speaker: item.speaker, text: item.text })
            continue
          }

          // Link the audio onto the pod sentence — with a BEFORE-STATE
          // assertion: the column must still be null at write time. The queue
          // was built from a read seconds ago; a row another process filled in
          // between is skipped and counted, never overwritten.
          const patch = { [item.link_column]: result.id }
          // Split-play ids ride along with a KNOWN clip a live sibling pod
          // already serves (their clips are checked real below), and only onto
          // a row that has none of its own.
          const siblingSentenceIds = item.kind === 'known' && !item.has_sentence_ids && item.sibling
            ? item.sibling.sentenceIdsByClip.get(result.id) : null
          if (siblingSentenceIds) {
            const { data: real, error: realErr } = await supabase
              .from('course_audio').select('id, s3_key').in('id', siblingSentenceIds)
            const realIds = new Set((real || []).filter(r => r.s3_key && !String(r.s3_key).startsWith('pending/')).map(r => r.id))
            if (!realErr && siblingSentenceIds.every(id => realIds.has(id))) patch.sentence_known_audio_ids = siblingSentenceIds
          }
          const { data: written, error: linkErr } = await supabase
            .from('listening_pod_sentences')
            .update(patch)
            .eq('id', item.sentence_id)
            .is(item.link_column, null)
            .select('id')
          if (linkErr) throw new Error(`link: ${linkErr.message}`)
          if (!written || !written.length) {
            driftSkipped++
            logger.warn(`[Pods] ${item.sentence_id} ${item.kind}: ${item.link_column} no longer null at write time — left alone`)
            continue
          }
          if (patch.sentence_known_audio_ids) sentenceIdsCopied++
          linked.push({ sentence_id: item.sentence_id, kind: item.kind, clip_id: result.id, reused: !!result.reused, cross_course: !!result.crossCourse, sentence_ids_copied: !!patch.sentence_known_audio_ids })

          if (result.reused) { reused++; if (result.crossCourse) reusedCrossCourse++ } else generated++
        } catch (err) {
          failed++
          errors.push({ sentence_id: item.sentence_id, kind: item.kind, error: err.message })
          logger.warn(`[Pods] ${item.sentence_id} ${item.kind}: ${err.message}`)
        }
      }
    }

    // Distribute work across N workers (round-robin)
    const buckets = Array.from({ length: concurrency }, () => [])
    workQueue.forEach((item, i) => buckets[i % concurrency].push(item))
    await Promise.all(buckets.map(b => worker(b)))

    const elapsedMs = Date.now() - startMs
    logger.info(`[Pods] ${courseCode}: ${generated} generated, ${reused} reused (${reusedCrossCourse} from sibling courses, language-level), ${unmatchedCount} unmatched${linkOnly ? ' (link-only: not rendered)' : ''}, ${driftSkipped} skipped on drift, ${failed} failed in ${(elapsedMs / 1000).toFixed(1)}s`)

    const podVLine = veracity.formatStats(podVeracityStats)
    if (podVeracityStats.quarantined > 0 || podVeracityStats.unchecked > 0) logger.error(`[audio-veracity] ${courseCode}: ${podVLine}`)
    else logger.info(`[audio-veracity] ${courseCode}: ${podVLine}`)

    res.json({
      course_code: courseCode,
      mode: linkOnly ? 'link_only' : sampleLimit === null ? 'bulk' : 'sample',
      sample_limit: sampleLimit,
      queued_before_sample: queuedBeforeSample,
      generated,
      reused,
      reused_cross_course: reusedCrossCourse,
      // Lines no clip in the estate speaks. In link_only mode these were NOT
      // rendered and are returned in full so the caller can decide; in a render
      // mode this is always 0 (the line was rendered or it is in `errors`).
      unmatched: unmatchedCount,
      unmatched_lines: unmatched,
      sentence_known_audio_ids_copied: sentenceIdsCopied,
      skipped_on_drift: driftSkipped,
      linked,
      failed,
      // Target clips withheld because their words are not settled. Reported as
      // its own number, never as silence: a run that quietly skips 112 lines is
      // the bug this gate exists to fix, wearing a new coat.
      blocked_unapproved_target: blockedUnapprovedTarget,
      total: workQueue.length,
      elapsed_ms: elapsedMs,
      veracity: podVeracityStats,
      errors: errors.slice(0, 20),
    })
  } catch (err) {
    logger.error(`[Pods /generate-pods] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// =============================================================================
// REUSE-FIRST REGENERATION
// =============================================================================
// Tom's rule, 2026-08-07, verbatim:
//   "set aside all clips for the first 10 ROUNDS / does this voice x text x
//    lang combination exist already? / find it / then generate all missing clips"
//
// The decision logic lives in services/audio-reuse-planner.cjs (no TTS, no S3,
// unit-tested). This file supplies the two things only phase 8 owns: storage
// verification and the renderer. Nothing here deletes anything — the planner has
// no delete path at all, and neither does this.
//
//   GET  /reuse-plan/:courseCode?rounds=10   read-only, generates nothing
//   POST /reuse-apply/:courseCode            { rounds, dryRun, confirm }
//   GET  /reuse-run/:runId                   result of a finished run
// =============================================================================

const reusePlanner = require('../audio-reuse-planner.cjs')

const REUSE_ARTIFACT_DIR = path.join(__dirname, '..', '..', 'docs', 'audio-repair-2026-08-07')

const reuseRuns = new Map()   // runId -> run record (in-process; artifact on disk is durable)

// A full course is one round per is_new LEGO — fra_for_eng alone is 1,529 — so
// the old cap of 500 was below the size of a real scope, not above it. The cap
// is a runaway guard, nothing else; the thing that keeps a big scope safe is
// BANDING (fromRound), not a small ceiling.
const MAX_ROUNDS = 5000

// Upper bound on /reuse-apply concurrency. Was a hard-coded 8 inline; Tom's
// 2026-08-08 ruling is that OUR clamp should not be the binding constraint —
// the provider's rate limit should be. Configurable so a run can be driven up
// to the measured xAI ceiling without editing this file, and bounded rather
// than unbounded so a typo cannot open 10,000 sockets at a TTS provider.
const REUSE_MAX_CONCURRENCY = Math.max(1, Math.min(64,
  parseInt(process.env.REUSE_MAX_CONCURRENCY, 10) || 8))

/** HEAD an S3 object. Never throws for "missing"; a failed QUESTION is `null`. */
async function reuseHeadObject(s3Key) {
  if (!s3Key || s3Key.startsWith('pending/')) return { exists: false, size: null }
  try {
    const r = await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }))
    return { exists: true, size: r.ContentLength ?? null }
  } catch (e) {
    const code = e?.$metadata?.httpStatusCode
    if (e?.name === 'NotFound' || code === 404) return { exists: false, size: null }
    return { exists: null, size: null, error: e?.name || e?.message || 'head failed' }
  }
}

/**
 * Render ONE clip from the plan. Deliberately the same recipe /generate uses —
 * gender expansion, master, sampled report-only STT, S3, course_audio upsert —
 * and reading the COURSE text the planner supplied, never course_audio.text.
 * The precious-audio guard is honoured: a human recording at this key is never
 * overwritten.
 */
async function reuseRenderClip(courseCode, clip, stats) {
  const guardedHuman = await humanRowAtAudioKey(
    courseCode, normalizeForAudio(clip.text), clip.language, clip.role, clip.voiceId
  )
  if (guardedHuman) {
    logger.info(`[ReuseFirst] SKIP render: human recording ${guardedHuman.id} holds this key`)
    return { audioId: guardedHuman.id, s3Key: null, durationMs: null, skippedHuman: true }
  }

  const [provider, voiceName] = String(clip.voiceId).split('_', 2)
  let textForTTS = clip.text
  if ((clip.role === 'target1' || clip.role === 'target2') && genderService.hasGenderMarker(clip.text)) {
    const marker = genderService.analyzeAndExpand(clip.text, clip.language, clip.role)
    if (marker.wasModified) textForTTS = marker.expandedText
  }

  const renderAndMaster = async () => {
    let rawAudioBuffer, wordBoundaries
    if (provider === 'azure') {
      ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'azure', {
        door: { courseCode, intro: clip.role === 'presentation', voiceBound: true },
        subscriptionKey: process.env.AZURE_SPEECH_KEY,
        region: process.env.AZURE_SPEECH_REGION || 'westeurope',
        voiceName, speed: 1.0,
      }))
    } else if (provider === 'elevenlabs') {
      ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'elevenlabs', {
        door: { courseCode, intro: clip.role === 'presentation', voiceBound: true },
        apiKey: process.env.ELEVENLABS_API_KEY, voiceId: voiceName, speed: 1.0,
      }))
    } else if (provider === 'xai') {
      ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'xai', {
        door: { courseCode, intro: clip.role === 'presentation', voiceBound: true },
        voiceId: voiceName, language: toBcp47(clip.language),
      }))
    } else if (provider === 'cartesia') {
      ({ audioBuffer: rawAudioBuffer, wordBoundaries } = await ttsService.generateWithRetry(textForTTS, 'cartesia', {
        door: { courseCode, intro: clip.role === 'presentation', voiceBound: true },
        apiKey: process.env.CARTESIA_API_KEY, voiceId: voiceName, locale: toBcp47(clip.language), speed: 1.0,
      }))
    } else {
      throw new Error(`Unknown TTS provider: ${provider} (voice ${clip.voiceId})`)
    }
    const { buffer, durationMs } = await masterAudio(rawAudioBuffer, textForTTS)
    return { buffer, durationMs, wordBoundaries }
  }

  const gated = await veracity.renderChecked({
    render: renderAndMaster,
    expectedText: textForTTS,
    language: clip.language,
    stats,
    logger,
    meta: { courseCode, role: clip.role, voiceId: clip.voiceId, lego_id: clip.legoId || null, originalText: clip.text },
  })
  if (!gated.published) {
    throw new Error(`veracity gate: quarantined after ${gated.attempts} attempts (${gated.verdict?.reason}, CER ${gated.verdict?.cer})`)
  }

  const audioId = uuidv4().toUpperCase()
  const s3Key = `mastered/${audioId}.mp3`
  await s3.send(new PutObjectCommand({
    Bucket: S3_BUCKET, Key: s3Key, Body: gated.buffer,
    ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL,
  }))

  // ── THE VERSIONED, NO-HOLES SWAP ───────────────────────────────────────
  // When this render replaces a clip that already exists, it must NOT upsert
  // over the row's s3_key in place. Doing that changes the bytes behind an
  // unchanged learner ref, and `/api/audio/:id` serves
  // `max-age=31536000, immutable` — so every learner who has already played
  // the clip keeps the old audio for a YEAR, and the offline IndexedDB cache
  // (keyed by the ref string) keeps it forever. That is the documented cause
  // of "we kept replacing clips and got the same clip"
  // (docs/audio/per-clip-versioned-urls-census-2026-08-06.md).
  //
  // Instead: same row id, bumped audio_revision, history row written. The
  // learner ref becomes `<uuid>.v<N>`, which is a new URL and a new cache key
  // in both layers, and because the ROW ID never moves, no holder FK is
  // touched and the course cannot reference a missing clip at any instant.
  // The superseded S3 object is retained — nothing is ever deleted.
  const swapTargetAudioId = clip.reuseSource?.swapTargetAudioId
  if (swapTargetAudioId) {
    // Make before break: prove the new bytes are really in the bucket BEFORE
    // the row is pointed at them.
    const head = await reuseHeadObject(s3Key)
    if (!head.exists) throw new Error(`new object ${s3Key} not in bucket — refusing to swap`)

    const { data: row, error: readErr } = await supabase
      .from('course_audio')
      .select('id, course_code, s3_key, duration_ms, audio_revision')
      .eq('id', swapTargetAudioId)
      .single()
    if (readErr || !row) throw new Error(`swap target ${swapTargetAudioId} not readable: ${readErr?.message || 'no row'}`)

    const previousRevision = row.audio_revision ?? 1
    const revision = previousRevision + 1

    // History first — a swap that is not recorded is worse than one that does
    // not happen. This is the rollback ledger.
    // UPSERT, not insert. The history write and the row update below are not
    // atomic, so a run killed between them leaves a history row for revision N
    // while course_audio still says N-1. Every retry then recomputes the same
    // revision number and dies on the unique (audio_id, revision) constraint —
    // a PERMANENT poison pill, not a transient: that clip can never be
    // re-rendered again. Seen 2026-08-08, one clip per interrupted band.
    // Re-writing the row is the correct repair: previous_s3_key is unchanged
    // (the swap never landed), only the new render's details differ.
    const { error: histErr } = await supabase
      .from('course_audio_revisions')
      .upsert({
        audio_id: row.id,
        course_code: row.course_code,
        revision,
        previous_revision: previousRevision,
        previous_s3_key: row.s3_key,
        new_s3_key: s3Key,
        previous_duration_ms: row.duration_ms,
        new_duration_ms: gated.durationMs,
        source: 'reuse-first-rebuild',
        accepted_by: 'phase8 /reuse-apply',
        reason: 'rounds rebuild on the chosen voice',
      }, { onConflict: 'audio_id,revision' })
    if (histErr) throw new Error(`writing revision history: ${histErr.message}`)

    // text/text_normalized/language/role/voice_id are deliberately NOT in the
    // patch: leaving them alone keeps unique_course_audio_per_voice satisfied
    // and keeps the id stable, which is what makes this hole-free.
    const { error: swapErr } = await supabase
      .from('course_audio')
      .update({
        s3_key: s3Key,
        duration_ms: gated.durationMs,
        audio_revision: revision,
        word_boundaries: gated.wordBoundaries || null,
        origin: 'tts',
      })
      .eq('id', row.id)
    if (swapErr) throw new Error(`swapping clip ${row.id}: ${swapErr.message}`)

    logger.info(`[ReuseFirst] swapped ${row.id} -> revision ${revision} (${row.s3_key} superseded, retained)`)
    return {
      audioId: row.id, s3Key, durationMs: gated.durationMs,
      revision, previousS3Key: row.s3_key, swappedInPlace: true,
    }
  }

  const { data: inserted, error } = await supabase
    .from('course_audio')
    .upsert({
      course_code: courseCode,
      text: clip.text,
      text_normalized: normalizeForAudio(clip.text),
      language: clip.language,
      role: clip.role,
      voice_id: clip.voiceId,
      origin: 'tts',
      s3_key: s3Key,
      duration_ms: gated.durationMs,
      lego_id: clip.legoId || null,
      word_boundaries: gated.wordBoundaries || null,
    }, { onConflict: 'course_code,text_normalized,language,role,voice_id' })
    .select('id')
    .single()
  if (error) throw new Error(`course_audio upsert: ${error.message}`)

  // Presentation audio also needs its FK on course_legos — the planner's holder
  // list already carries that column, so relinkHolders covers it.
  return { audioId: inserted.id, s3Key, durationMs: gated.durationMs }
}

/**
 * Voice aliases: groups of voice_id strings a caller ASSERTS are one voice.
 * Off by default. The estate carries legacy bare ids (`eve`) alongside
 * provider-prefixed ones (`xai_eve`) and whether those are the same voice is a
 * voice-identity call, so it is opt-in per request and recorded on every clip
 * that used it.
 */
function parseVoiceAliases(raw) {
  if (!raw) return []
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed.filter(g => Array.isArray(g) && g.length > 1)
  } catch { return [] }
}

/** Courses queried FIRST as reuse sources for a given course, before the
 *  generic estate sweep. Tom, 2026-08-07: deu_for_eng is a PRIMARY source for
 *  the English known side of fra_for_eng, "not an afterthought behind a generic
 *  estate-wide lookup". Same-known-language courses rebuilt most recently. */
const PREFERRED_SOURCES = {
  fra_for_eng: ['deu_for_eng', 'spa_for_eng', 'fra_ca_for_eng'],
  deu_for_eng: ['fra_for_eng', 'spa_for_eng'],
}
/** Roles that must never be borrowed from another course. Default: intros. */
function parseFreshRoles(raw) {
  if (raw === undefined || raw === null || raw === '') return ['presentation']
  const list = Array.isArray(raw) ? raw : String(raw).split(',')
  return list.map(s => s.trim()).filter(Boolean)
}

function preferredSourcesFor(courseCode, raw) {
  if (raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (Array.isArray(parsed)) return parsed.filter(s => typeof s === 'string')
    } catch { /* fall through to the default */ }
  }
  return PREFERRED_SOURCES[courseCode] || []
}

// THE COVERAGE TABLE — a first-class deliverable, not an internal step.
// Read-only: measures which voice already has the most of what these rounds
// need, so the voice can be chosen on evidence rather than on habit.
app.get('/reuse-coverage/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const rounds = Math.max(1, Math.min(MAX_ROUNDS, parseInt(req.query.rounds, 10) || 10))
    const fromRound = Math.max(1, Math.min(rounds, parseInt(req.query.fromRound, 10) || 1))
    const voiceAliases = parseVoiceAliases(req.query.voiceAliases)
    const layers = req.query.layers ? String(req.query.layers).split(',') : undefined
    const table = await reusePlanner.buildCoverageTable(supabase, courseCode, rounds, {
      voiceAliases, fromRound,
      codeService: { getName: getLangEnglishName },
      preferredSourceCourses: preferredSourcesFor(courseCode, req.query.preferredSources),
      ...(layers ? { layers } : {}),
    })
    res.json(table)
  } catch (e) {
    logger.error(`[ReuseFirst /reuse-coverage] ${e.message}`)
    res.status(500).json({ ok: false, error: e.message })
  }
})

app.get('/reuse-plan/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const rounds = Math.max(1, Math.min(MAX_ROUNDS, parseInt(req.query.rounds, 10) || 10))
    const fromRound = Math.max(1, Math.min(rounds, parseInt(req.query.fromRound, 10) || 1))
    const voiceAliases = parseVoiceAliases(req.query.voiceAliases)
    const verifyBytes = req.query.verifyBytes !== 'false'

    const plan = await reusePlanner.buildReusePlan(supabase, courseCode, rounds, {
      voiceAliases, fromRound,
      freshRoles: parseFreshRoles(req.query.freshRoles),
      codeService: { getName: getLangEnglishName },
      preferredSourceCourses: preferredSourcesFor(courseCode, req.query.preferredSources),
    })
    if (verifyBytes) await reusePlanner.verifyPlanBytes(plan, { headObject: reuseHeadObject })

    res.json(plan)
  } catch (e) {
    logger.error(`[ReuseFirst /reuse-plan] ${e.message}`)
    res.status(500).json({ ok: false, error: e.message })
  }
})

app.post('/reuse-apply/:courseCode', async (req, res) => {
  const { courseCode } = req.params
  const rounds = Math.max(1, Math.min(MAX_ROUNDS, parseInt(req.body?.rounds, 10) || 10))
  const fromRound = Math.max(1, Math.min(rounds, parseInt(req.body?.fromRound, 10) || 1))
  const dryRun = req.body?.dryRun !== false
  const rebuild = req.body?.rebuild === true
  const voiceAliases = parseVoiceAliases(req.body?.voiceAliases)
  // Own-course clips older than this date are not a reuse source — see the long
  // note in audio-reuse-planner decideClip. A date, so the run stays idempotent.
  const distrustOwnBefore = typeof req.body?.distrustOwnBefore === 'string'
    ? req.body.distrustOwnBefore : null

  // A live run SPENDS MONEY on TTS. Typed confirmation, same shape the rest of
  // the dashboard uses for expensive/irreversible actions.
  if (!dryRun && req.body?.confirm !== courseCode) {
    return res.status(400).json({
      ok: false,
      error: `a live run renders audio and costs money — send confirm:"${courseCode}" to proceed`,
    })
  }
  if (!dryRun && currentWork.active) {
    return res.status(409).json({ ok: false, error: `phase 8 is busy (${currentWork.operation} on ${currentWork.courseCode})` })
  }

  const runId = `reuse-${courseCode}-r${fromRound === 1 ? rounds : `${fromRound}to${rounds}`}-${Date.now()}`
  const run = {
    runId, courseCode, rounds, fromRound, dryRun,
    startedAt: new Date().toISOString(), finishedAt: null,
    state: 'running', summary: null, log: null, artifactPath: null, error: null,
  }
  reuseRuns.set(runId, run)

  const execute = async () => {
    try {
      const plan = await reusePlanner.buildReusePlan(supabase, courseCode, rounds, {
        voiceAliases, rebuild, fromRound, distrustOwnBefore,
        freshRoles: parseFreshRoles(req.body?.freshRoles),
        codeService: { getName: getLangEnglishName },
        preferredSourceCourses: preferredSourcesFor(courseCode, req.body?.preferredSources),
      })
      await reusePlanner.verifyPlanBytes(plan, { headObject: reuseHeadObject })
      run.plan = { shape: plan.shape, summary: plan.summary, byLayer: plan.byLayer, estimate: plan.estimate, voices: plan.voices, bytes: plan.bytes, heard: plan.heard || null }

      const actionable = plan.clips.filter(c => c.decision !== 'SATISFIED' && c.decision !== 'BLOCKED').length
      if (!dryRun) startWork('reuse-first', courseCode, actionable)

      // newStats(), not {} — recordVerdict's UNCHECKED branch writes into
      // stats.uncheckedReasons, so a bare object throws
      // "Cannot read properties of undefined" and the clip is logged FAILED.
      // Latent until a verdict comes back unchecked, which is why it survived:
      // the checked branch only touches flat counters. It fires whenever the
      // gate is off OR whisper is unavailable — and whisper is off PATH on
      // watson-1 — so a missing binary turned every render into a failure
      // instead of an honest "published unchecked". Found 2026-08-08 by the
      // probe before the overnight run: 34 of 45 clips FAILED this way.
      const veracityStats = veracity.newStats()
      const log = await reusePlanner.applyReusePlan(supabase, plan, {
        runId,
        dryRun,
        headObject: reuseHeadObject,
        renderClip: (clip) => reuseRenderClip(courseCode, clip, veracityStats),
        // Serial by default. A 200-round scope is ~1,500 actionable clips and
        // ~4.5s each, which is two hours of wall-clock for work that has no
        // ordering constraint at all — so the caller can ask for more hands.
        // The old ceiling here was a hard-coded 8 — our own arbitrary clamp, not
        // a real constraint. Tom, 2026-08-08: "concurrency should go to the xAI
        // limits". So the bound is now a configured parameter with a sane
        // default, and the thing that should bind a run is the PROVIDER's rate
        // limit, discovered empirically, not a magic number in this file.
        concurrency: Math.max(1, Math.min(REUSE_MAX_CONCURRENCY, parseInt(req.body?.concurrency, 10) || 1)),
        onProgress: ({ clip, outcome }) => { if (!dryRun) updateWork(`${clip} [${outcome}]`, outcome !== 'failed') },
      })
      if (!dryRun) endWork()

      // Artifact: standing sweep hygiene — every decision, per clip, on disk.
      await fs.ensureDir(REUSE_ARTIFACT_DIR)
      const artifactPath = path.join(REUSE_ARTIFACT_DIR, `${courseCode}-rounds${fromRound}-${rounds}-reuse-${dryRun ? 'dryrun' : 'applied'}-log.json`)
      await fs.writeJson(artifactPath, { ...log, plan: run.plan }, { spaces: 2 })

      run.log = log
      run.summary = log.counts
      run.artifactPath = artifactPath
      run.state = 'done'
      run.finishedAt = new Date().toISOString()
      logger.info(`[ReuseFirst] ${runId} finished: ${JSON.stringify(log.counts)} (${log.errors.length} errors, ${log.deletionsPerformed} deletions)`)
    } catch (e) {
      if (!dryRun && currentWork.active) endWork()
      run.state = 'failed'
      run.error = e.message
      run.finishedAt = new Date().toISOString()
      logger.error(`[ReuseFirst] ${runId} failed: ${e.message}`)
    }
  }

  // A dry run is cheap enough to await, so the caller gets the plan straight
  // back; a live run is long and is polled from /status + /reuse-run/:runId.
  if (dryRun) {
    await execute()
    return res.json({ ok: run.state === 'done', started: false, runId, ...run })
  }
  execute()
  res.status(202).json({ ok: true, started: true, runId, courseCode, rounds, fromRound })
})

app.get('/reuse-run/:runId', (req, res) => {
  const run = reuseRuns.get(req.params.runId)
  if (!run) return res.status(404).json({ ok: false, error: `no run ${req.params.runId} in this process` })
  res.json({ ok: true, ...run })
})

// =============================================================================
// START SERVER (suppressed when require()d as a library)
// =============================================================================
// Gated on PHASE8_NO_LISTEN so other tools (e.g. the pod bulk migration's TTS
// stage) can require this file purely for its named helpers — masterAudio,
// generatePodAudio etc. — without triggering EADDRINUSE on PORT 3465.
//
// We use an explicit env-var rather than `require.main === module` because
// PM2's ProcessContainerFork loads the script via _load() and require.main
// points at PM2's wrapper, not this file — so the require.main gate would
// silently skip app.listen under PM2 and the service would crash-loop.

if (!process.env.PHASE8_NO_LISTEN) {
  app.listen(PORT, HOST, () => {
    logger.info(`Phase 8 Audio Service (v13) running on ${HOST}:${PORT}`)
    logger.info(`Supabase: ${process.env.SUPABASE_URL ? 'configured' : 'NOT configured'}`)
    logger.info(`S3 Bucket: ${S3_BUCKET}`)
  })
}

module.exports = app
// Named exports for reuse from other audio-generation paths.
module.exports.masterAudio = masterAudio
module.exports.attachClipToNullSlots = attachClipToNullSlots
module.exports.countEmptyTextSlots = countEmptyTextSlots
module.exports.findExistingAudio = findExistingAudio
module.exports.findAudioRowForClip = findAudioRowForClip
module.exports.siblingPodClipIds = siblingPodClipIds
module.exports.getCourseContext = getCourseContext
module.exports.knownCastByGender = knownCastByGender
module.exports.podKnownRenderVoice = podKnownRenderVoice
module.exports.podTtsText = podTtsText
module.exports.generatePodAudio = generatePodAudio
// Pure helper behind generatePodAudio's pause cue — exported for unit tests.
module.exports.splitPodTurnSentences = splitPodTurnSentences
module.exports.s3 = s3
module.exports.S3_BUCKET = S3_BUCKET
// Human-first FK link pass (G2 pre-pass + RPC) — the voice engine's link
// step calls this instead of the bare RPC so fresh human rows win links.
module.exports.linkAudioIds = linkAudioIds
// PRECIOUS-AUDIO GUARD helper (G1) — exported so the pods recording stream can
// unit-test that TTS paths refuse to write over human pod rows (additive).
module.exports.humanRowAtAudioKey = humanRowAtAudioKey
// The identity spelling of a voice — shared with the render/repair tools so a
// voice id is spelt exactly the same way in every course_audio row.
module.exports.canonicalClipVoiceId = canonicalClipVoiceId
// Exported for services/phases/regenerate-role-resume.test.cjs: the resume
// filter's whole correctness is that it compares voices, not strings.
module.exports.sameVoice = sameVoice
module.exports.findSiblingCourseClip = findSiblingCourseClip
module.exports.lookupSiblingClip = lookupSiblingClip
module.exports.useClipSource = useClipSource
module.exports.reuseSiblingIntoCourse = reuseSiblingIntoCourse
module.exports.linkClipForRender = linkClipForRender
module.exports.reuseOptsFromRequest = reuseOptsFromRequest
module.exports.siblingLookupStats = siblingLookupStats
module.exports.resolvePodSpeakerVoice = resolvePodSpeakerVoice
// Clone-once-copy-everywhere: exported so the copy-pass tool/tests can drive
// the exact same classification the live /generate and /plan routes use.
module.exports.getAudioNeeds = getAudioNeeds
module.exports.classifyEnglishCopyBucket = classifyEnglishCopyBucket
module.exports.executeCopyBucket = executeCopyBucket
module.exports.runSpendCap = runSpendCap
module.exports.resolvePassBudget = resolvePassBudget
module.exports.SMALL_PASS_BUDGET_CHARS = SMALL_PASS_BUDGET_CHARS
