#!/usr/bin/env node
/**
 * welsh-v2-recording-count.cjs — READ-ONLY. How much has each voice of the two Welsh relaunch courses
 * (cym_nv2_for_eng North, cym_sv2_for_eng South) recorded, counted from LAST NIGHT'S DATABASE COPY.
 *
 * Job #951·AN (Aran, 2026-12-02). Aran decides when the first ~200-line batch goes to learners; his ruling of
 * 2026-10-13 is that a course publishes at the pace of its SLOWER Welsh voice (North: Catrin + Aran; South:
 * Dan + Eleri). Before this tool nobody could say how far each voice had got: the booth's own count lives
 * behind GET routes that log a booth arrival, and the admin page needs a God-admin session.
 *
 * COPY ONLY, BY CONSTRUCTION. It refuses to run unless QA_COPY_DB is set and DATABASE_URL names that
 * database — i.e. ~/ssi-restore/qa-copy.env (or qa-copy-fresh.env) is loaded:
 *   set -a; . ~/ssi-restore/qa-copy.env; set +a
 *   node tools/recording/welsh-v2-recording-count.cjs [--json] [--seeds-only] [--silent-phrases]
 * --silent-phrases (cs #639) adds, per course, every practice phrase with NO Welsh clip on either side (the app skips
 * it), and for each cast voice where the booth has it: pass, batch and held, or why the booth does not list it.
 * It issues SELECTs only, calls no Popty route (no booth GET, so no artist is logged as arriving), and writes
 * one evidence file under ~/ssi-evidence (tools/lib/evidence-path.cjs).
 *
 * WHAT IT COUNTS, and the decisions that make the numbers mean something:
 *   - THE CAST is the booth's own: seedCastEntry over the course's voice_config and the language policies
 *     (recordist-queue.cjs), so target1/target2/known name exactly the voice the booth asks to read them.
 *   - RUNNING ORDER: course_running_order positions. A seed not in it is DROPPED and counted nowhere;
 *     everything is walked by position, never by seed number (block seeds >= 1000 sit mid-course).
 *   - HUMAN vs SYNTHETIC is decided from the CLIP ROW the slot points at, never from text: isHumanClip
 *     (human-take-guard.cjs: origin 'human' or a human_* voice id). A human clip by the CAST voice (any alias
 *     spelling) is a take by that voice; a human clip by anyone else is counted apart, never as theirs.
 *     Anything non-human is synthetic; Aran's Cartesia clone stand-in (aran-clone-standin.cjs
 *     isReplaceableStandIn) is named separately from other synthetic speech.
 *   - BY SLOT, NOT BY TEXT: a take counts only once it is LINKED into the slot a learner plays. A take the
 *     booth holds by its words but that is not yet linked is not counted here (the booth's own
 *     isLineRecorded would count it). That is deliberate: this answers "what would a learner hear".
 *   - A LINE is what the booth treats as one recording: copies with the same spoken words (spokenWordsKey,
 *     job #198) collapse to one line. A line is HUMAN when every copy's slot holds the cast voice's take;
 *     PART-LINKED when some copies do and some are still silent (a linking gap, not a reading gap);
 *     SYNTHETIC when its slot holds the clone / TTS; NOTHING when every copy is empty.
 *   - PRACTICE-PHRASE BATCHES are the booth's own cut (phrase-queue.cjs planCourse, BATCH_LINES 200, pass 1
 *     then pass 2), built with the booth's own holderOf/isMine/standInOf, so "North batch 3" here is the batch
 *     Catrin and Aran see. A phrase slot held by another voice's clip is not booth work and is counted apart.
 *   - PUBLISHABLE (two readings): pass-1 batch k is READY when, on BOTH Welsh sides, no served seed, LEGO or pass-1
 *     phrase slot up to batch k's last running-order position is silent or synthetic (a human take by another voice
 *     passes: the booth never asks the cast voice to read over it). READY-CAST-ONLY is stricter: every booth line of
 *     batches 1..k, and every seed and LEGO up to there, is the cast voice's own take. Counted from batch 1, no gaps.
 *     The English (known) side is reported, not gated:
 *     Aran's clone stands in there by his own ruling (job #557).
 *   - ONE-VOICE (readyOneVoice, Aran 2026-12-02): batch k is ready when every slot up to its end holds a human take on AT
 *     LEAST ONE Welsh side; the slot then plays in that voice alone. Blockers are slots with no human take on either side.
 */
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const agentDb = require('../../services/shared/agent-db.cjs')
const { evidencePath } = require('../lib/evidence-path.cjs')
const q = require('../../services/voice-engine/recordist-queue.cjs')
const phraseQueue = require('../../services/voice-engine/phrase-queue.cjs')
const { withoutRetired } = require('../../services/shared/policy-voice-patch.cjs')
const { canonicalLanguage } = require('../../services/shared/clip-identity.cjs')
const { spokenWordsKey } = require('../../services/shared/spoken-words.cjs')
const { isHumanClip } = require('../../services/shared/human-take-guard.cjs')
const { isReplaceableStandIn } = require('../../services/shared/aran-clone-standin.cjs')

const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const ROLES = ['target1', 'target2', 'known']
const WELSH_ROLES = ['target1', 'target2']
const args = new Set(process.argv.slice(2))

/** Refuse anything but the nightly copy: QA_COPY_DB must be set and be the database DATABASE_URL names. */
function assertCopy() {
  const db = process.env.QA_COPY_DB
  const url = process.env.DATABASE_URL || ''
  // Parsed by hand, not new URL(): the copy's url is a socket url (empty host, ?host=<dir>), which URL rejects.
  const m = /^[a-z]+:\/\/[^/]*\/([^?#]+)/i.exec(url)
  const named = m ? decodeURIComponent(m[1]) : ''
  if (!db || !named || named !== db) {
    console.error('refused: load the nightly copy first (set -a; . ~/ssi-restore/qa-copy.env; set +a). This tool never reads the live database.')
    process.exit(2)
  }
  return db
}

/** When the copy was built: ~/ssi-restore/copy-state.json when it names this database, else the db name's stamp. */
function copyBuiltAt(db) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'ssi-restore', 'copy-state.json'), 'utf8'))
    if (s.db === db && s.built) return s.built
  } catch { /* fall through */ }
  const m = /(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})(\d{2})z/i.exec(db)
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z (snapshot time from the copy's name)` : null
}

/** Classify one slot for one role's cast. */
function slotState(clipId, clip, { courseCode, role, spellings }) {
  if (!clipId) return 'nothing'
  if (!clip) return 'unreadable'
  if (isHumanClip(clip)) return spellings.includes(clip.voice_id) ? 'human' : 'human_other_voice'
  if (isReplaceableStandIn({ courseCode, role, voiceId: clip.voice_id })) return 'clone'
  return 'synthetic'
}

/** A line's state from its copies' slot states. */
function lineState(states) {
  const n = states.length
  const human = states.filter((s) => s === 'human').length
  if (human === n) return 'human'
  if (human > 0) return states.every((s) => s === 'human' || s === 'nothing') ? 'part_linked' : 'mixed'
  if (states.some((s) => s === 'clone')) return 'clone'
  if (states.some((s) => s === 'synthetic')) return 'synthetic'
  if (states.some((s) => s === 'human_other_voice')) return 'human_other_voice'
  if (states.some((s) => s === 'unreadable')) return 'unreadable'
  return 'nothing'
}

const tally = (list) => list.reduce((t, x) => { t[x] = (t[x] || 0) + 1; return t }, {})

/** Collapse rows to lines by spoken words, in the order given (earliest copy keeps the line). */
function collapse(rows, textOf) {
  const lines = new Map()
  for (const r of rows) {
    const text = String(textOf(r) || '').trim()
    if (!text) continue
    const k = spokenWordsKey(text)
    if (!lines.has(k)) lines.set(k, { text, position: r.__position, copies: [] })
    lines.get(k).copies.push(r)
  }
  return [...lines.values()]
}

/** Pure: phrases of served seeds with no Welsh clip at all, each with its place on every cast Welsh voice's booth list. */
function silentPhrases({ phrases, legos, positions, plan, cast }) {
  const roles = WELSH_ROLES.filter((r) => cast[r])
  const boothOf = Object.fromEntries(roles.map((r) => [r, new Map(plan.linesByRole[r].flatMap((l) => l.copies.map((cp) => [cp.phraseId, { line: l.id, pass: l.pass, batch: l.batch, held: !!cp.flagged }])))]))
  const newLegos = new Set(legos.filter((l) => l.is_new).map((l) => `${l.seed_number}:${l.lego_index}`))
  return phrases.filter((p) => positions.has(p.seed_number) && !p.target1_audio_id && !p.target2_audio_id)
    .map((p) => ({
      id: p.id, position: positions.get(p.seed_number), seed: p.seed_number, role: p.phrase_role, welsh: p.target_text, english: p.known_text,
      booth: Object.fromEntries(roles.map((r) => [cast[r].voiceId, boothOf[r].get(p.id)
        || { notListed: newLegos.has(`${p.seed_number}:${p.lego_index}`) ? 'repeats another phrase of its LEGO' : 'its LEGO is not new in this seed' }])),
    }))
    .sort((a, b) => (a.position - b.position) || a.id.localeCompare(b.id))
}

async function readCourse(pg, code) {
  const one = async (sql, params) => (await pg.query(sql, params)).rows
  const [course] = await one('SELECT course_code, voice_config, target_lang, known_lang, dialect FROM courses WHERE course_code = $1', [code])
  const order = await one('SELECT seed_number, position FROM course_running_order WHERE course_code = $1 ORDER BY position', [code])
  const seeds = await one('SELECT id::text AS id, seed_number, status, known_text, target_text, known_audio_id::text AS known_audio_id, target1_audio_id::text AS target1_audio_id, target2_audio_id::text AS target2_audio_id FROM course_seeds WHERE course_code = $1', [code])
  const legos = await one('SELECT id::text AS id, seed_number, lego_index, is_new, known_text, target_text, known_audio_id::text AS known_audio_id, target1_audio_id::text AS target1_audio_id, target2_audio_id::text AS target2_audio_id FROM course_legos WHERE course_code = $1', [code])
  const phrases = args.has('--seeds-only') ? [] : await one(
    `SELECT id::text AS id, seed_number, lego_index, position, phrase_role, target_text, known_text,
            known_audio_id::text AS known_audio_id, target1_audio_id::text AS target1_audio_id, target2_audio_id::text AS target2_audio_id
       FROM course_practice_phrases WHERE course_code = $1 AND phrase_role = ANY($2::text[])`, [code, ['build', 'use', 'practice']])
  const flags = args.has('--seeds-only') ? [] : await one('SELECT phrase_id, flagged FROM phrase_proof_flags WHERE course_code = $1', [code])
  return { course, order, seeds, legos, phrases, flags }
}

async function main() {
  const dbName = assertCopy()
  const builtAt = copyBuiltAt(dbName)
  const pg = await agentDb.connect({ url: process.env.DATABASE_URL, app: 'agent:welsh-v2-recording-count' })
  const out = { copy: { database: dbName, builtAt }, definitions: 'see the header of tools/recording/welsh-v2-recording-count.cjs', courses: {} }
  try {
    const policies = (await pg.query('SELECT language, voices FROM language_recording_policy ORDER BY language')).rows
      .map((row) => (row && row.voices ? { ...row, voices: withoutRetired(row.voices) } : row))
    const voicesFor = (lang) => q.policyVoiceList(policies.find((row) => { try { return canonicalLanguage(row.language) === lang } catch { return false } }))

    for (const code of COURSES) {
      const { course, order, seeds, legos, phrases, flags } = await readCourse(pg, code)
      if (!course) { out.courses[code] = { gap: 'course row not in the copy' }; continue }
      const tl = canonicalLanguage(course.target_lang)
      const kl = canonicalLanguage(course.known_lang)
      const t = q.seedCastEntry(course, voicesFor(tl))
      const k = q.seedCastEntry(course, voicesFor(kl))
      const cast = {}
      for (const role of WELSH_ROLES) if (t[role] && t[role].voiceId) cast[role] = t[role]
      if (k.known && k.known.voiceId) cast.known = k.known
      const spellingsOf = (role) => (cast[role] ? [cast[role].voiceId, ...(cast[role].aliases || [])] : [])

      const positions = new Map()
      for (const o of order) if (!positions.has(o.seed_number)) positions.set(o.seed_number, o.position)
      const served = seeds.filter((s) => positions.has(s.seed_number))
        .map((s) => ({ ...s, __position: positions.get(s.seed_number) }))
        .sort((a, b) => a.__position - b.__position)
      const servedLegos = legos.filter((l) => positions.has(l.seed_number))
        .map((l) => ({ ...l, __position: positions.get(l.seed_number) }))
        .sort((a, b) => (a.__position - b.__position) || (a.lego_index - b.lego_index))

      // Every clip any counted slot points at, by primary key.
      const ids = new Set()
      for (const r of [...served, ...servedLegos, ...phrases]) for (const role of ROLES) if (r[`${role}_audio_id`]) ids.add(r[`${role}_audio_id`])
      const clips = await agentDb.clipMap(pg, [...ids], { cols: 'id::text AS id, voice_id, origin' })
      const stateOf = (row, role) => slotState(row[`${role}_audio_id`], clips.get(row[`${role}_audio_id`]), { courseCode: code, role, spellings: spellingsOf(role) })

      const c = out.courses[code] = {
        cast: Object.fromEntries(Object.entries(cast).map(([r, e]) => [r, e.voiceId])),
        servedSeeds: served.length,
        droppedSeeds: seeds.length - served.length,
        voices: {},
      }

      // SEEDS and LEGOs: per role, lines collapsed by spoken words, in running order.
      const firstGapPosition = {}
      for (const role of ROLES) {
        if (!cast[role]) continue
        const textOf = (r) => (role === 'known' ? r.known_text : r.target_text)
        const seedLines = collapse(served, textOf).map((l) => ({ ...l, state: lineState(l.copies.map((r) => stateOf(r, role))) }))
        const legoLines = collapse(servedLegos, textOf).map((l) => ({ ...l, state: lineState(l.copies.map((r) => stateOf(r, role))) }))
        const firstGap = [...seedLines, ...legoLines].filter((l) => l.state !== 'human').reduce((m, l) => Math.min(m, l.position), Infinity)
        firstGapPosition[role] = firstGap
        c.voices[role] = {
          voiceId: cast[role].voiceId,
          seeds: { lines: seedLines.length, ...tally(seedLines.map((l) => l.state)) },
          legos: { lines: legoLines.length, ...tally(legoLines.map((l) => l.state)) },
          // Seeds + LEGOs are fully human up to (not including) this running-order position.
          seedsAndLegosHumanUpToPosition: firstGap === Infinity ? 'all' : firstGap - 1,
        }
      }

      if (args.has('--seeds-only')) continue

      // PRACTICE PHRASES: the booth's own plan and cut (same holderOf / isMine / standInOf as buildPhrasePlan).
      const allSpellings = new Set(ROLES.flatMap(spellingsOf))
      const planRoles = {}
      for (const role of ROLES) {
        if (!cast[role]) continue
        planRoles[role] = {
          holderOf: (p, rl) => { const id = p[`${rl}_audio_id`]; if (!id) return ''; const v = (clips.get(id) || {}).voice_id; return allSpellings.has(v) ? v : 'other' },
          isMine: (v) => spellingsOf(role).includes(v),
          standInOf: (p, rl) => { const id = p[`${rl}_audio_id`]; return id && isReplaceableStandIn({ courseCode: code, role: rl, voiceId: (clips.get(id) || {}).voice_id }) ? id : null },
        }
      }
      const plan = phraseQueue.planCourse({ courseCode: code, positions, legos, phrases, roles: planRoles,
        flagged: new Set(flags.filter((f) => f.flagged).map((f) => f.phrase_id)) })
      const byId = new Map(phrases.map((p) => [p.id, p]))
      if (args.has('--silent-phrases')) c.silentPhrases = silentPhrases({ phrases, legos, positions, plan, cast })
      c.phraseBatches = plan.batches
      c.phraseStats = plan.stats

      // Per role: each booth line's state, per batch.
      const batchRows = {}   // role -> pass -> batch -> {lines, human, ..., lastPosition}
      for (const role of Object.keys(planRoles)) {
        const lines = plan.linesByRole[role].map((l) => ({ ...l, state: lineState(l.copies.map((cp) => stateOf(byId.get(cp.phraseId), role))) }))
        const per = {}
        for (const l of lines) {
          const b = ((per[l.pass] ||= {})[l.batch] ||= { lines: 0, lastPosition: 0, firstPosition: Infinity })
          b.lines += 1
          b[l.state] = (b[l.state] || 0) + 1
          b.lastPosition = Math.max(b.lastPosition, l.position)
          b.firstPosition = Math.min(b.firstPosition, l.position)
        }
        batchRows[role] = per
        const v = c.voices[role]
        v.phrases = { lines: lines.length, ...tally(lines.map((l) => l.state)) }
        v.phraseBatchesFullyHuman = {}
        for (const pass of [1, 2]) {
          const bs = Object.entries(per[pass] || {}).sort((a, b) => a[0] - b[0])
          v.phraseBatchesFullyHuman[pass] = { of: bs.length, full: bs.filter(([, b]) => (b.human || 0) === b.lines).length,
            leadingRun: (() => { let n = 0; for (const [, b] of bs) { if ((b.human || 0) === b.lines) n += 1; else break } return n })() }
        }
        v.phraseBatchDetail = per
      }

      // Played phrase slots the booth does not list (held by some other voice's clip), so nothing is hidden.
      const ordered = phraseQueue.orderCoursePhrases({ positions, legos, phrases }).units
      c.phraseSlots = {}
      for (const role of ROLES) {
        if (!cast[role]) continue
        c.phraseSlots[role] = { playedPhrases: ordered.length, ...tally(ordered.map((u) => stateOf(u.phrase, role))) }
      }

      // PUBLISHABLE pass-1 batches, two readings:
      //   ready          — nothing a learner would hear in batches 1..k is SILENT or SYNTHETIC on either Welsh side: every
      //                    served seed, LEGO and pass-1 phrase slot up to the batch's last position holds a HUMAN take
      //                    (the cast voice's, or another human's — a slot held by another human is never booth work,
      //                    fill-only, so the cast voice will never be asked to read it).
      //   readyCastOnly  — stricter: every one of those lines is the CAST voice's own take.
      const humanAny = (s) => s === 'human' || s === 'human_other_voice'
      const gaps = []
      for (const role of WELSH_ROLES) {
        if (!cast[role]) continue
        for (const s of served) { const st = stateOf(s, role); if (!humanAny(st)) gaps.push({ role, position: s.__position, kind: 'seed', seed: s.seed_number, state: st, text: s.target_text }) }
        for (const l of servedLegos) { const st = stateOf(l, role); if (!humanAny(st)) gaps.push({ role, position: l.__position, kind: 'lego', seed: l.seed_number, lego: l.lego_index, state: st, text: l.target_text }) }
        for (const u of ordered) { if (u.pass !== 1) continue; const st = stateOf(u.phrase, role); if (!humanAny(st)) gaps.push({ role, position: u.position, kind: 'phrase', seed: u.phrase.seed_number, state: st, text: u.phrase.target_text }) }
      }
      gaps.sort((a, b) => a.position - b.position)
      const nBatches = plan.batches[1] || 0
      const batchEnd = (b) => Math.max(...WELSH_ROLES.filter((r) => cast[r]).map((r) => (((batchRows[r] || {})[1] || {})[b] || {}).lastPosition || 0))
      let ready = 0
      let readyCastOnly = 0
      let castOnlyOpen = true
      for (let b = 1; b <= nBatches; b += 1) {
        const end = batchEnd(b)
        if (castOnlyOpen && WELSH_ROLES.filter((r) => cast[r]).every((role) => {
          const row = ((batchRows[role] || {})[1] || {})[b]
          return (!row || (row.human || 0) === row.lines) && firstGapPosition[role] > end
        })) readyCastOnly = b; else castOnlyOpen = false
        if (gaps.length && gaps[0].position <= end) break
        ready = b
      }
      // ONE-VOICE reading (Aran, 2026-12-02: "Where we don't have two voices, at this stage we will just go with
      // one voice"). A slot blocks only when NO cast Welsh voice holds a human take in it; a slot one voice has
      // recorded plays in that voice alone. Same slots, same batch ends, same human test as `ready`.
      const welshCast = WELSH_ROLES.filter((r) => cast[r])
      const oneVoiceGaps = []
      const singleVoice = {}
      const checkSlot = (row, position, kind, extra) => {
        const states = welshCast.map((role) => stateOf(row, role))
        const ok = states.map(humanAny)
        if (!ok.some(Boolean)) oneVoiceGaps.push({ position, kind, seed: row.seed_number, ...extra, states: Object.fromEntries(welshCast.map((r, i) => [r, states[i]])), text: row.target_text })
        else if (!ok.every(Boolean)) { const only = welshCast[ok.indexOf(true)]; (singleVoice[only] ||= []).push(position) }
      }
      for (const s of served) checkSlot(s, s.__position, 'seed', {})
      for (const l of servedLegos) checkSlot(l, l.__position, 'lego', { lego: l.lego_index })
      for (const u of ordered) if (u.pass === 1) checkSlot(u.phrase, u.position, 'phrase', {})
      oneVoiceGaps.sort((a, b) => a.position - b.position)
      let readyOneVoice = 0
      for (let b = 1; b <= nBatches; b += 1) {
        if (oneVoiceGaps.length && oneVoiceGaps[0].position <= batchEnd(b)) break
        readyOneVoice = b
      }
      const oneVoiceEnd = readyOneVoice ? batchEnd(readyOneVoice) : 0
      c.pass1BatchesReadyToPublish = { ready, readyCastOnly, readyOneVoice, of: nBatches, firstBlockers: gaps.slice(0, 8),
        silentOrSyntheticWelshSlots: tally(gaps.map((g) => `${g.role}:${g.kind}:${g.state}`)),
        oneVoiceBlockers: oneVoiceGaps.slice(0, 40), oneVoiceBlockerCount: oneVoiceGaps.length,
        // Slots up to the one-voice frontier that would play in ONE voice only: role -> count (the voice heard).
        singleVoiceSlotsThroughOneVoiceReady: Object.fromEntries(Object.entries(singleVoice).map(([r, ps]) => [r, ps.filter((x) => x <= oneVoiceEnd).length])) }
      c.pass1BatchRanges = Object.fromEntries(Array.from({ length: nBatches }, (_, i) => [i + 1, { toPosition: batchEnd(i + 1) }]))

      // WHO holds the slots that are not the cast voice's take, so "another human" and "synthetic" can be checked by name.
      c.otherHolders = {}
      for (const role of ROLES) {
        if (!cast[role]) continue
        const t = {}
        for (const r of [...served, ...servedLegos, ...ordered.map((u) => u.phrase)]) {
          const st = stateOf(r, role)
          if (st === 'human' || st === 'nothing') continue
          const v = (clips.get(r[`${role}_audio_id`]) || {}).voice_id || '(unreadable)'
          t[`${st} ${v}`] = (t[`${st} ${v}`] || 0) + 1
        }
        c.otherHolders[role] = Object.fromEntries(Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 8))
      }
    }
  } finally {
    await pg.end()
  }

  const file = evidencePath(`tools/recording/welsh-v2-recording-count-${dbName}.json`)
  fs.writeFileSync(file, JSON.stringify(out, null, 2))
  if (args.has('--json')) { console.log(JSON.stringify(out, null, 2)); return }
  console.log(`copy ${out.copy.database} built ${out.copy.builtAt}  (evidence: ${file})`)
  for (const [code, c] of Object.entries(out.courses)) {
    if (c.gap) { console.log(`\n${code}: GAP ${c.gap}`); continue }
    console.log(`\n${code}  served seeds ${c.servedSeeds}, dropped ${c.droppedSeeds}  cast ${JSON.stringify(c.cast)}`)
    for (const [role, v] of Object.entries(c.voices)) {
      console.log(`  ${role} ${v.voiceId}`)
      console.log(`    seeds   ${JSON.stringify(v.seeds)}`)
      console.log(`    legos   ${JSON.stringify(v.legos)}`)
      console.log(`    seeds+LEGOs human up to position ${v.seedsAndLegosHumanUpToPosition}`)
      if (v.phrases) console.log(`    phrases ${JSON.stringify(v.phrases)}  batches fully human: pass1 ${JSON.stringify(v.phraseBatchesFullyHuman[1])} pass2 ${JSON.stringify(v.phraseBatchesFullyHuman[2])}`)
    }
    if (c.silentPhrases) {
      console.log(`  phrases with no Welsh clip: ${c.silentPhrases.length}`)
      for (const [role, voice] of Object.entries(c.cast)) if (role !== 'known') console.log(`    ${voice}: ${JSON.stringify(tally(c.silentPhrases.map((p) => { const b = p.booth[voice]; return b.notListed ? `not listed: ${b.notListed}` : b.held ? 'listed, held' : `listed, pass ${b.pass}` })))}`)
    }
    if (c.phraseSlots) for (const [role, s] of Object.entries(c.phraseSlots)) console.log(`  phrase slots ${role}: ${JSON.stringify(s)}`)
    if (c.pass1BatchesReadyToPublish) console.log(`  pass-1 batches ready to publish: ${c.pass1BatchesReadyToPublish.ready} (cast voices only: ${c.pass1BatchesReadyToPublish.readyCastOnly}; one voice: ${c.pass1BatchesReadyToPublish.readyOneVoice}) of ${c.pass1BatchesReadyToPublish.of}  (phrase stats ${JSON.stringify(c.phraseStats)})`)
    if (c.pass1BatchesReadyToPublish) console.log(`  silent/synthetic Welsh slots: ${JSON.stringify(c.pass1BatchesReadyToPublish.silentOrSyntheticWelshSlots)}\n  first blockers: ${JSON.stringify(c.pass1BatchesReadyToPublish.firstBlockers.slice(0, 4))}`)
    if (c.otherHolders) for (const [role, h] of Object.entries(c.otherHolders)) console.log(`  not-the-cast-voice ${role}: ${JSON.stringify(h)}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
