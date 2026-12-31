/**
 * VIDEO VOICEOVER CARDS — a video's narration, read line by line on a human voice's booth (Aran, 2026-10-29, job #572:
 * the NPTC "Neath video" from job #542 is voiced in HIS own voice, never a clone, never TTS).
 *
 *   voiceover:<videoSlug>:<lineKey>
 *
 * The script is data (video-voiceovers.json): one line per caption step, each with the length it should run (`aimSec`)
 * and the longest take its stretch of video holds (`fitSec`); the booth shows both, and
 * tools/video/neath-walkthrough/voiceover.py lays the takes onto the video by `segment`.
 *
 * NOT COURSE CONTENT. A take files as an English known-side clip of this voice under the video's `fileUnder` course
 * (the upload seam needs a course row) with no item identity, so it attaches to no seed, LEGO, phrase or pod slot, and
 * the take route runs no same-words fill. Recorded = this voice has any English take of the words (knownByText), the
 * test every known line uses — so the scripts are worded so no course line says the same thing.
 *
 * A SCRIPT IN THE TARGET LANGUAGE (job #67, the Richard Parks pod): a script may say `"side": "target"`, and then its
 * lines are read on a Welsh voice's booth and each take files as a target1 clip of that voice under `fileUnder` — the
 * same "linked to no learner slot" rule, just in the target language. Absent = the known (English) side, as before.
 * `aimSec`/`fitSec` are optional: a script that is not laid onto a video leaves them out and the booth shows no timing.
 *
 * Pure: no I/O.
 */
'use strict'

const SCRIPTS = require('./video-voiceovers.json')

const VOICEOVER_PREFIX = 'voiceover:'

function voiceoverLineId(slug, key) { return `${VOICEOVER_PREFIX}${slug}:${key}` }

/** `voiceover:<slug>:<key>` → {slug, key}; null for anything else. */
function parseVoiceoverLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(VOICEOVER_PREFIX)) return null
  const m = /^([a-z0-9-]+):([a-z0-9-]+)$/.exec(raw.slice(VOICEOVER_PREFIX.length))
  return m ? { slug: m[1], key: m[2] } : null
}

/** The slot role a script's takes file under: 'known' (English, the default) or 'target1' for a target-side script. */
function roleOf(video) { return video && video.side === 'target' ? 'target1' : 'known' }

function spellingsOf(recordist) { return (recordist && (recordist.spellings || [recordist.voiceId])) || [] }

function videosFor(recordist, scripts = SCRIPTS) {
  const mine = spellingsOf(recordist)
  return (scripts.videos || []).filter((v) => (v.voiceIds || []).some((id) => mine.includes(id)))
}

/**
 * The words a parsed line stands for, if this recordist is the video's voice. Null = not theirs, or no such line: the
 * take route answers 404 and files nothing.
 */
function resolveVoiceoverLine(parsed, recordist, scripts = SCRIPTS) {
  if (!parsed || !recordist) return null
  const video = videosFor(recordist, scripts).find((v) => v.slug === parsed.slug)
  const line = video && video.lines.find((l) => l.key === parsed.key)
  return line ? { courseCode: video.fileUnder, slug: video.slug, key: line.key, text: line.text, role: roleOf(video) } : null
}

/** This recordist's voiceover lines, queue-shaped, in script order: one card per video (booth-home `voiceover.<course>`). */
function voiceoverLinesFor(recordist, scripts = SCRIPTS) {
  const out = []
  for (const video of videosFor(recordist, scripts)) {
    video.lines.forEach((line, i) => out.push({
      id: voiceoverLineId(video.slug, line.key),
      order: -900 + i,
      text: line.text,
      knownText: null,
      speaker: null,
      courseCode: video.fileUnder,
      kind: 'voiceover',
      role: roleOf(video),
      knownByText: true,
      voiceId: recordist.voiceId,
      duplicateOf: [],
      podId: null,
      podSlug: null,
      // The card's name ("Neath video"), carried as the track title (booth-home podTitle).
      podTitle: video.title,
      readStyle: 'natural',
      // WHY THIS LINE IS ASKED FOR FIRST (cs #508, Aran 31 Dec 2026): a script line may name a `pinReason`. While it has
      // no take it is drawn on 'Record these first' with that reason (recordist-queue pinIntroLines); recorded, it goes
      // back to its own card. Its id never changes, so the take files the same way.
      ...(line.pinReason ? { pinReason: line.pinReason, pinnedAt: line.pinnedAt || null } : {}),
      // What the booth shows under the line: where it goes in the video and how long it may run.
      // `card` (job #412·AN): a script that names its own card is never merged into another script filed under the
      // same course; absent = the card is the course (voiceover.<fileUnder>), as before.
      voiceover: { video: video.title, label: line.label, aimSec: line.aimSec, fitSec: line.fitSec, ...(video.card ? { card: video.card } : {}), ...(line.section ? { section: line.section } : {}) },
    }))
  }
  return out
}

/**
 * A LONG MESSAGE HAS REAL PAUSES IN IT (cs #873). The boundary check refuses a take with 3 s of quiet inside it as the
 * line read twice, which is right for a sentence and wrong for a minute-long message. A script line may say
 * `pauseUpToSec`, and for THAT line only a quiet up to that long is a pause; its two ends are still checked. Every other
 * line gets the gate module back untouched. It lives here, not in recording-speech-gate.cjs, because that file is in the
 * recorder hash (sample-gate.cjs) and editing it would ask every artist for sample takes again.
 */
function speechGateForLine(speechGate, lineId, scripts = SCRIPTS) {
  const parsed = parseVoiceoverLineId(lineId)
  const video = parsed && (scripts.videos || []).find((v) => v.slug === parsed.slug)
  const line = video && video.lines.find((l) => l.key === parsed.key)
  const allowed = line && Number(line.pauseUpToSec)
  if (!allowed) return speechGate
  return {
    ...speechGate,
    async checkTakeBoundaries(args) {
      const r = await speechGate.checkTakeBoundaries(args)
      if (r.reason !== 'two_reads_in_one_take' || !(r.detail.internalGapSec <= allowed)) return r
      const detail = { ...r.detail, maxInternalGapSec: allowed }
      const startCut = detail.leadMarginSec < detail.minMarginSec
      const endCut = detail.tailMarginSec < detail.minMarginSec
      if (!startCut && !endCut) return { pass: true, checked: true, reason: 'boundaries_have_room', message: null, detail }
      const reason = startCut && endCut ? 'speech_truncated_at_both_ends' : startCut ? 'speech_truncated_at_start' : 'speech_truncated_at_end'
      return { pass: false, checked: true, reason, message: speechGate.MESSAGES[reason], detail }
    },
  }
}

module.exports = { speechGateForLine, VOICEOVER_PREFIX, roleOf, voiceoverLineId, parseVoiceoverLineId, resolveVoiceoverLine, voiceoverLinesFor, SCRIPTS }
