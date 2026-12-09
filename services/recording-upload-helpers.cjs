// services/recording-upload-helpers.cjs
// Pure helpers for POST /api/production/:courseCode/recording/upload (production-api.cjs).
// Kept side-effect free so the upload seam's mode detection and provenance shaping
// are cheap to unit test.

/**
 * Detect a script-mode upload (new-course autocue flow).
 *
 * Script-mode takes come from the recording-optimizer script and have no
 * pre-existing course_audio identity — the server mints one. Newer clients
 * declare the mode explicitly (metadata.mode === 'script'); older clients
 * fabricated `script-N` ids client-side, which we still recognise so an open
 * tab on the old bundle keeps working.
 *
 * @param {string|null|undefined} uuid - client-sent uuid (null/absent in new script mode)
 * @param {Object} metadata - client-sent upload metadata
 * @returns {boolean}
 */
function isScriptModeUpload(uuid, metadata = {}) {
  if (metadata && metadata.mode === 'script') return true
  if (typeof uuid === 'string' && /^script-\d+$/.test(uuid)) return true
  return false
}

// recording_provenance fields: canonical camelCase name -> client snake_case name.
// Both recorder clients send snake_case; the old handler gated on camelCase and
// silently dropped every provenance record.
const PROVENANCE_FIELDS = [
  ['recordedBy', 'recorded_by'],
  ['recordedAt', 'recorded_at'],
  ['speakerNativeLanguage', 'speaker_native_language'],
  ['speakerProficiency', 'speaker_proficiency'],
  ['speakerAgeRange', 'speaker_age_range'],
  ['speakerDialect', 'speaker_dialect'],
  ['speakerRegion', 'speaker_region'],
  ['recordingLocation', 'recording_location'],
  ['recordingDevice', 'recording_device'],
  ['recordingEnvironment', 'recording_environment'],
  ['speakerConsent', 'speaker_consent'],
  ['consentFormRef', 'consent_form_ref'],
  ['usageRights', 'usage_rights'],
  ['qualityNotes', 'quality_notes'],
  ['retakeCount', 'retake_count'],
  ['sessionId', 'session_id'],
  ['mode', 'mode']
]

/**
 * Normalise a client provenance payload to camelCase keys, accepting both the
 * snake_case shape the recorders actually send and the camelCase shape the old
 * handler expected. snake_case wins when both are present.
 *
 * @param {Object} provenance - raw provenance object from the request body
 * @returns {Object} camelCase-keyed provenance (only keys that were present)
 */
function normalizeProvenance(provenance = {}) {
  const out = {}
  for (const [camel, snake] of PROVENANCE_FIELDS) {
    const value = provenance[snake] !== undefined ? provenance[snake] : provenance[camel]
    if (value !== undefined) out[camel] = value
  }
  return out
}

/**
 * Build the aligner-critical context persisted with each take.
 *
 * The live recording_provenance table has no dedicated columns for course,
 * seed/phrase identity or chunks_string (schema changes are out of scope), so
 * this object is JSON-serialised into quality_notes. chunks_string is the
 * pipe-delimited pause map align-audio.cjs --chunks consumes — without it a
 * slow-pass take cannot be aligned later.
 *
 * @param {Object} args
 * @param {string} args.courseCode
 * @param {boolean} args.isScriptMode
 * @param {Object} [args.metadata] - upload metadata (text, cadence, seedNumber, chunksString, ...)
 * @param {Object} [args.provenance] - normalised provenance (for sessionId/qualityNotes)
 * @param {string} args.s3Key - the canon key the take was stored at
 * @param {string|null} [args.rawS3Key] - the archived untouched original (raw/{UUID}.{ext}),
 *   null if the archive write failed. This is the pointer that makes a stored clip
 *   joinable back to the bytes the voice actor actually gave us.
 * @param {string|null} [args.courseAudioId] - regeneration mode: the course_audio row re-recorded
 * @param {string|null} [args.replacedS3Key] - regeneration mode: the row's previous s3_key (reversibility)
 * @param {string|null} [args.voiceId] - SERVER-resolved voice for the slot
 *   (voice_config.voices[role].voiceId; client metadata.voiceId is advisory only).
 *   The engine partitions the splice space by (voice_id, cadence); takes
 *   without it fall back to slot-role matching at read time.
 * @param {Object|null} [args.pod] - pod-mode identity (mode:'pod' uploads):
 *   { podId, sentenceId, kind: 'target'|'known'|'explainer', replacedAudioId }.
 *   replacedAudioId is the course_audio id the sentence FK pointed at before
 *   this take re-pointed it (re-records never overwrite — old row + object kept).
 *   When present, mode is 'pod' and the pod fields are added ADDITIVELY —
 *   every existing field keeps its exact name and shape.
 * @returns {Object}
 */
function buildProvenanceContext({ courseCode, isScriptMode, metadata = {}, provenance = {}, s3Key, rawS3Key = null, courseAudioId = null, replacedS3Key = null, voiceId = null, pod = null }) {
  const podFields = pod ? {
    pod_id: pod.podId || null,
    sentence_id: pod.sentenceId || null,
    kind: pod.kind || null,
    replaced_audio_id: pod.replacedAudioId || null
  } : null
  return {
    course_code: courseCode,
    mode: pod ? 'pod' : (isScriptMode ? 'script' : 'regeneration'),
    ...(podFields || {}),
    role: metadata.role || null,
    voice_id: voiceId || null,
    cadence: metadata.cadence || null,
    text: metadata.text || null,
    seed_number: metadata.seedNumber ?? null,
    lego_id: metadata.legoId || null,
    phrase_index: metadata.phraseIndex ?? null,
    covers_legos: metadata.coversLegos || null,
    chunks_string: metadata.chunksString || null,
    // The pauses the recorder's own VAD heard inside this take, in ms from its
    // start: [{ startMs, endMs }], endMs null for the final silence. The
    // speaker's own account of where the LEGO boundaries fell, kept beside the
    // chunk map the script asked for. align.cjs still measures the audio for
    // itself — this is a second, cheaper witness, not a replacement.
    chunk_boundaries_ms: Array.isArray(metadata.chunkBoundariesMs) && metadata.chunkBoundariesMs.length
      ? metadata.chunkBoundariesMs
      : null,
    script_session_id: metadata.scriptSessionId || provenance.sessionId || null,
    course_audio_id: courseAudioId,
    replaced_s3_key: replacedS3Key,
    s3_key: s3Key,
    // The untouched original this mastered clip was made from (raw/{UUID}.{ext}).
    // null when the archive write failed — an honest null, never a guessed key.
    raw_s3_key: rawS3Key,
    quality_notes: provenance.qualityNotes || null
  }
}

/**
 * Resolve the voice id a HUMAN take is stamped with, from the course's cast.
 *
 * The slot's voice is authoritative — but ONLY when a human holds it. A slot
 * still carrying its TTS voice (provider 'azure'/'xai'/...) must never lend
 * that id to a person's recording: doing so made the database claim
 * de-AT-IngridNeural sang lines a real recordist read on deu_at_for_eng, and
 * anything downstream that trusts voice_id then treats real takes as
 * machine-generated.
 *
 * Order: human slot voice > client-declared voice (advisory, used when the
 * recordist has a minted voice id but no slot assigned yet) > null.
 * A null is honest: slot-role matching still finds the take at read time.
 *
 * @param {object} args
 * @param {object|null} args.voiceConfig - courses.voice_config
 * @param {string|null} args.role - the slot being recorded ('target1' | 'target2' | ...)
 * @param {string|null} [args.clientVoiceId] - metadata.voiceId from the recorder
 * @returns {{voiceId: string|null, source: 'slot'|'client'|'none', warning: string|null}}
 */
function resolveTakeVoiceId({ voiceConfig, role, clientVoiceId = null }) {
  const slot = role ? voiceConfig?.voices?.[role] : null
  const slotIsHuman = slot?.provider === 'human' && !!slot.voiceId

  if (slotIsHuman) {
    const warning = clientVoiceId && clientVoiceId !== slot.voiceId
      ? `client voiceId ${clientVoiceId} disagrees with voice_config ${role}=${slot.voiceId} — server value wins`
      : null
    return { voiceId: slot.voiceId, source: 'slot', warning }
  }

  if (clientVoiceId) {
    return { voiceId: clientVoiceId, source: 'client', warning: null }
  }

  const warning = slot?.voiceId
    ? `slot ${role} still holds the ${slot.provider || 'tts'} voice ${slot.voiceId} — human take left unstamped rather than credited to a synthetic voice`
    : null
  return { voiceId: null, source: 'none', warning }
}

// The raw container the recorder actually sent, by MIME type: the ffmpeg input
// format (unchanged from the handler's old inline detection) plus the file
// extension and Content-Type the archived original is stored with. Unknown
// types fall back to webm — what every MediaRecorder client in the estate
// sends — rather than refusing a take over a header we don't recognise.
const RAW_FORMATS = {
  mp3: { inputFormat: 'mp3', extension: 'mp3', contentType: 'audio/mpeg' },
  wav: { inputFormat: 'wav', extension: 'wav', contentType: 'audio/wav' },
  m4a: { inputFormat: 'm4a', extension: 'm4a', contentType: 'audio/mp4' },
  ogg: { inputFormat: 'ogg', extension: 'ogg', contentType: 'audio/ogg' },
  webm: { inputFormat: 'webm', extension: 'webm', contentType: 'audio/webm' }
}

/**
 * Resolve the raw container's format from the client's mimeType.
 * @param {string} mimeType
 * @returns {{inputFormat: string, extension: string, contentType: string}}
 */
function resolveRawFormat(mimeType = 'audio/webm') {
  const mime = String(mimeType || '').toLowerCase()
  if (mime.includes('mp3') || mime.includes('mpeg')) return RAW_FORMATS.mp3
  if (mime.includes('wav')) return RAW_FORMATS.wav
  if (mime.includes('m4a') || mime.includes('mp4')) return RAW_FORMATS.m4a
  if (mime.includes('ogg')) return RAW_FORMATS.ogg
  return RAW_FORMATS.webm
}

/**
 * The archive key for a take's untouched original.
 *
 * Keyed by the SAME uuid as the mastered object (mastered/{UUID}.mp3), so the
 * join from a stored clip to its original is a string swap and needs no index:
 * raw/{UUID}.{ext}. The extension varies because the container does.
 *
 * @param {string} s3KeyUuid - the take's fresh object uuid
 * @param {string} extension
 * @returns {string}
 */
function buildRawTakeKey(s3KeyUuid, extension) {
  return `raw/${s3KeyUuid}.${extension}`
}

/**
 * Retain the raw take, THEN process it — in that order, deliberately.
 *
 * The handler refuses a take in two cases (processing failed; nothing audible
 * survived the trim) BEFORE the mastered PUT, so a bad take never orphans bytes
 * at the canon key. That ordering stays exactly as it was. What changes is that
 * the archive write happens first, because a refused take is precisely the one
 * someone will want to recover or diagnose: orphans under raw/ are wanted,
 * orphans under mastered/ are not.
 *
 * A failed archive write NEVER fails the take. It is logged loudly and the take
 * proceeds — losing a voice actor's irreplaceable read because the archive PUT
 * timed out would be worse than the problem this solves (T-20 post-mortem: the
 * originals of 107 butchered Welsh clips are gone because the raw bytes only
 * ever lived in a request-local buffer).
 *
 * @param {object} args
 * @param {Buffer} args.rawBuffer - the decoded client payload, untouched
 * @param {string} args.mimeType - client-declared container type
 * @param {string} args.s3KeyUuid - the take's fresh object uuid
 * @param {(args: {rawKey: string, buffer: Buffer, contentType: string}) => Promise<any>} args.retainRaw
 * @param {(buffer: Buffer, options: object) => Promise<{buffer: Buffer, metadata: object}>} args.processRecording
 * @param {number} [args.minTakeMs] - silent-take floor (MIN_TAKE_MS)
 * @param {'natural'|'gapped'} [args.readStyle] - 'gapped' protects a deliberately
 *   gapped read: its internal silence is the splice's cut points, never trimmed
 * @param {string} [args.audioId] - for log lines only
 * @param {object} [args.logger]
 * @returns {Promise<{rawKey: string|null, rawRetained: boolean, rawError: string|null,
 *   refused: {status: number, body: object}|null, processedBuffer: Buffer|null, audioMeta: object}>}
 */
async function retainAndProcessTake({
  rawBuffer,
  mimeType,
  s3KeyUuid,
  retainRaw,
  processRecording,
  minTakeMs = 100,
  audioId = null,
  // 'gapped' on a minimal-phrase-set take: the silence between the words is the
  // data, and the processor must not treat a short word as a click. Passed
  // straight through — this helper makes no decision about it.
  readStyle = 'natural',
  recordingDevice = null,
  voiceId = null,
  enhanceBackground = false,
  logger = console
}) {
  const { inputFormat, extension, contentType } = resolveRawFormat(mimeType)
  const candidateRawKey = buildRawTakeKey(s3KeyUuid, extension)

  // 1. Archive the original FIRST — before processing, before any refusal.
  let rawKey = null
  let rawError = null
  try {
    await retainRaw({ rawKey: candidateRawKey, buffer: rawBuffer, contentType })
    rawKey = candidateRawKey
    logger.log(`[Upload] Raw take retained at ${candidateRawKey} (${rawBuffer.length} bytes, ${contentType})`)
  } catch (err) {
    rawError = err?.message || String(err)
    logger.error(`[Upload] RAW RETENTION FAILED for ${audioId || s3KeyUuid} at ${candidateRawKey}: ${rawError} — take continues, but this original is NOT archived`)
  }

  // Remember phone capture for voice settings and the existing nightly backlog. A settings
  // filesystem failure must not lose a recorded take; this take still uses its capture evidence.
  try { require('./shared/human-enhancement-options.cjs').observeDevice(voiceId, recordingDevice) }
  catch (err) { logger.error(`[Upload] Could not save phone enhancement default: ${err.message}`) }

  // 2. Process: convert to MP3, normalise, trim silence.
  const { buffer: processedBuffer, metadata: audioMeta } = await processRecording(rawBuffer, {
    inputFormat,
    trimSilence: true,
    normalize: true,
    targetLUFS: -16,
    readStyle,
    recordingDevice,
    ...(require('./shared/post-trim-enhance.cjs').enhancerForTake({ voiceId, recordingDevice, readStyle })
      ? { enhanceTrimmed: (input, output) => require('./shared/post-trim-enhance.cjs').enhanceWav(input, output, { background: enhanceBackground }) } : {})
  })

  // 3. The two pre-existing refusals, unchanged and still before the mastered PUT.
  if (!audioMeta.processed) {
    logger.error(`[Upload] REFUSED unprocessed audio for ${audioId || s3KeyUuid}: ${audioMeta.reason}`)
    return {
      rawKey, rawRetained: rawKey !== null, rawError, processedBuffer: null, audioMeta,
      refused: {
        status: 500,
        body: {
          error: `Audio processing failed on the server, so this take was not saved: ${audioMeta.reason || 'unknown reason'}`,
          processed: false,
          rawKey
        }
      }
    }
  }

  logger.log(`[Upload] Audio processed: ${audioMeta.inputSize} -> ${audioMeta.outputSize} bytes, duration: ${audioMeta.durationMs}ms`)

  // A PROCESSING STAGE MAY NOT BE ITS OWN JUDGE.
  //
  // This guard used to read one number — the duration AFTER processing — and
  // say one thing about it: your take had no audible speech in it. On
  // 2026-08-22 that sentence was returned seventeen times in a row to a
  // recordist reading into a live microphone, because the chain had reduced
  // every take to an 834-byte stub and the stub is what got measured.
  //
  // The processor now reports what ARRIVED as well as what left. "Silent" is
  // reserved for a take that was silent; a take that came in with audio and
  // went out without it is a server fault, and is reported as one, in the
  // recordist's own terms. Both still refuse before the mastered PUT, and the
  // raw original is already archived above either way — so nothing said into
  // the microphone is lost to either branch.
  if ((!audioMeta.durationMs || audioMeta.durationMs < minTakeMs) && audioMeta.inputAudible) {
    logger.error(`[Upload] PROCESSING DESTROYED an audible take ${audioId || s3KeyUuid}: arrived at ${audioMeta.inputPeakDb}dB, left as ${audioMeta.durationMs}ms / ${audioMeta.outputSize} bytes. Raw is safe at ${rawKey}`)
    return {
      rawKey, rawRetained: rawKey !== null, rawError, processedBuffer: null, audioMeta,
      refused: {
        status: 500,
        body: {
          error: `Your take recorded fine — the server could not process it. It arrived at ${audioMeta.inputPeakDb}dB and came out empty. The original is saved and this is a fault our end, not yours.`,
          processed: true,
          serverFault: true,
          inputPeakDb: audioMeta.inputPeakDb,
          durationMs: audioMeta.durationMs || 0,
          rawKey
        }
      }
    }
  }

  if (!audioMeta.durationMs || audioMeta.durationMs < minTakeMs) {
    logger.error(`[Upload] REFUSED silent/empty take for ${audioId || s3KeyUuid}: ${audioMeta.durationMs}ms after trim, ${audioMeta.outputSize} bytes, input peak ${audioMeta.inputPeakDb}dB`)
    return {
      rawKey, rawRetained: rawKey !== null, rawError, processedBuffer: null, audioMeta,
      refused: {
        status: 422,
        body: {
          error: `This take contains no audible speech (${audioMeta.durationMs || 0}ms after silence trimming, minimum ${minTakeMs}ms), so it was not saved. Check the microphone is live and record it again.`,
          processed: true,
          silent: true,
          durationMs: audioMeta.durationMs || 0,
          rawKey
        }
      }
    }
  }

  return { rawKey, rawRetained: rawKey !== null, rawError, refused: null, processedBuffer, audioMeta }
}

// ── The upload handler's take decisions (job #582) ──────────────────────────
// Moved verbatim out of handleRecordingUpload in production-api.cjs, which keeps the route and
// calls these. production-api.cjs changes for a hundred reasons that never touch a take; these
// decide which takes are kept and how they are trimmed, so they live here, where the sample
// gate's recorder hash (services/voice-engine/sample-gate.cjs) covers them.

// What an upload with no mimeType is processed as.
const DEFAULT_UPLOAD_MIME = 'audio/webm'

// THE SILENT-TAKE FLOOR, enforced inside retainAndProcessTake (minTakeMs). Moved verbatim
// from the upload handler in production-api.cjs (job #582) so the sample gate's recorder hash
// covers it.
//
// A take that processed "successfully" into no audio is refused: the trim
// filter (silenceremove at -40dB) strips a silent or muted-mic take down to
// nothing — ffmpeg exits 0, lame writes an 834-byte header-only MP3 that
// ffprobe cannot even decode ("Failed to find two consecutive MPEG audio
// frames"), and the recorder got a 200 with success:true. That is the
// 2026-08-06 Welsh bug — bookkeeping said recorded, the learner got silence.
// In regeneration/pod mode it repoints a real phrase row at an unplayable
// stub. Refused BEFORE the S3 PUT (same principle as the uuid lookup above —
// a bad take must never orphan bytes) so the client's upload queue marks it
// failed and the take stays visible as missing. Threshold is deliberately low
// so that it only catches silence, muted mics and stray clicks, never a word.
//
// The old note here read "the trim is aggressive — a synthesised 350ms tone
// comes out the far side at 150ms". That was the T-20 bug being observed and
// worked around rather than fixed: the trim was destroying 100ms at each end
// (start_duration, since corrected to start_silence — see audio-processor.cjs).
// A 350ms tone now survives as ~350ms, so this guard has MORE headroom than
// when it was written, not less. It stays as the silent-take backstop.
const MIN_TAKE_MS = 100

/**
 * How the processor trims the take. A GAPPED take is protected in the middle. Tom, 2026-09-02:
 * on the minimal phrase set "we want... to keep the silence between the words, so that we can
 * dice and splice more easily". The processor reads this and lowers its minimum-word length so
 * a short first word is not discarded and amputated; it never touches the gaps either way.
 */
function readStyleForTake(metadata = {}) {
  return metadata.cadence === 'gapped' ? 'gapped' : 'natural'
}

// metadata.spokenText: the words as SAID, when the filed text carries display markup (a whole-sentence
// LEGO intro, "The Welsh for <src>X</src> is <tgt>Y</tgt>.", job #587) — the gates listen for words, not tags.
function takeGateText(metadata = {}, podContext = null) {
  return metadata.spokenText || metadata.text || (podContext && podContext.text) || null
}

// THE ROOM GATE (cs #916, Tom 2 Dec 2026). Aran's Miliwn a Mwy takes (1 Dec, 18:21-18:23Z) came
// out of a room whose noise floor sat ~18 dB above his 6 Nov Richard Parks takes at the same input
// gain (raw floor about -63 against -82 dBFS). The booth's sample gate MEASURED it, told him (the
// setup check's "noise" verdict) and he approved past it in seconds; the gate is advisory and off the
// chain by design (r-2026-10-31), so the takes filed and went to pod playback. Tom: "a take that fails
// the quality check never reaches learners or pod playback until it is re-recorded or explicitly
// accepted by a named reviewer (not the recorder clicking past)."
//
// So the SAME check, judged on THIS take alone, now refuses it — measured on the RAW bytes, which is
// what the setup-check thresholds were calibrated on (recordist-setup-check.cjs SETUP_VERDICT; one
// constant there moves the line for the booth's advice and this refusal together). It runs last,
// after the speech / steady-noise / boundary gates, and has their three outcomes: refuse BEFORE the
// S3 PUT with the raw already archived (so nothing said is lost and the response carries rawKey);
// an UNMEASURABLE take is logged and let through. The only way past a refusal is a named reviewer's
// acceptance through the in-tray (POST /api/audio/add-recording with rawKey + acceptRoomQuality),
// which the booth can never send.
//
// The words avoid "background noise": the booth's short-reason table (src/views/recordist/
// refused-takes.js) reads that phrase as the grey "only background noise heard" note, which means
// the mic heard no voice at all. This refusal is a voice in a bad room, and says so.
const ROOM_MESSAGES = Object.freeze({
  // What to change, in the order it helps (Tom, 2 Dec, cs #916): the room, the distance, the mic's pattern.
  // A Snowball-style mic on its omni setting hears the whole room; cardioid hears the voice in front of it.
  noise: "This take didn't save: the room is too noisy for the course. Move to a quieter room, get closer to the mic (about a hand's width), and set the mic to its cardioid setting (the heart symbol), not omni.",
  far: "This take didn't save: your voice is too far from the mic. Get closer (about a hand's width), speak into the front of the mic, and set it to its cardioid setting (the heart symbol), not omni.",
  clipping: "This take didn't save: your voice is clipping. Speak a touch quieter or move back slightly.",
})

// THE MIC, BEFORE THE ROOM (cs #969, 2 Dec 2026). Aran's 1 Dec takes and Catrin's 24 Nov takes were
// both ~20 dB noisier than their earlier sessions, and #916 sent them to a quieter room. The take's
// own record said otherwise: both sessions ran on "Default - Internal Mic" (the laptop's own mic)
// after every earlier session on the Blue Snowball (tools/audio/take-capture-record.cjs). A laptop mic
// sits beside the fan and the keyboard and hears the whole room; no room move fixes that. So when the
// take says it came through a built-in mic, the refusal says the mic first.
const BUILT_IN_MIC = /\b(internal mic|built-in|builtin|macbook)\b/i
const BUILT_IN_MESSAGE = "This take didn't save: it came through the computer's own built-in mic, which hears the whole room. If you have a plug-in mic, plug it in, choose it in the booth and read it again. If not, move somewhere quieter and closer to the computer."

/** The refusal words for one flag, given the take's recording_device string. Pure. */
function roomMessage(flag, device = null) {
  const base = ROOM_MESSAGES[flag] || ROOM_MESSAGES.noise
  if (flag === 'clipping' || !device || !BUILT_IN_MIC.test(String(device))) return base
  return BUILT_IN_MESSAGE
}

/** The room verdict on one take's measures (recordist-setup-check measureTake). Pure. */
// A take off a plug-in mic opened RAW is held to the raw lines (cs #907: recordist-setup-check RAW_SETUP_VERDICT).
function roomThresholds(setupCheck, device) {
  return typeof setupCheck.verdictThresholdsFor === 'function' ? setupCheck.verdictThresholdsFor(device) : setupCheck.SETUP_VERDICT
}

function roomVerdict(measures, setupCheck, device = null) {
  if (!measures || !Number.isFinite(measures.speechDb) || !Number.isFinite(measures.floorDb)) return { checked: false, flags: [] }
  const judged = setupCheck.judgeSetupCheck([{ id: 'take', ...measures }], roomThresholds(setupCheck, device))
  const flags = (judged.perTake[0] && judged.perTake[0].flags) || []
  return { checked: true, flags, pass: flags.length === 0 }
}

async function refuseRoomQuality({ rawBuffer, mimeType, audioId, rawKey, device = null, logger = console, setupCheck = require('./voice-engine/recordist-setup-check.cjs'), onMeasured = null }) {
  if (!rawBuffer || !rawBuffer.length) {
    logger.warn(`[Upload] Room gate NOT RUN for ${audioId}: no raw bytes — saved UNCHECKED for room quality.`)
    return null
  }
  const measures = await setupCheck.measureTake(rawBuffer, mimeType).catch(() => null)
  const verdict = roomVerdict(measures, setupCheck, device)
  // The measures of a take that PASSES go to the caller too: the per-speaker comparison (cs #13·AO,
  // voice-engine/take-quality-drift.cjs) reads the room gate's own numbers rather than measuring again.
  if (verdict.checked && verdict.pass && typeof onMeasured === 'function') {
    try { onMeasured(measures) } catch { /* a warning's bookkeeping never costs a take */ }
  }
  if (!verdict.checked) {
    logger.warn(`[Upload] Room gate NOT RUN for ${audioId}: take could not be measured — saved UNCHECKED for room quality.`)
    return null
  }
  if (verdict.pass) return null
  const detail = { flags: verdict.flags, device: device || null, floorDb: measures.floorDb, speechDb: measures.speechDb, cleanSnrDb: measures.cleanSnrDb, clipFracPct: measures.clipFracPct, thresholds: roomThresholds(setupCheck, device) }
  logger.error(`[Upload] REFUSED room-quality take ${audioId} (raw ${rawKey || 'not retained'}): ${verdict.flags.join(',')} ${JSON.stringify(detail)}`)
  return { status: 422, body: {
    error: roomMessage(verdict.flags[0], device),
    processed: true,
    roomQuality: true,
    reason: `room_${verdict.flags[0]}`,
    detail,
    rawKey: rawKey || null,
  } }
}

/**
 * The four refusal gates on a take, in order: speech content, steady noise, boundaries (all on the
 * PROCESSED bytes), then room quality (on the RAW bytes, cs #916). Returns { status, body } for the
 * first that refuses, or null to carry on. `speechGate` is the caller's recording-speech-gate.cjs module.
 */
async function refuseProcessedTake({ speechGate, processedBuffer, audioMeta, gateText, courseCode, kind, audioId, rawKey, rawBuffer = null, mimeType = null, device = null, logger = console, onMeasured = null }) {
  // SPEECH-CONTENT GATE. Every check above this line is a LEVEL check, and a
  // level check cannot see the 2026-08-23 defect: three of Catrin's four
  // cym_n pod takes were 31-97 seconds of an empty room, recorded through
  // Apple/Chrome's voice profile whose automatic gain control lifts a quiet
  // room to voice level. They measured healthy — -18 to -21 dBFS RMS — and
  // Tom's ear found a sheep in one of them. See services/recording-speech-gate.cjs
  // for the measurement and for why neither the veracity check nor the VAD
  // can referee this on their own.
  //
  // Server-side deliberately: a stale client bundle cannot bypass it, which
  // matters because the capture path that produced those takes shipped the
  // day before and the recordist's browser version was itself in question.
  //
  // Refuses BEFORE the S3 PUT, same as every check above — a refused take
  // orphans no bytes, and retainAndProcessTake has already archived the raw
  // original, so nothing said into the microphone is lost to this branch.
  // An UNCHECKED result (no script text, no decoder) is logged and let
  // through: an infrastructure absence must never cost a recordist a read.
  const speech = await speechGate.checkTakeHasSpeech({
    buffer: processedBuffer,
    expectedText: gateText,
    language: speechGate.languageForTake(courseCode, kind),
    durationMs: audioMeta.durationMs,
  })
  if (speech.checked === false) {
    logger.warn(`[Upload] Speech gate NOT RUN for ${audioId}: ${speech.reason} — this take was saved UNCHECKED for speech content. ${JSON.stringify(speech.detail)}`)
  } else if (speech.pass === false) {
    logger.error(`[Upload] REFUSED speechless take ${audioId}: ${speech.reason} ${JSON.stringify(speech.detail)}`)
    return { status: 422, body: {
      error: speech.message,
      processed: true,
      noSpeech: true,
      reason: speech.reason,
      detail: speech.detail,
      // Same as the two refusals above: the raw original is already archived,
      // so a refused take is recoverable rather than lost.
      rawKey: rawKey || null,
    } }
  }

  // STEADY-NOISE GATE (2026-10-07, Dan's 14:53 take of "Bore da, Sarah!"). The
  // length ceiling above only fires on a take far longer than its line; a
  // short take of pure rumble and hiss sails under it and, on an iPhone, reads
  // as voice on the recorder's own meter. Needs no script text. Same placement
  // and same three outcomes: refuse BEFORE the S3 PUT / slot swap, raw already
  // archived, UNCHECKED logged and let through.
  const noise = await speechGate.checkTakeIsNotSteadyNoise({ buffer: processedBuffer })
  if (noise.checked === false) {
    logger.warn(`[Upload] Steady-noise gate NOT RUN for ${audioId}: ${noise.reason} — saved UNCHECKED. ${JSON.stringify(noise.detail)}`)
  } else if (noise.pass === false) {
    logger.error(`[Upload] REFUSED steady-noise take ${audioId}: ${noise.reason} ${JSON.stringify(noise.detail)}`)
    return { status: 422, body: {
      error: noise.message,
      processed: true,
      noSpeech: true,
      reason: noise.reason,
      detail: noise.detail,
      rawKey: rawKey || null,
    } }
  }

  // BOUNDARY GATE. The gate above asks whether there is a read in the take;
  // this one asks whether the read runs off the edge of the file. They are
  // different defects and neither check sees the other's: a truncated take
  // has a perfectly respectable speech span, healthy levels and a clean
  // decode, which is why the 2026-08-14 technical QC pass declared all 111
  // of Aran's Welsh takes clean and Tom's ear, nine days later, called them
  // "all junk. All clipped badly at either or both ends".
  //
  // Same three outcomes and the same placement: BEFORE the S3 PUT, so a
  // refused take orphans no bytes and the raw original is already archived.
  // An UNCHECKED result is logged and let through.
  const bounds = await speechGate.checkTakeBoundaries({ buffer: processedBuffer })
  if (bounds.checked === false) {
    logger.warn(`[Upload] Boundary gate NOT RUN for ${audioId}: ${bounds.reason} — this take was saved UNCHECKED for truncation. ${JSON.stringify(bounds.detail)}`)
  } else if (bounds.pass === false) {
    logger.error(`[Upload] REFUSED truncated take ${audioId}: ${bounds.reason} ${JSON.stringify(bounds.detail)}`)
    return { status: 422, body: {
      error: bounds.message,
      processed: true,
      truncated: true,
      reason: bounds.reason,
      detail: bounds.detail,
      rawKey: rawKey || null,
    } }
  }
  return refuseRoomQuality({ rawBuffer, mimeType, audioId, rawKey, device, logger, onMeasured })
}


// ─────────────────────────────────────────────────────────────────────────────
// A RE-CLEAN IS A NEW REVISION OF THE SAME TAKE, NOT A NEW TAKE (cs #74·AO).
//
// tools/audio/take-reclean.cjs re-masters a human take from its untouched raw
// with a cleanup chain and hands the result to the regeneration upload, which
// swaps the clip. Until this existed, that upload wrote a THIN fresh
// provenance row (mode 'regeneration', no cadence, no seed, no chunk map,
// recorded_by the agent) and left the original take's row exactly as it was:
// unsuperseded and still pointing at the uncleaned mastered key. After #12·AO
// re-cleaned 1,723 of Catrin's 24 Nov takes, every reader keyed on the take —
// the engine's take grouping, the booth's voiceTakes seed lookup (it resolves
// the clip's s3_key basename to its provenance row), the /stream take fallback —
// was one step from the uncleaned bytes or from a take with no identity.
//
// So a re-clean upload names its source take (provenance.reclean_of) and the
// server files the cleaned revision AS that take: the new row inherits the
// source's whole context (who, when, cadence, seed, chunk map, pod identity),
// carries the cleaned s3_key, and the source row is marked superseded by it —
// so the engine files from the cleaned revision, and the original row and its
// bytes stay for rollback. raw_s3_key keeps naming the UNTOUCHED original, so a
// later re-clean always starts from the speaker's own bytes, never from a
// cleaned copy.
// ─────────────────────────────────────────────────────────────────────────────

/** Context keys that describe a row's own state, never inherited by a revision. */
const RECLEAN_OWN_KEYS = ['superseded_by', 'superseded_at', 'superseded_reason']

/**
 * May this clip be re-cleaned from this source take? Only while the clip still
 * holds the source take's own bytes (Tom, 2 Dec: "we can NEVER allow a built in
 * mic to overrule a plugged in mic") — a slot re-recorded since is refused.
 * Pure.
 *
 * @param {{ sourceCtx: object|null, clipS3Key: string|null }} args
 * @returns {null|{ status: number, reason: string, error: string }} null = allowed
 */
function recleanSourceRefusal({ sourceCtx, clipS3Key }) {
  if (!sourceCtx || typeof sourceCtx !== 'object') {
    return { status: 409, reason: 'reclean_source_missing', error: 'reclean_of names no recorded take with a context' }
  }
  if (!sourceCtx.s3_key || sourceCtx.s3_key !== clipS3Key) {
    return { status: 409, reason: 'reclean_source_not_on_clip', error: `the clip holds ${clipS3Key || 'nothing'}, not the source take's ${sourceCtx.s3_key || '(no key)'}; a slot re-recorded since is never overruled by a re-clean` }
  }
  if ((sourceCtx.method || 'take') !== 'take') {
    return { status: 409, reason: 'reclean_source_not_a_take', error: `source is a ${sourceCtx.method}, not a recorded take` }
  }
  return null
}

/**
 * The provenance context of a cleaned revision of `sourceUuid`. Pure.
 * Inherits every identity field of the source; replaces only what the new
 * bytes change. The source's raw_s3_key (the speaker's untouched original)
 * is kept; the cleaned WAV the re-clean uploaded is cleaned_raw_s3_key.
 *
 * @param {object} args
 * @param {object} args.sourceCtx     - the source take's parsed quality_notes
 * @param {string} args.sourceUuid    - the source take's audio_uuid
 * @param {string} args.s3Key         - the cleaned revision's mastered key
 * @param {string|null} args.uploadRawKey - where the uploaded (cleaned) WAV was archived
 * @param {string|null} args.courseAudioId - the clip the revision was swapped into
 * @param {string|null} args.replacedS3Key - the clip's key before the swap
 * @param {string|null} args.voiceId  - server-resolved voice, used only if the source has none
 * @param {string|null} args.recleanedBy - who ran the re-clean
 * @param {string|null} args.note     - how it was cleaned (chain, device)
 * @param {string} args.at            - ISO time of the re-clean
 */
function recleanTakeContext({ sourceCtx, sourceUuid, s3Key, uploadRawKey = null, courseAudioId = null, replacedS3Key = null, voiceId = null, recleanedBy = null, note = null, at }) {
  const base = { ...sourceCtx }
  for (const k of RECLEAN_OWN_KEYS) delete base[k]
  return {
    ...base,
    voice_id: base.voice_id || voiceId || null,
    method: 'take',
    s3_key: s3Key,
    raw_s3_key: base.raw_s3_key || null,
    cleaned_raw_s3_key: uploadRawKey || null,
    course_audio_id: courseAudioId || base.course_audio_id || null,
    replaced_s3_key: replacedS3Key,
    recleaned_from: sourceUuid,
    // The first take in the chain, so a reclean of a reclean still knows whose read it is.
    reclean_root: base.reclean_root || base.recleaned_from || sourceUuid,
    recleaned_at: at,
    recleaned_by: recleanedBy || null,
    reclean_note: note || null,
  }
}

/** The recording_provenance row fields a cleaned revision inherits from its source row. Pure. */
const RECLEAN_ROW_FIELDS = ['recorded_by', 'recorded_at', 'speaker_native_language', 'speaker_proficiency',
  'speaker_age_range', 'speaker_dialect', 'speaker_region', 'recording_location', 'recording_environment',
  'speaker_consent', 'consent_form_ref', 'usage_rights', 'retake_count']

module.exports = {
  recleanSourceRefusal,
  recleanTakeContext,
  RECLEAN_ROW_FIELDS,
  isScriptModeUpload,
  normalizeProvenance,
  buildProvenanceContext,
  resolveTakeVoiceId,
  resolveRawFormat,
  buildRawTakeKey,
  retainAndProcessTake,
  DEFAULT_UPLOAD_MIME,
  MIN_TAKE_MS,
  readStyleForTake,
  takeGateText,
  refuseProcessedTake,
  refuseRoomQuality,
  roomMessage,
  roomVerdict,
  ROOM_MESSAGES
}
