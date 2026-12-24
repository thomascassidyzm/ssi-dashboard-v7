#!/usr/bin/env node
'use strict'
/**
 * aran-clone-english-fill.cjs — job #557 (Aran, 2026-10-29 14:41Z).
 *
 * Fills every EMPTY English known slot of cym_nv2_for_eng / cym_sv2_for_eng that Aran's booth serves and that
 * he has no take of, with his own clone (STANDIN_VOICE: his PRO clone since 2026-11-03, job #568) — the stand-in services/shared/aran-clone-standin.cjs
 * allows there and nowhere else. His real take replaces each clone clip as it lands (the booth linkers,
 * make-before-break: the take is filed first, the slot moves on a write conditional on the clone clip, the clone
 * clip stays in course_audio).
 *
 * WHICH SLOTS — the booth's own answer, never a second definition:
 *   seeds:   the seed lines buildQueue serves human_aran_eng (and their duplicates) on the two courses whose
 *            known_audio_id is empty;
 *   phrases: the practice-phrase lines of the booth's phrase plan (pass 1 and pass 2, getPhrasePlan) for
 *            human_aran_eng, copies on the two courses whose known slot is empty;
 *   minus every slot sameWordsGaps says he ALREADY has a take of (those are a link to make with
 *   tools/recording/fill-same-words-gaps.cjs, never a clone to render).
 * LEGO known slots are not touched by the default scope; --legos (job #386·AO, below) is their own scope. Intros and pod
 * lines are never touched.
 *
 * --legos (job #386·AO, Aran 2026-12-03: nv2 launches 9 Dec and #383·AO found LEGOs whose English known slot is empty).
 * The booth never fills a LEGO's KNOWN slot (recordist-queue fillSameWordsSlots links LEGOs for target roles only), so
 * these slots have no take coming: the clone is their clip. Scope = every course_legos row of the two courses (any
 * status — draft LEGOs are on the course's round map too, e.g. S0030L02 'interesting') whose known_audio_id is empty,
 * read through Popty's GET /api/production/:course/seeds?status=all. One entry per (course, exact text); a LEGO's pace is
 * its earliest slot's seed (seedPositionOfSlot reads legoId). An empty PRESENTATION slot (an intro) is listed in the plan,
 * never rendered: intros are spliced from his takes. Own files (lego-*.json/jsonl), so the phrase run's ledger is
 * untouched; links go through link-clip by legoId, at most 100 a request.
 *
 * HOW — only Popty's own routes write:
 *   render: POST /api/audio/render (production :3470) — library first, spend guard, one render, no retries.
 *           The voice is not named: resolveVoice answers the clone for these slots. STOPS on the first
 *           non-2xx (a guard refusal is the answer: 402 DAILY_TOTAL_CAP etc.) or network failure, and on
 *           --max-chars (characters this run may spend, so a run never takes a UTC day past the 1M cap).
 *   link:   POST /api/production/:course/link-clip — fill-only (the slot must still be empty), text-checked,
 *           at most 500 links a request.
 *
 *   node tools/audio/aran-clone-english-fill.cjs plan                       # read-only: writes the plan, prints counts + characters
 *   node tools/audio/aran-clone-english-fill.cjs render --limit 20 [--dry] [--max-chars N]
 *   node tools/audio/aran-clone-english-fill.cjs link [--dry]               # links every rendered/library clip of the log
 *   node tools/audio/aran-clone-english-fill.cjs status                     # what the log holds
 *   node tools/audio/aran-clone-english-fill.cjs render --granted [--dry] [--max-chars N]   # job #740, see GRANTED below
 *   node tools/audio/aran-clone-english-fill.cjs link --granted [--dry]
 *   node tools/audio/aran-clone-english-fill.cjs plan --legos | census --legos | render --legos [...] | link --legos [--dry] | status --legos   # job #386·AO
 *   node tools/audio/aran-clone-english-fill.cjs plan --phrases | census --phrases | render --phrases [--granted] [...] | link --phrases [--granted | --from <list.json>] [--limit N] [--dry] | status --phrases   # cs #639
 *
 * --phrases (cs #639, 2026-12-24): every practice phrase of the two courses whose English slot is empty, booth line or not
 * (the default scope reads only the booth's phrase plan). Phrases with both Welsh clips come first: they play as soon as
 * the English lands. Own files (phrase-*.json/jsonl).
 * plan --phrases --from-copy: reads the nightly copy, not live; clips that already exist go to phrase-existing.json (link --from), never into the plan.
 * plan --phrases --course-files <dir>: <dir>/<course>.json, the files ssi-learning-app's tools/course-publish/publish-from-copy.mjs --serve
 * answers; leaves out LEGOs held out of the published course, whose phrases nobody hears.
 * --granted is no longer needed: since 24 Dec 2026 (771af0f85) a plain render records a line another voice already holds, and pays for it. Tom said yes on 24 Dec 2026. Every
 * render and every link batch waits while the database's free memory is under the floor (services/shared/db-memory-floor.cjs).
 * link --phrases [--from <list.json>] [--limit N]: 50 links a request, a minute apart; --from attaches existing clips. Each line of the
 * link log carries `undo` (phraseId + audioId): clear known_audio_id where it still equals audioId.
 * Files: ~/ssi-evidence/ssi-dashboard-v7/tools/audio/aran-clone-english-fill/{plan.json,render.jsonl,link.jsonl} (--legos: lego-*.json/jsonl)
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const VOICE = 'human_aran_eng'
const AGENT_DEFAULT = 'aran-clone-english-fill (job #557)'
const PURPOSE_DEFAULT = "Aran 2026-10-29 (job #557): his clone stands in on the nv2/sv2 English known side until his booth take replaces it"
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const DIR = process.env.ARAN_FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/tools/audio/aran-clone-english-fill')
const PLAN_DEFAULT = path.join(DIR, 'plan.json'), RENDER_LOG_DEFAULT = path.join(DIR, 'render.jsonl'), LINK_LOG_DEFAULT = path.join(DIR, 'link.jsonl')
// HISTORY — no grant is needed since 2026-12-09 (job #102); the door now lets these re-records past for anyone.
// GRANTED (job #740): Tom's re-record grant of 2026-11-03 17:08Z (via Tom's Watson, thread ww-0cd7dd69 msg 202) for the
// lines the bulk run left EMPTY on EXISTS_IN_LANGUAGE (already recorded in English in Sonia/Ryan/Ada's voices). The door
// lets them past only while a Tom-signed tts_rerecord_permissions row covers the course + role 'known'
// (tools/audio/rerecord-permission.cjs grant); this tool carries no authority of its own. Its own logs, so the bulk
// run's ledger and pendingEntries are untouched; still fill-only (link-clip refuses a slot that is no longer empty).
// --legos: its own plan and logs (job #386·AO).
const LEGO_FILES = { PLAN: path.join(DIR, 'lego-plan.json'), RENDER_LOG: path.join(DIR, 'lego-render.jsonl'), LINK_LOG: path.join(DIR, 'lego-link.jsonl'), CENSUS_LOG: path.join(DIR, 'lego-census.jsonl') }
const LEGO_PURPOSE = "Aran 2026-12-03 (job #386·AO): his PRO clone fills the empty English known slots of nv2/sv2 LEGOs (no booth take ever fills these) before the 9 Dec launch"
const { waitForRoom } = require('../../services/shared/db-memory-floor.cjs')
const LEGO_LINK_BATCH = 100
const PHRASE_LINK_BATCH = 50 // small writes, a minute apart: the live database ran low on memory on 24 Dec 2026
const PHRASE_LINK_GAP_MS = 60 * 1000
const PHRASE_FILES = { EXISTING: path.join(DIR, 'phrase-existing.json'), PLAN: path.join(DIR, 'phrase-plan.json'), RENDER_LOG: path.join(DIR, 'phrase-render.jsonl'), LINK_LOG: path.join(DIR, 'phrase-link.jsonl'), CENSUS_LOG: path.join(DIR, 'phrase-census.jsonl'), GRANTED_RENDER_LOG: path.join(DIR, 'phrase-granted.jsonl'), GRANTED_LINK_LOG: path.join(DIR, 'phrase-granted-link.jsonl') }
const PHRASE_PURPOSE = "cs #639: Aran's PRO clone fills the empty English slots of nv2/sv2 practice phrases until his own takes replace it"
const GRANTED_RENDER_LOG = path.join(DIR, 'granted-740.jsonl'), GRANTED_LINK_LOG = path.join(DIR, 'granted-740-link.jsonl')
const GRANTED_PURPOSE = "Tom 2026-11-03 17:08Z re-record grant (job #740): Aran's PRO clone fills the nv2/sv2 English known slots #592 left empty because the words exist only in other voices; fill-only"

const { seedPositionOfSlot } = require('../../services/shared/aran-clone-standin.cjs')

/** The course position a plan entry is paced by (Aran 2026-11-03, job #579): its EARLIEST slot's seed — the first time a
 * learner hears these words decides their belt, and so the clone's speed. null when no slot can be placed. */
function entrySeedPosition(entry) {
  const ps = (entry.slots || []).map(seedPositionOfSlot).filter((n) => n != null)
  return ps.length ? Math.min(...ps) : null
}

const entryKey = (courseCode, text) => `${courseCode}\u0000${text}`
const slotKey = (courseCode, target, id) => `${courseCode}|${target}|${id}`

/**
 * THE PLAN, pure. One entry per (course, exact text) — the render is per course, so each course gets its own
 * course_audio row (the second course's ask is a free library link); the link-clip text check wants the slot's
 * own words, so copies differing in punctuation are separate entries.
 *
 * @param {object} p
 * @param {object[]} p.seedLines   buildQueue lines, kind 'seed', role 'known' ({seedId, courseCode, seedFilledBy, duplicateOf})
 * @param {Map<string,object>} p.seedRows  course_seeds.id → {course_code, seed_number, known_text, known_audio_id}
 * @param {object[]} p.phraseLines phrase-plan lines for the voice ({role, pass, batch, copies:[{phraseId, courseCode, text, holder, standIn}]})
 * @param {Set<string>} p.hasTake  slotKey()s sameWordsGaps names (a take exists: link it, never clone it)
 * @returns {{entries: object[], skipped: object}}
 */
function planEntries({ seedLines = [], seedRows = new Map(), phraseLines = [], hasTake = new Set(), courses = COURSES }) {
  const entries = new Map()
  const skipped = { hasTake: 0, notEmpty: 0, otherCourse: 0 }
  const add = (courseCode, text, slot, order) => {
    const k = entryKey(courseCode, text)
    if (!entries.has(k)) entries.set(k, { courseCode, text, chars: text.length, order, slots: [] })
    const e = entries.get(k)
    if (order < e.order) e.order = order
    if (!e.slots.some((s) => s.target === slot.target && (s.seedNumber ?? s.phraseId) === (slot.seedNumber ?? slot.phraseId))) e.slots.push(slot)
  }
  for (const line of seedLines) {
    if (line.kind !== 'seed' || line.role !== 'known') continue
    for (const seedId of [line.seedId, ...(line.duplicateOf || []).map((d) => d.seedId)]) {
      const row = seedRows.get(seedId)
      if (!row || !courses.includes(row.course_code)) { skipped.otherCourse += 1; continue }
      if (row.known_audio_id) { skipped.notEmpty += 1; continue }
      if (hasTake.has(slotKey(row.course_code, 'seed', row.seed_number))) { skipped.hasTake += 1; continue }
      const text = String(row.known_text || '').trim()
      if (text) add(row.course_code, text, { target: 'seed', seedNumber: row.seed_number }, [0, 0, row.seed_number])
    }
  }
  for (const line of phraseLines) {
    if (line.role !== 'known') continue
    for (const c of line.copies || []) {
      if (!courses.includes(c.courseCode)) { skipped.otherCourse += 1; continue }
      if (c.holder || c.standIn) { skipped.notEmpty += 1; continue }
      if (hasTake.has(slotKey(c.courseCode, 'phrase', c.phraseId))) { skipped.hasTake += 1; continue }
      const text = String(c.text || line.text || '').trim()
      if (text) add(c.courseCode, text, { target: 'phrase', phraseId: c.phraseId }, [line.pass || 9, line.batch || 0, line.readingOrder || 0])
    }
  }
  const cmp = (a, b) => { for (let i = 0; i < 3; i += 1) if (a.order[i] !== b.order[i]) return a.order[i] - b.order[i]; return 0 }
  return { entries: [...entries.values()].sort(cmp), skipped }
}

/**
 * THE LEGO PLAN, pure (job #386·AO). Every LEGO of the two courses whose known slot is empty → one entry per (course, exact
 * known text) carrying every such LEGO as a slot { target: 'lego', legoId }; order = earliest seed, then LEGO index.
 * Empty presentation (intro) slots are only LISTED (introsEmpty) — never an entry.
 * @param {{legoRows: object[], courses?: string[]}} p  legoRows: {course_code, lego_id, seed_number, lego_index, known_text, known_audio_id, presentation_audio_id, is_new, status}
 */
function legoPlanEntries({ legoRows = [], courses = COURSES }) {
  const entries = new Map()
  const skipped = { otherCourse: 0, notEmpty: 0, noText: 0 }
  const introsEmpty = []
  for (const l of legoRows) {
    if (!courses.includes(l.course_code)) { skipped.otherCourse += 1; continue }
    if (!l.presentation_audio_id && l.is_new) introsEmpty.push({ courseCode: l.course_code, legoId: l.lego_id, text: l.known_text, status: l.status })
    if (l.known_audio_id) { skipped.notEmpty += 1; continue }
    const text = String(l.known_text || '').trim()
    if (!text || !l.lego_id) { skipped.noText += 1; continue }
    const k = entryKey(l.course_code, text)
    const order = [l.seed_number || 0, l.lego_index || 0, 0]
    if (!entries.has(k)) entries.set(k, { courseCode: l.course_code, text, chars: text.length, order, slots: [] })
    const e = entries.get(k)
    if (order[0] < e.order[0] || (order[0] === e.order[0] && order[1] < e.order[1])) e.order = order
    if (!e.slots.some((s) => s.legoId === l.lego_id)) e.slots.push({ target: 'lego', legoId: l.lego_id, status: l.status, isNew: !!l.is_new })
  }
  const cmp = (a, b) => (a.courseCode === b.courseCode ? (a.order[0] - b.order[0]) || (a.order[1] - b.order[1]) : a.courseCode < b.courseCode ? -1 : 1)
  return { entries: [...entries.values()].sort(cmp), skipped, introsEmpty }
}

const cmpOrder = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2])

/**
 * THE PHRASE PLAN, pure (cs #639). Every practice phrase whose English slot is empty → one entry per (course, exact text).
 * order = [0 when some phrase of the entry has both Welsh clips (it plays at once) else 1, earliest seed, LEGO index].
 * The slot keeps its legoId only so seedPositionOfSlot can pace the voice; linkRequests names it by phraseId.
 * appLegos (course → Set of LEGO ids in the course file) drops phrases of LEGOs held out of the published course.
 * @param {{phraseRows: object[], courses?: string[], appLegos?: Object<string, Set<string>>}} p  phraseRows: {course_code, id, lego_id, known_text, known_audio_id, target1_audio_id, target2_audio_id}
 */
function phrasePlanEntries({ phraseRows = [], courses = COURSES, appLegos = {} }) {
  const entries = new Map()
  const skipped = { otherCourse: 0, component: 0, notInApp: 0, notEmpty: 0, noText: 0 }
  for (const p of phraseRows) {
    if (!courses.includes(p.course_code)) { skipped.otherCourse += 1; continue }
    if (p.phrase_role === 'component') { skipped.component += 1; continue } // never reaches the app
    if (appLegos[p.course_code] && !appLegos[p.course_code].has(p.lego_id)) { skipped.notInApp += 1; continue }
    if (p.known_audio_id) { skipped.notEmpty += 1; continue }
    const text = String(p.known_text || '').trim()
    if (!text || !p.id) { skipped.noText += 1; continue }
    const playable = !!(p.target1_audio_id && p.target2_audio_id)
    const m = /^S(\d+)L(\d+)/.exec(String(p.lego_id || ''))
    const order = [playable ? 0 : 1, m ? Number(m[1]) : 99999, m ? Number(m[2]) : 0]
    const k = entryKey(p.course_code, text)
    if (!entries.has(k)) entries.set(k, { courseCode: p.course_code, text, chars: text.length, order, slots: [] })
    const e = entries.get(k)
    if (cmpOrder(order, e.order) < 0) e.order = order
    if (!e.slots.some((s) => s.phraseId === p.id)) e.slots.push({ target: 'phrase', phraseId: p.id, legoId: p.lego_id || undefined, playable })
  }
  return { entries: [...entries.values()].sort((a, b) => cmpOrder(a.order, b.order) || a.courseCode.localeCompare(b.courseCode)), skipped }
}

/** sameWordsGaps output → the set of slots he already has a take of. */
function takeSlots(gaps) {
  const out = new Set()
  for (const [courseCode, ops] of Object.entries((gaps && gaps.byCourse) || {})) {
    for (const o of ops) {
      const op = o.op || {}
      if (op.target === 'seed') out.add(slotKey(courseCode, 'seed', op.seed_number))
      if (op.target === 'phrase') out.add(slotKey(courseCode, 'phrase', op.phrase_id))
    }
  }
  return out
}

/** The link-clip requests for every plan entry the render log holds a clip for: per course, ≤500 links each. */
function linkRequests(entries, renders, size = 500) {
  // slot → the link-clip slot name: seedNumber, phraseId or (job #386·AO) legoId.
  const clip = new Map()
  for (const r of renders) if (r.status >= 200 && r.status < 300 && r.body && r.body.audioId && !r.dry) clip.set(entryKey(r.courseCode, r.text), r.body.audioId)
  const byCourse = new Map()
  for (const e of entries) {
    const audioId = clip.get(entryKey(e.courseCode, e.text))
    if (!audioId) continue
    if (!byCourse.has(e.courseCode)) byCourse.set(e.courseCode, [])
    for (const s of e.slots) byCourse.get(e.courseCode).push({ ...(s.target === 'seed' ? { seedNumber: s.seedNumber } : s.target === 'lego' ? { legoId: s.legoId } : { phraseId: s.phraseId }), role: 'known', audioId })
  }
  const out = []
  for (const [courseCode, links] of byCourse) for (let i = 0; i < links.length; i += size) out.push({ courseCode, links: links.slice(i, i + size) })
  return out
}

/**
 * The render door's per-language stop (services/shared/exists-in-language-guard.cjs, job #352, 2026-11-02): these words
 * are already recorded in English in another voice, so a clone render would be a second performance. That refusal is
 * the ANSWER FOR THAT LINE — logged with the clips it names, never retried, the slot left empty for Aran's booth take
 * (or a person's decision to link one of the named clips). It is per line, so it does not stop the run (job #568:
 * ~12% of the plan hits it); every OTHER refusal still stops the run.
 */
const isExistsInLanguage = (r) => r.status === 409 && !!r.body && r.body.code === 'EXISTS_IN_LANGUAGE'

/** Which plan entries are still to ask for, given the log: an entry is done once it has a 2xx answer that is not a dry
 * run, or a (non-dry) EXISTS_IN_LANGUAGE refusal — asking again would only be refused again. */
function pendingEntries(entries, renders, { dry = false } = {}) {
  const done = new Set(renders.filter((r) => (dry ? true : !r.dry) && ((r.status >= 200 && r.status < 300) || isExistsInLanguage(r))).map((r) => entryKey(r.courseCode, r.text)))
  return entries.filter((e) => !done.has(entryKey(e.courseCode, e.text)))
}

/** The entries the bulk run left on EXISTS_IN_LANGUAGE (and never got a clip for), not yet answered 2xx in the granted log. */
function grantedEntries(entries, renders, grantedRenders, { dry = false } = {}) {
  const ok = (r) => r.status >= 200 && r.status < 300
  const left = new Set(renders.filter((r) => !r.dry && isExistsInLanguage(r)).map((r) => entryKey(r.courseCode, r.text)))
  for (const r of renders) if (!r.dry && ok(r)) left.delete(entryKey(r.courseCode, r.text))
  for (const r of grantedRenders) if ((dry ? true : !r.dry) && ok(r)) left.delete(entryKey(r.courseCode, r.text))
  return entries.filter((e) => left.has(entryKey(e.courseCode, e.text)))
}

/** A dry-run census log → per course: entries, slots, library hits, renders needed (+ chars), EXISTS_IN_LANGUAGE, other refusals. */
function censusSummary(rows) {
  const out = {}
  for (const r of rows) {
    const c = (out[r.courseCode] = out[r.courseCode] || { entries: 0, slots: 0, library: 0, librarySlots: 0, render: 0, renderSlots: 0, renderChars: 0, existsInLanguage: 0, eilSlots: 0, refused: 0, refusedSlots: 0, refusedCodes: {} })
    const n = (r.slots || []).length
    c.entries += 1; c.slots += n
    const src = r.body && r.body.source
    if (r.status >= 200 && r.status < 300 && src === 'library') { c.library += 1; c.librarySlots += n }
    else if (r.status >= 200 && r.status < 300) { c.render += 1; c.renderSlots += n; c.renderChars += (r.body && r.body.wouldSpendChars) || r.chars || String(r.text || '').length }
    else if (isExistsInLanguage(r)) { c.existsInLanguage += 1; c.eilSlots += n }
    else { c.refused += 1; c.refusedSlots += n; const k = (r.body && r.body.code) || r.code || String(r.status); c.refusedCodes[k] = (c.refusedCodes[k] || 0) + 1 }
  }
  return out
}

const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const arg = (name, dflt = null) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt }

async function buildPlan() {
  for (const p of [path.join(__dirname, '../../.env'), '/home/tomcassidy/SSi/ssi-dashboard-v7-clean/.env']) if (fs.existsSync(p) && !process.env.SUPABASE_URL) require('dotenv').config({ path: p, quiet: true })
  const { createClient } = require('@supabase/supabase-js')
  const q = require('../../services/voice-engine/recordist-queue.cjs')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const recordist = await q.resolveRecordist(db, VOICE)
  if (!recordist) throw new Error(`${VOICE} is not a recordist`)
  // The INTERNAL seed lines (seedId + duplicateOf), not buildQueue's wire lines: the wire shape carries the seed only
  // inside its line id and drops a seed line's duplicates, so a plan built from it finds no seed slot at all.
  const lang = await q.buildLanguageLines(db, 'eng', { cache: new Map() })
  const seedLines = [...lang.byBucket.values()].flat().filter((l) => l.kind === 'seed' && l.role === 'known' && recordist.spellings.includes(l.voiceId))
  const seedRows = new Map()
  for (const c of COURSES) {
    const r = await fetch(`${POPTY}/api/production/${c}/seeds`, { signal: AbortSignal.timeout(300000) })
    if (!r.ok) throw new Error(`GET seeds ${c}: ${r.status}`)
    for (const s of (await r.json()).seeds || []) seedRows.set(s.id, s)
  }
  const plan = await q.getPhrasePlan(db)
  const phraseLines = recordist.spellings.flatMap((sp) => plan.byVoice.get(sp) || [])
  const hasTake = takeSlots(await q.sameWordsGaps({ db, recordist }))
  const out = planEntries({ seedLines, seedRows, phraseLines, hasTake })
  return { builtAt: new Date().toISOString(), ...out }
}

async function buildLegoPlan() {
  const legoRows = []
  for (const c of COURSES) {
    const r = await fetch(`${POPTY}/api/production/${c}/seeds?status=all`, { signal: AbortSignal.timeout(600000) })
    if (!r.ok) throw new Error(`GET seeds ${c}: ${r.status}`)
    for (const s of (await r.json()).seeds || []) for (const l of s.legos || []) legoRows.push({ ...l, course_code: l.course_code || c })
  }
  return { builtAt: new Date().toISOString(), scope: 'legos', ...legoPlanEntries({ legoRows }) }
}

async function buildPhrasePlan(courseFiles, fromCopy) {
  const phraseRows = []
  const appLegos = {}
  if (courseFiles) for (const c of COURSES) appLegos[c] = new Set(JSON.parse(fs.readFileSync(path.join(courseFiles, `${c}.json`), 'utf8')).phrases.map((p) => p.legoId))
  if (fromCopy) {
    const got = await require('./phrase-rows-from-copy.cjs').phraseRowsFromCopy(COURSES)
    const existing = got.existing.filter((e) => !appLegos[e.courseCode] || appLegos[e.courseCode].has(e.legoId))
    fs.writeFileSync(PHRASE_FILES.EXISTING, JSON.stringify(existing, null, 1)) // for link --phrases --from
    const have = new Set(got.existing.map((e) => e.phraseId))
    return { builtAt: new Date().toISOString(), scope: 'phrases', copy: process.env.QA_COPY_DB, existing: existing.length, existingPlaysNow: existing.filter((e) => e.playsNow).length,
      ...phrasePlanEntries({ phraseRows: got.phraseRows.filter((p) => !have.has(p.id)), appLegos }) }
  }
  for (const c of COURSES) {
    const r = await fetch(`${POPTY}/api/production/${c}/seeds?status=all`, { signal: AbortSignal.timeout(600000) })
    if (!r.ok) throw new Error(`GET seeds ${c}: ${r.status}`)
    for (const s of (await r.json()).seeds || []) for (const l of s.legos || []) for (const p of l.basket_phrases || []) phraseRows.push({ ...p, lego_id: l.lego_id, course_code: c })
  }
  return { builtAt: new Date().toISOString(), scope: 'phrases', ...phrasePlanEntries({ phraseRows, appLegos }) }
}

/** --phrases: per course, what a run would cost and how many phrases it makes playable at once. */
function phraseSummary(entries) {
  const s = {}
  for (const e of entries) {
    const c = (s[e.courseCode] = s[e.courseCode] || { texts: 0, chars: 0, phraseSlots: 0, playableTexts: 0, playableChars: 0, playableSlots: 0 })
    c.texts += 1; c.chars += e.chars; c.phraseSlots += e.slots.length
    if (e.order[0] === 0) { c.playableTexts += 1; c.playableChars += e.chars }
    c.playableSlots += e.slots.filter((x) => x.playable).length
  }
  return s
}

function summary(entries) {
  const s = {}
  for (const e of entries) {
    const c = (s[e.courseCode] = s[e.courseCode] || { texts: 0, chars: 0, seedSlots: 0, phraseSlots: 0, pass1Texts: 0, pass2Texts: 0 })
    c.texts += 1; c.chars += e.chars
    for (const sl of e.slots) sl.target === 'seed' ? (c.seedSlots += 1) : sl.target === 'lego' ? (c.legoSlots = (c.legoSlots || 0) + 1) : (c.phraseSlots += 1)
    if (e.order[0] === 1) c.pass1Texts += 1
    if (e.order[0] === 2) c.pass2Texts += 1
  }
  return s
}

async function main() {
  const mode = process.argv[2]
  fs.mkdirSync(DIR, { recursive: true })
  const legos = process.argv.includes('--legos')
  const phrases = process.argv.includes('--phrases')
  if (legos && phrases) throw new Error('--legos and --phrases are separate runs')
  if (legos && process.argv.includes('--granted')) throw new Error('--granted is the phrase run\'s #740 grant; it does not combine with --legos')
  const own = legos ? LEGO_FILES : phrases ? PHRASE_FILES : null
  const PLAN = own ? own.PLAN : PLAN_DEFAULT, RENDER_LOG = own ? own.RENDER_LOG : RENDER_LOG_DEFAULT, LINK_LOG = own ? own.LINK_LOG : LINK_LOG_DEFAULT
  const GRANTED_RENDERS = phrases ? PHRASE_FILES.GRANTED_RENDER_LOG : GRANTED_RENDER_LOG, GRANTED_LINKS = phrases ? PHRASE_FILES.GRANTED_LINK_LOG : GRANTED_LINK_LOG
  const PURPOSE = legos ? LEGO_PURPOSE : phrases ? PHRASE_PURPOSE : PURPOSE_DEFAULT, AGENT = legos ? 'aran-clone-english-fill --legos (job #386·AO)' : phrases ? 'aran-clone-english-fill --phrases (cs #639)' : AGENT_DEFAULT
  if (mode === 'plan') {
    const p = legos ? await buildLegoPlan() : phrases ? await buildPhrasePlan(arg('--course-files', ''), process.argv.includes('--from-copy')) : await buildPlan()
    fs.writeFileSync(PLAN, JSON.stringify(p))
    console.log(JSON.stringify({ plan: PLAN, entries: p.entries.length, existing: p.existing, existingPlaysNow: p.existingPlaysNow, skipped: p.skipped, byCourse: phrases ? phraseSummary(p.entries) : summary(p.entries), ...(legos ? { introsEmpty: p.introsEmpty } : {}) }, null, 1))
    return
  }
  const plan = fs.existsSync(PLAN) ? JSON.parse(fs.readFileSync(PLAN, 'utf8')) : null
  if (!plan) throw new Error(`no plan at ${PLAN} — run plan first`)
  if (mode === 'status') {
    const renders = readJsonl(RENDER_LOG).filter((r) => !r.dry)
    const ok = renders.filter((r) => r.status >= 200 && r.status < 300)
    console.log(JSON.stringify({ planEntries: plan.entries.length, pending: pendingEntries(plan.entries, renders).length,
      rendered: ok.filter((r) => r.body.source === 'rendered').length, library: ok.filter((r) => r.body.source === 'library').length,
      charsSpent: ok.reduce((n, r) => n + (r.body.charsSpent || 0), 0),
      existsInLanguage: renders.filter(isExistsInLanguage).length,
      refused: renders.filter((r) => !(r.status >= 200 && r.status < 300) && !isExistsInLanguage(r)).length,
      linked: readJsonl(LINK_LOG).reduce((n, l) => n + (l.linked || 0), 0) }, null, 1))
    return
  }
  if (mode === 'census') {
    // Job #578: READ-ONLY census of the EXISTS_IN_LANGUAGE refusals. Asks the render door with dryRun:true for every
    // plan entry (the door's per-language stop answers a dry run too; nothing is rendered or spent), never stops on
    // another answer, and logs each answer to census.jsonl (not render.jsonl, so the real run's ledger is untouched).
    const CENSUS_LOG = own ? own.CENSUS_LOG : path.join(DIR, 'census.jsonl')
    const done = new Set(readJsonl(CENSUS_LOG).map((r) => entryKey(r.courseCode, r.text)))
    const todo = plan.entries.filter((e) => !done.has(entryKey(e.courseCode, e.text)))
    const conc = Number(arg('--concurrency', '6')) || 6
    let i = 0, hits = 0
    await Promise.all(Array.from({ length: conc }, async () => {
      while (i < todo.length) {
        const e = todo[i++]
        let status = 0, body = {}
        try {
          const r = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT },
            body: JSON.stringify({ courseCode: e.courseCode, role: 'known', language: 'eng', text: e.text, seedPosition: entrySeedPosition(e) || undefined, purpose: own ? `dry run: ${PURPOSE}` : 'census (job #578): is this line already recorded in English? dry run, nothing rendered', dryRun: true }), signal: AbortSignal.timeout(60000) })
          status = r.status; body = await r.json().catch(() => ({}))
        } catch (err) { body = { error: String(err && err.name) } }
        const hit = isExistsInLanguage({ status, body }); if (hit) hits += 1
        fs.appendFileSync(CENSUS_LOG, JSON.stringify({ courseCode: e.courseCode, text: e.text, chars: e.chars, slots: e.slots, status, code: body.code || body.source || null, existing: hit ? body.existing : undefined, body: own ? body : undefined }) + '\n')
      }
    }))
    console.log(`census asked ${todo.length} of ${plan.entries.length}; EXISTS_IN_LANGUAGE ${hits}; log ${CENSUS_LOG}`)
    if (own) console.log(JSON.stringify(censusSummary(readJsonl(CENSUS_LOG)), null, 1))
    return
  }
  if (mode === 'render') {
    const dry = process.argv.includes('--dry')
    const limit = Number(arg('--limit', '0')) || Infinity
    const maxChars = Number(arg('--max-chars', '0')) || Infinity
    // --only <file>: a JSON list of entryKey()s (job #592's spread probe, tools/audio/aran-clone-fill-probe.cjs pick) —
    // only those entries are asked, logged to the same render.jsonl so the bulk run skips them afterwards.
    const onlyFile = arg('--only')
    const only = onlyFile ? new Set(JSON.parse(fs.readFileSync(onlyFile, 'utf8'))) : null
    // --granted (job #740): only the EXISTS_IN_LANGUAGE leftovers, into their own log. Here an EXISTS_IN_LANGUAGE answer
    // means the grant is not in force — it STOPS the run like any other refusal.
    const granted = process.argv.includes('--granted')
    const log = granted ? GRANTED_RENDERS : RENDER_LOG
    const todo = (granted ? grantedEntries(plan.entries, readJsonl(RENDER_LOG), readJsonl(GRANTED_RENDERS), { dry }) : pendingEntries(plan.entries, readJsonl(RENDER_LOG), { dry }))
      .filter((e) => !only || only.has(entryKey(e.courseCode, e.text))).slice(0, limit)
    let spent = 0, asked = 0, existsInLanguage = 0
    for (const e of todo) {
      if (phrases) await waitForRoom()
      if (spent + e.chars > maxChars) { console.log(`STOP: --max-chars ${maxChars} reached (${spent} spent)`); break }
      let status = 0, body = {}
      try {
        const r = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT },
          body: JSON.stringify({ courseCode: e.courseCode, role: 'known', language: 'eng', text: e.text, seedPosition: entrySeedPosition(e) || undefined, purpose: granted && !phrases ? GRANTED_PURPOSE : PURPOSE, ...(granted && !phrases ? { job: '#740' } : {}), dryRun: dry }), signal: AbortSignal.timeout(300000) })
        status = r.status; body = await r.json().catch(() => ({}))
      } catch (err) { body = { error: String(err && err.name) } }
      asked += 1
      fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), courseCode: e.courseCode, text: e.text, chars: e.chars, dry, status, body }) + '\n')
      if (!granted && isExistsInLanguage({ status, body })) { existsInLanguage += 1; continue }
      if (!(status >= 200 && status < 300)) { console.log(`STOP on ${status}: ${JSON.stringify(body).slice(0, 400)}`); break }
      spent += body.charsSpent || 0
    }
    console.log(`asked ${asked} of ${todo.length}; charsSpent ${spent}; already in English (EXISTS_IN_LANGUAGE, left empty) ${existsInLanguage}${dry ? ' (dry run)' : ''}`)
    return
  }
  if (mode === 'link') {
    const dry = process.argv.includes('--dry')
    const granted = process.argv.includes('--granted')
    const LINK = granted ? GRANTED_LINKS : LINK_LOG
    const linkedAlready = new Set(readJsonl(LINK).filter((l) => !l.dry).flatMap((l) => l.okKeys || []))
    // --from <file> (--phrases): attach clips that already exist, a JSON list of {courseCode, phraseId, audioId}; nothing is recorded.
    // --limit N: only the first N links of the run (a first small batch to look at).
    const from = phrases ? arg('--from', '') : ''
    const size = legos ? LEGO_LINK_BATCH : phrases ? PHRASE_LINK_BATCH : 500
    const requests = from
      ? COURSES.map((c) => ({ courseCode: c, links: JSON.parse(fs.readFileSync(from, 'utf8')).filter((l) => l.courseCode === c).map((l) => ({ phraseId: l.phraseId, role: 'known', audioId: l.audioId })) }))
        .flatMap((q) => Array.from({ length: Math.ceil(q.links.length / size) }, (_, i) => ({ courseCode: q.courseCode, links: q.links.slice(i * size, (i + 1) * size) })))
      : linkRequests(plan.entries, readJsonl(granted ? GRANTED_RENDERS : RENDER_LOG), size)
    let left = phrases ? Number(arg('--limit', '0')) || Infinity : Infinity, sent = 0
    for (const req of requests) {
      const links = req.links.filter((l) => !linkedAlready.has(`${req.courseCode}|${l.seedNumber ?? l.legoId ?? l.phraseId}`))
      if (links.length > left) links.length = Math.max(0, left)
      if (!links.length) continue
      if (phrases) {
        if (sent++ && !dry) await new Promise((r) => setTimeout(r, PHRASE_LINK_GAP_MS))
        await waitForRoom()
        left -= links.length
      }
      const r = await fetch(`${POPTY}/api/production/${req.courseCode}/link-clip`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT },
        body: JSON.stringify({ links, dryRun: dry }), signal: AbortSignal.timeout(300000) })
      const out = await r.json().catch(() => ({}))
      const results = out.results || []
      const okKeys = results.map((x, i) => (x.ok ? `${req.courseCode}|${links[i].seedNumber ?? links[i].legoId ?? links[i].phraseId}` : null)).filter(Boolean)
      const refused = results.filter((x) => !x.ok)
      fs.appendFileSync(LINK, JSON.stringify({ at: new Date().toISOString(), courseCode: req.courseCode, dry, status: r.status, asked: links.length, linked: dry ? 0 : okKeys.length, okKeys: dry ? [] : okKeys, ...(phrases && !dry ? { undo: links.filter((_, i) => results[i] && results[i].ok) } : {}), refused: refused.slice(0, 20) }) + '\n')
      console.log(req.courseCode, r.status, 'asked', links.length, 'ok', okKeys.length, 'refused', refused.length, refused.length ? JSON.stringify(refused.slice(0, 3)) : '')
      if (!r.ok) break
    }
    return
  }
  console.error('usage: [--legos | --phrases] plan | render --limit N [--dry] [--max-chars N] | link [--dry] | status | census [--concurrency N]'); process.exit(1)
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1) })

module.exports = { COURSES, LEGO_LINK_BATCH, legoPlanEntries, phrasePlanEntries, phraseSummary, censusSummary, entrySeedPosition, planEntries, takeSlots, linkRequests, pendingEntries, grantedEntries, entryKey, slotKey }
