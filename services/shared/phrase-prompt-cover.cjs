/**
 * PHRASE PROMPT COVER (cs #639, 2026-12-24): a practice phrase never sits without its English prompt.
 *
 * The app plays a phrase only with its English and its Welsh attached (either Welsh voice will do), and drops it silently
 * otherwise. Adding a phrase attached nothing, and rewording one clears its clip (the DB trigger), so on 23 Dec 2,712
 * Welsh v2 phrases were being skipped: their English waited for Aran's booth and nothing covered the wait. (The audio
 * pass refuses human-voice courses, so it never helped.)
 *
 * Every TICK, for the two courses Aran's clone may stand in on, this reads a small batch of phrases whose English slot
 * is empty and:
 *   1. ATTACHES a clip that already exists: Aran's own take first, then his PRO clone. No other voice.
 *   2. otherwise, asks Popty's one render route for his PRO clone and
 *      attaches the answer. A refusal is the answer for that line: logged, not asked again for a day.
 * It watches the table rather than hooking each editor, so it covers every writer (edit routes, builders, clones).
 *
 * Both writes go through Popty's own routes (link-clip: fill-only, text- and voice-checked, version bumped once).
 * Aran's booth take replaces a clone clip when it lands: aran-clone-standin.cjs isReplaceableStandIn, unchanged.
 * Asked-already memory is in process: a restart only asks again.
 */
const { ARAN_CLONE_STANDIN_COURSES, STANDIN_VOICE, isStandInVoice } = require('./aran-clone-standin.cjs')
const { dbFreeMemory, emailSending, FLOOR_MB } = require('./db-memory-floor.cjs')
const { foldTypography, normalizeForDb } = require('./text-normalize.cjs')

/**
 * THE SWITCH. ON since 24 Dec 2026: Tom said yes that day to Aran's clone recording new and reworded phrases from here
 * on, lines another voice already has included (his clip sits beside theirs; nothing of theirs is replaced). The backlog
 * batch (tools/audio/aran-clone-english-fill.cjs --phrases) finished that afternoon. OFF: the cover does not run at all.
 */
const CLONE_RECORDS_NEW_PHRASES = true

const MIN = 60 * 1000
const TICK_MS = 2 * MIN
const FIRST_TICK_MS = MIN
const ASK_AGAIN_MS = 24 * 60 * MIN
const BATCH = 25 // phrases looked up per course per tick
const PAGE = 1000 // empty slots read at a time; the scan stops at the first full batch
const MAX_RENDERS = 20 // clone lines per course per tick, so a bulk load is recorded steadily and never in one burst
const AGENT = 'phrase-prompt-cover (cs #639)'
const PURPOSE = "cs #639: Aran's PRO clone speaks a new or reworded practice phrase's English until his own take replaces it"

const samePromptText = (a, b) => normalizeForDb(foldTypography(String(a || ''))) === normalizeForDb(foldTypography(String(b || '')))
// Aran's own English: his booth takes, and the takes the Welsh courses were imported with. 'legacy_import' names no
// person, so only a Welsh course's row counts as his.
const isAranHuman = (row) => row.voice_id === 'human_aran_eng' || (row.voice_id === 'legacy_import' && /^cym_/.test(String(row.course_code || '')))

/** Pure: the clip to attach for these words, or null. Aran himself, then his PRO clone; this course's row first. */
function chooseClip(rows, { text, courseCode }) {
  const rank = (r) => [isAranHuman(r) ? 0 : 1, r.course_code === courseCode ? 0 : 1]
  return (rows || [])
    .filter((r) => (isAranHuman(r) || isStandInVoice(r.voice_id)) && samePromptText(r.text, text))
    .sort((a, b) => { const x = rank(a), y = rank(b); return (x[0] - y[0]) || (x[1] - y[1]) || String(a.id).localeCompare(String(b.id)) })[0] || null
}

/** Rows of phrases with an empty English slot, one page in id order. */
async function readEmptyPage(db, courseCode, from) {
  const { data, error } = await db.from('course_practice_phrases')
    .select('id, seed_number, known_text').eq('course_code', courseCode).is('known_audio_id', null)
    .in('phrase_role', ['build', 'practice', 'use', 'eternal_eligible']) // 'component' rows never reach the app
    .order('id').range(from, from + PAGE - 1)
  if (error) throw new Error(`empty phrase read failed: ${error.message}`)
  return data || []
}

async function defaultFind({ text, courseCode }) {
  const lib = require('./clip-library.cjs')
  const rows = await lib.existingClipsInLanguage({ language: 'eng', text, courseCode })
  return lib.usableClips(rows, { language: 'eng', text, courseCode })
}

function poptyPost(base) {
  return async (path, body) => {
    const res = await fetch(`${base}${path}`, { method: 'POST', signal: AbortSignal.timeout(5 * MIN),
      headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) })
    return { status: res.status, body: await res.json().catch(() => ({})) }
  }
}

function createPhrasePromptCover({
  db = null, base = `http://localhost:${process.env.PORT || 3470}`, courses = ARAN_CLONE_STANDIN_COURSES,
  recording = CLONE_RECORDS_NEW_PHRASES, now = () => Date.now(), logger = console,
  readPage = (course, from) => readEmptyPage(typeof db === 'function' ? db() : db, course, from), find = defaultFind, post = poptyPost(base), memory = dbFreeMemory, sending = emailSending,
} = {}) {
  const asked = new Map() // `${phraseId}|${text}` -> when it was last found to have no clip, or was refused
  // What /health shows (phraseCover): a phrase's id and clip, never its words. Counted since this process started.
  const seen = { on: recording, lastTickAt: null, lastTick: null, attached: 0, recorded: 0, recent: [] }
  let running = false
  let timer = null
  const keyOf = (p) => `${p.id}|${p.known_text}`
  const isDue = (p) => String(p.known_text || '').trim() && !(now() - asked.get(keyOf(p)) < ASK_AGAIN_MS)

  async function due(course) {
    const out = []
    for (let from = 0; ; from += PAGE) {
      const page = await readPage(course, from)
      for (const p of page) if (isDue(p)) { out.push(p); if (out.length >= BATCH) return out }
      if (page.length < PAGE) return out
    }
  }

  async function coverCourse(course) {
    const out = { looked: 0, attached: 0, recorded: 0, waiting: 0 }
    const links = []
    const fresh = new Set() // clips recorded in this pass
    let mayRender = recording
    const batch = await due(course)
    if (batch.length && await sending()) { logger.log(`[PhraseCover] ${course}: paused, a marketing email is sending`); return out }
    for (const p of batch) {
      out.looked++
      const text = String(p.known_text).trim()
      const clip = chooseClip(await find({ text, courseCode: course }), { text, courseCode: course })
      let audioId = clip && clip.id
      if (!audioId && recording) {
        if (!mayRender || out.recorded >= MAX_RENDERS) { out.waiting++; continue } // next tick, not tomorrow
        const r = await post('/api/audio/render', { courseCode: course, role: 'known', language: 'eng', text, seedPosition: p.seed_number || undefined, purpose: PURPOSE })
        if (r.status >= 200 && r.status < 300 && r.body.audioId) { audioId = r.body.audioId; out.recorded++; seen.recorded++; fresh.add(audioId) }
        else {
          logger.log(`[PhraseCover] ${course} ${p.id} not recorded: ${r.status} ${r.body.code || r.body.error || ''}`)
          // An EXISTS_IN_LANGUAGE answer is about that line only; any other refusal (a cap, the audio stop) ends this tick's recording.
          if (r.body.code !== 'EXISTS_IN_LANGUAGE') { mayRender = false; out.waiting++; continue }
        }
      }
      if (audioId) links.push({ p, link: { phraseId: p.id, role: 'known', audioId } })
      else { asked.set(keyOf(p), now()); out.waiting++ }
    }
    if (links.length) {
      const r = await post(`/api/production/${encodeURIComponent(course)}/link-clip`, { links: links.map((x) => x.link) })
      const results = r.body.results || []
      links.forEach((x, i) => {
        if (results[i] && results[i].ok) {
          out.attached++
          seen.attached++
          seen.recent.unshift({ at: new Date(now()).toISOString(), course, phraseId: x.p.id, audioId: x.link.audioId, recorded: fresh.has(x.link.audioId) })
          seen.recent.length = Math.min(seen.recent.length, 10)
          logger.log(`[PhraseCover] linked ${course} ${x.p.id} known ${x.link.audioId}`) // the undo list
          return
        }
        asked.set(keyOf(x.p), now()); out.waiting++
        logger.log(`[PhraseCover] ${course} ${x.p.id} not attached: ${(results[i] && results[i].code) || r.body.error || r.status}`)
      })
    }
    if (out.looked) logger.log(`[PhraseCover] ${course}: looked ${out.looked}, attached ${out.attached}, recorded ${out.recorded}, waiting ${out.waiting}`)
    return out
  }

  async function tick() {
    if (running) return null
    const mem = memory()
    seen.lastTickAt = new Date(now()).toISOString()
    if (mem.low) { seen.lastTick = 'paused: database memory low'; logger.log(`[PhraseCover] paused: database free memory ${mem.freeMB} MB, floor ${FLOOR_MB}`); return null }
    running = true
    const out = {}
    try {
      for (const [k, at] of asked) if (now() - at >= ASK_AGAIN_MS) asked.delete(k)
      for (const c of courses) {
        try { out[c] = await coverCourse(c) } catch (e) { out[c] = 'error'; logger.error(`[PhraseCover] ${c}: ${e.message}`) }
      }
      seen.lastTick = out
      return out
    } finally { running = false }
  }

  function start() {
    if (timer || !recording) return false // off while the backlog batch links: one writer at a time
    setTimeout(() => { tick().catch(() => {}) }, FIRST_TICK_MS).unref?.()
    timer = setInterval(() => { tick().catch(() => {}) }, TICK_MS)
    timer.unref?.()
    logger.log(`[PhraseCover] watching ${courses.join(', ')}; the clone records what is missing (${STANDIN_VOICE})`)
    return true
  }

  return { tick, start, state: asked, status: () => seen }
}

module.exports = { createPhrasePromptCover, chooseClip, CLONE_RECORDS_NEW_PHRASES, BATCH, MAX_RENDERS, ASK_AGAIN_MS }
