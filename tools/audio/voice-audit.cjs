#!/usr/bin/env node
/**
 * VOICE AUDIT — "audit, fix" instead of every agent writing its own repoint script (job #53, Tom 2026-10-12 16:17Z).
 *
 * For a course, every live slot (*_audio_id on course_seeds / course_legos / course_practice_phrases) is compared with
 * resolveVoice (services/shared/resolve-voice.cjs) and counted:
 *   ok         the clip is in the resolved voice
 *   drift      the clip is in another voice — the fix moves these
 *   human      a human recording: never outranked, never moved
 *   refused    resolveVoice refuses the slot (a target language with no cast Tom chose) — nothing can fix it but a cast
 *   no-ruling  outside the coded policy (a non-English known side, …) — reported, never moved
 * plus `dangling` (a pointer naming no course_audio row: broken, phase8's job, not a voice question). NULL pointers are not slots here.
 *
 *   node tools/audio/voice-audit.cjs --course fra_for_eng [--json]           counts + the fix plan (read-only)
 *   node tools/audio/voice-audit.cjs --premium11 [--json]                     the 11 premium X_for_eng courses
 *   node tools/audio/voice-audit.cjs --course C --fix [--dry-run]             do it: reuse first, then (only with --max-chars) render
 *        [--max-chars N]  render budget for this run (default 0 = reuse only; spend is still the TTS guard's to allow)
 *        [--limit N]      at most N distinct texts this run          [--role known|target1|target2]
 *        [--twins-only]   only male slots playing their own row's female file (twin-check's set), relinked to any male clip first (job #312)
 *   node tools/audio/voice-audit.cjs --course C --list-unplayable [--json]    every slot whose clip cannot play: slot, text, voice, why (job #788)
 *   node tools/audio/voice-audit.cjs --course C --repoint-unplayable [--dry-run] [--max-chars N]   reuse-first repoint of those slots (job #788)
 *   node tools/audio/voice-audit.cjs --undo <ledger.jsonl> [--dry-run]       put every slot the ledger moved back (before-state asserted)
 *
 * The fix, per drifted (language, text, resolved voice): an existing clip in that voice is reused (any course, any role but a
 * pending/short one); else, with budget, ONE render through Popty's one route (POST /api/audio/render, voice named, voiceBound),
 * verified (voice, S3 key, duration) before any pointer moves. Presentation intros are reuse-only here: a Tom-006 intro is
 * rendered by the intro tooling (break tag, fade), never from an old intro's text. Every move is written ahead to an undo ledger
 * under ~/ssi-evidence (tools/lib/evidence-path.cjs), goes through setSlotPointer (resolveVoice + before-state), and the course's
 * content_version is bumped every 100 moves and at the end. Nothing is ever deleted.
 */
const { courseArg, courseArgs } = require('../../services/shared/current-course.cjs')
const fs = require('fs'), path = require('path')
for (const p of [path.join(__dirname, '../../.env.psql'), '/home/tomcassidy/ssi-dashboard-v7-clean/.env.psql']) if (fs.existsSync(p)) { require('dotenv').config({ path: p, quiet: true }); break }
for (const p of [path.join(__dirname, '../../.env'), '/home/tomcassidy/ssi-dashboard-v7-clean/.env']) if (fs.existsSync(p) && !process.env.SUPABASE_URL) { require('dotenv').config({ path: p, quiet: true }); break }
const rv = require('../../services/shared/resolve-voice.cjs')

const SLOT_COLUMNS = Object.freeze({
  course_seeds: ['known_audio_id', 'target1_audio_id', 'target2_audio_id'],
  course_legos: ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'],
  course_practice_phrases: ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'],
})
/** The 11 premium courses taught from English (Tom's "big" X_for_eng set, as tools/audio/tom006-english.cjs X11). */
const PREMIUM_11 = Object.freeze(['fra_for_eng', 'spa_for_eng', 'spa_mx_for_eng', 'deu_for_eng', 'zho_for_eng', 'ara_for_eng', 'por_for_eng', 'por_br_for_eng', 'kor_for_eng', 'jpn_for_eng', 'ita_for_eng'])
/** course_legos.presentation_audio_id is TEXT, every other pointer a uuid: compare as uuid. */
const ptr = (tbl, col) => (tbl === 'course_legos' && col === 'presentation_audio_id' ? `x.${col}::uuid` : `x.${col}`)
/**
 * The ids every slot of a course points at, ONE pass per table (3 scans, not 11): a lateral VALUES unrolls each row's pointer
 * columns, so a course's rows are read once per table instead of once per column (job #845: the 11-way union all ran 9-47 s on a
 * big course and the 5 s watchdog cancelled it). A body for `select ... from (<this>) u`, with $1 = course_code.
 */
const pointerIds = () => Object.entries(SLOT_COLUMNS).map(([tbl, cols]) =>
  `select v.id from ${tbl} x cross join lateral (values ${cols.map((c) => `(${ptr(tbl, c)})`).join(', ')}) v(id) where x.course_code = $1 and v.id is not null`).join(' union all ')
const usable = (alias) => `${alias}.s3_key is not null and ${alias}.s3_key not like 'pending/%' and coalesce(${alias}.duration_ms, 0) > 200`

/**
 * Pure. Classify grouped slot rows ({tbl, col, voice_id, language, origin, slots, texts}) for one course.
 * @returns {{ totals, byRole, groups }} groups carry status + resolved voice; totals sum slots per status; byRole sums them per slot role.
 * The app plays the slot pointer and nothing else (no voice choice at play time), so a slot is judged by the clip it points at:
 * older-voice takes that merely sit beside it in course_audio are neither counted nor drift (job #832).
 */
function classify(course, rows, cast) {
  const totals = { ok: 0, drift: 0, human: 0, refused: 0, 'no-ruling': 0, dangling: 0, unplayable: 0 }
  const groups = [], byRole = {}
  for (const r of rows) {
    const n = Number(r.slots)
    totals.unplayable += Number(r.unplayable || 0)
    if (!r.voice_id && !r.language) { totals.dangling += n; continue }
    const role = rv.roleOfColumn(r.col)
    let status, resolved = null, reason = null
    if (r.origin === 'human') status = 'human'
    else {
      const res = rv.resolveVoice({ course, role, language: r.language }, cast)
      if (res.status === 'no-ruling') { status = 'no-ruling'; reason = res.message }
      else if (res.status === 'refuse') { status = 'refused'; reason = res.reason }
      else { resolved = res.voiceId; status = rv.sameVoice(r.voice_id, res.voiceId) ? 'ok' : 'drift'; reason = res.rule }
    }
    totals[status] += n
    ;(byRole[role] ||= { ok: 0, drift: 0, human: 0, refused: 0, 'no-ruling': 0 })[status] += n
    groups.push({ ...r, role, slots: n, status, resolved, reason })
  }
  return { totals, byRole, groups }
}

/**
 * Pure. The target-voice coverage that matters: of the slots a learner HEARS as target language (target1 + target2), how many play
 * the cast voice. The headline ok count mixes in the English known side, which is a different voice policy and is usually far ahead
 * (spa_mx 2026-10-17: ~17k ok, almost all English Tom-006, while the Spanish side was ~100 of ~30k).
 * human and refused/no-ruling slots are outside the fraction (nothing can be moved there).
 */
function targetCoverage(byRole) {
  let ok = 0, drift = 0
  for (const r of ['target1', 'target2']) { ok += (byRole && byRole[r] && byRole[r].ok) || 0; drift += (byRole && byRole[r] && byRole[r].drift) || 0 }
  return { ok, drift, total: ok + drift, pct: ok + drift ? (100 * ok) / (ok + drift) : null }
}

/** Pure. One plain block of text for a course's audit. */
function render(code, { totals, byRole, groups, plan }) {
  const L = [`${code}: ok ${totals.ok} · drift ${totals.drift} · human ${totals.human} · refused ${totals.refused} · no-ruling ${totals['no-ruling']} · dangling ${totals.dangling} · unplayable ${totals.unplayable}`]
  if (byRole) {
    const tc = targetCoverage(byRole)
    if (tc.total) L.push(`  target voice in the cast: ${tc.ok} of ${tc.total} target slots (${tc.pct.toFixed(1)}%)`)
  }
  const drift = groups.filter((g) => g.status === 'drift').sort((a, b) => b.slots - a.slots)
  const by = new Map()
  for (const g of drift) { const k = `${g.role}: ${g.voice_id} -> ${g.resolved} (${g.reason})`; by.set(k, (by.get(k) || 0) + g.slots) }
  for (const [k, n] of by) L.push(`  drift ${n} ${k}`)
  const refused = new Map()
  for (const g of groups.filter((x) => x.status === 'refused')) { const k = `${g.role} ${g.reason}`; refused.set(k, (refused.get(k) || 0) + g.slots) }
  for (const [k, n] of refused) L.push(`  refused ${n} ${k}`)
  if (plan) L.push(`  fix plan: ${plan.texts} distinct texts over ${plan.slots} slots — reuse ${plan.reuseTexts} texts (${plan.reuseSlots} slots, free), render ${plan.renderTexts} texts (${plan.renderChars} chars)${plan.presentationRender ? `, ${plan.presentationRender} intro texts left to the intro tooling` : ''}`)
  return L.join('\n')
}

async function connect() {
  const { Client } = require('pg')
  // application_name names the tool in the watchdog; statement_timeout is never lifted (job #845).
  const pg = new Client({ connectionString: process.env.DATABASE_URL, application_name: 'voice-audit', statement_timeout: 5000 }); await pg.connect()
  const db = require('@supabase/supabase-js').createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
  return { pg, db }
}

/**
 * One statement per (table, slot column), each under the 5 s cap. A big course's join to course_audio runs past it, so a part that
 * times out whole is re-run in seed_number windows (tools/qa/lib/windowed-read.cjs) and the windows' groups are summed: slots and
 * unplayable add exactly; `texts` is a per-window distinct count, so it is a sum here (nothing reads it from this query).
 */
const timedOutWhole = new Set()
async function groupedSlots(pg, code) {
  const { windowedRead } = require('../qa/lib/windowed-read.cjs')
  const merged = new Map()
  for (const [tbl, cols] of Object.entries(SLOT_COLUMNS)) for (const col of cols) {
    const parts = await windowedRead((pred) => pg.query(`
    select '${tbl}' tbl, '${col}' col, ca.voice_id, ca.language, ca.origin, count(*) slots, count(distinct ca.text_normalized) texts,
      count(*) filter (where ca.id is not null and not (${usable('ca')})) unplayable
    from ${tbl} x left join course_audio ca on ca.id = ${ptr(tbl, col)} where x.course_code = $1 and x.${col} is not null${pred ? ` and ${pred}` : ''} group by 3, 4, 5`, [code]),
    { column: 'x.seed_number', memo: timedOutWhole, key: `${code}|${tbl}` })
    for (const { rows } of parts) for (const r of rows) {
      const k = [r.tbl, r.col, r.voice_id, r.language, r.origin].join('|')
      const m = merged.get(k)
      if (!m) merged.set(k, { ...r, slots: Number(r.slots), texts: Number(r.texts), unplayable: Number(r.unplayable) })
      else { m.slots += Number(r.slots); m.texts += Number(r.texts); m.unplayable += Number(r.unplayable) }
    }
  }
  return [...merged.values()]
}

/**
 * Clip census (job #832): every playable clip made FOR this course, by role and voice, split into the clips some slot points at
 * (what the app plays) and the clips nothing points at (older takes / unlinked renders that sit alongside). The app plays only
 * the slot pointers (*_audio_id on the three tables) — it never picks by voice — so a cast clip that exists but is unpointed is
 * a pointer gap, and an older-voice clip that is unpointed is not drift.
 */
async function clipCensus(pg, code) {
  const { rows } = await pg.query(`with p as (select distinct id from (${pointerIds()}) u)
    select ca.role, ca.voice_id, ca.origin, to_char(date_trunc('day', ca.created_at), 'YYYY-MM-DD') as day, count(*) clips, count(distinct ca.text_normalized) texts,
      count(*) filter (where p.id is not null) pointed
    from course_audio ca left join p on p.id = ca.id
    where ca.course_code = $1 and ca.role in ('known','target1','target2','presentation') and ${usable('ca')}
    group by 1, 2, 3, 4 order by 1, 4 desc, 2`, [code])
  return rows
}

/** Pure. Why a clip cannot play, or null when it can. Mirrors the SQL `usable()` above. */
function unplayableWhy(clip) {
  if (!clip) return 'no file (pointer names no clip)'
  if (!clip.s3_key) return 'no file (no s3 key)'
  if (String(clip.s3_key).startsWith('pending/')) return 'pending key'
  if (Number(clip.duration_ms || 0) <= 200) return '<=200ms'
  return null
}

/** Every slot of a course whose clip cannot play (job #788): slot, text, voice, why. NULL pointers are not slots. */
async function listUnplayable(pg, code) {
  const out = []
  for (const [tbl, cols] of Object.entries(SLOT_COLUMNS)) for (const col of cols) {
    const { rows } = await pg.query(`select x.id::text key, x.${col}::text aid, ca.id::text cid, ca.text, ca.text_normalized t, ca.language, ca.voice_id, ca.origin, ca.s3_key, ca.duration_ms
      from ${tbl} x left join course_audio ca on ca.id = ${ptr(tbl, col)} where x.course_code = $1 and x.${col} is not null and (ca.id is null or not (${usable('ca')}))`, [code])
    for (const r of rows) out.push({ tbl, col, key: r.key, from: r.aid, text: r.text, t: r.t, language: r.language, voice: r.voice_id, origin: r.origin, why: unplayableWhy(r.cid ? r : null) })
  }
  return out
}

/** The drifted slots of one (column, from-voice, language) group, in seed order. */
async function driftSlots(pg, code, g) {
  const { rows } = await pg.query(`select '${g.tbl}' tbl, '${g.col}' col, x.id::text key, x.seed_number pos, ca.id::text aid, ca.text_normalized t, ca.text tx, ca.language
    from ${g.tbl} x join course_audio ca on ca.id = ${ptr(g.tbl, g.col)}
    where x.course_code = $1 and ca.voice_id = $2 and ca.language = $3 and coalesce(ca.origin, '') <> 'human' order by x.seed_number nulls last`, [code, g.voice_id, g.language])
  return rows
}

/** Group drifted slots into fix items: one per (language, text, resolved voice). */
async function fixItems(pg, code, groups, roleFilter) {
  const items = new Map()
  for (const g of groups.filter((x) => x.status === 'drift' && (!roleFilter || x.role === roleFilter))) {
    for (const s of await driftSlots(pg, code, g)) {
      const k = `${s.language}|${s.t}|${g.resolved}|${g.role === 'presentation'}`
      if (!items.has(k)) items.set(k, { language: s.language, t: s.t, tx: s.tx, voice: g.resolved, role: g.role, pos: s.pos, slots: [] })
      const it = items.get(k); it.slots.push({ tbl: s.tbl, col: s.col, key: s.key, from: s.aid, course: code }); if (s.pos != null && (it.pos == null || s.pos < it.pos)) it.pos = s.pos
    }
  }
  return [...items.values()].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9))
}

/** Batch reuse lookup: one round trip per 2,000 items — (language, text, voice) → an existing usable clip id. */
async function attachReuse(pg, items) {
  for (let i = 0; i < items.length; i += 2000) {
    const chunk = items.slice(i, i + 2000)
    const { rows } = await pg.query(`with want as (select * from unnest($1::text[], $2::text[], $3::text[], $4::text[]) as w(i, t, lang, voice))
      select distinct on (w.i) w.i, ca.id::text id from want w join course_audio ca on ca.text_normalized = w.t and ca.language = w.lang
        and (ca.voice_id = w.voice or ca.voice_id = replace(w.voice, 'cartesia_', '')) and ${usable('ca')}
      order by w.i, ca.created_at`, [chunk.map((_, j) => String(i + j)), chunk.map((x) => x.t), chunk.map((x) => x.language), chunk.map((x) => rv.canonVoice(x.voice))])
    for (const r of rows) items[Number(r.i)].reuse = r.id
  }
}

async function planFor(pg, items) {
  const plan = { texts: items.length, slots: 0, reuseTexts: 0, reuseSlots: 0, renderTexts: 0, renderChars: 0, presentationRender: 0 }
  await attachReuse(pg, items)
  for (const it of items) {
    plan.slots += it.slots.length
    if (it.reuse) { plan.reuseTexts++; plan.reuseSlots += it.slots.length } else if (it.role === 'presentation') plan.presentationRender++
    else { plan.renderTexts++; plan.renderChars += String(it.tx || '').length }
  }
  return plan
}

async function audit(pg, db, code, cast, { withPlan = true, role = null } = {}) {
  const course = await rv.loadCourse(db, code)
  const out = classify(course, await groupedSlots(pg, code), cast)
  if (withPlan) { const items = await fixItems(pg, code, out.groups, role); out.plan = await planFor(pg, items); out.items = items }
  return out
}

/**
 * --twins-only (job #312, Tom 2026-11-02, r-2026-11-02-ssi-voices-a-slot-cast-for): the fix plan is ONLY the twin slots, i.e. a
 * male (target2) slot playing the very file its own row's target1 (female) slot plays. That is exactly the set
 * tools/audio/twin-check.cjs counts, read by its twinRows. Every other drifted slot is left alone: on spa/por/kor/ara/deu/jpn
 * the whole-course fix is ~12-15k slots, and Tom asked for the twins.
 * Pure. Twin rows -> fix items, one per (language, words, cast male voice). Human takes are never moved; slots with no
 * male cast are counted, never guessed.
 */
function twinFixItems(course, rows, cast) {
  const items = new Map()
  let uncast = 0, human = 0
  for (const r of rows) {
    if (r.origin === 'human') { human++; continue }
    const res = rv.resolveVoice({ course, role: 'target2', language: r.language }, cast)
    if (res.status !== 'voice') { uncast++; continue }
    const k = `${r.language}|${r.t}|${res.voiceId}`
    if (!items.has(k)) items.set(k, { language: r.language, t: r.t, tx: r.tx, voice: res.voiceId, role: 'target2', pos: r.pos, twinFiles: [], slots: [] })
    const it = items.get(k)
    it.slots.push({ tbl: r.tbl, col: 'target2_audio_id', key: r.key, from: r.aid, course: course.course_code })
    if (r.s3_key && !it.twinFiles.includes(r.s3_key)) it.twinFiles.push(r.s3_key)
    if (r.pos != null && (it.pos == null || r.pos < it.pos)) it.pos = r.pos
  }
  return { items: [...items.values()].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9)), uncast, human }
}

/**
 * Pure. Relink before render (Watson's amendment to #312, from Tom's question "are there male clips already recorded for these
 * texts that just are not linked to the slots?"): of the existing usable clips of the identical text and language, any course,
 * the cast male voice first, else an OLDER male voice (voices.gender), oldest first. A clip in a female voice, a clip whose
 * voice has no recorded gender, and a clip on the twin's own (female) file are never chosen.
 * @param {{voice:string, twinFiles:string[]}} item
 * @param {{id, voice_id, s3_key, gender, created_at}[]} candidates
 * @returns {{id:string, kind:'cast'|'other-male', voice_id:string}|null}
 */
function chooseTwinRelink(item, candidates) {
  const ok = (candidates || []).filter((c) => c && c.id && !item.twinFiles.includes(c.s3_key))
  const byAge = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))
  const cast = ok.filter((c) => rv.sameVoice(c.voice_id, item.voice)).sort(byAge)[0]
  if (cast) return { id: cast.id, kind: 'cast', voice_id: cast.voice_id }
  const male = ok.filter((c) => rv.normGender(c.gender) === 'm').sort(byAge)[0]
  return male ? { id: male.id, kind: 'other-male', voice_id: male.voice_id } : null
}

/** Existing usable clips of each item's text+language, with their voice's recorded gender; cast voice first, at most 10 each. */
async function attachTwinCandidates(pg, items) {
  for (let i = 0; i < items.length; i += 500) {
    const chunk = items.slice(i, i + 500)
    const voice = chunk.map((x) => rv.canonVoice(x.voice))
    const { rows } = await pg.query(`with want as (select * from unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[]) as w(i, t, lang, voice, bare))
      select w.i, c.* from want w cross join lateral (
        select ca.id::text id, ca.voice_id, ca.s3_key, ca.created_at::text created_at, g.gender
        from course_audio ca left join lateral (select vo.gender from voices vo where vo.voice_id in (ca.voice_id, 'cartesia_' || ca.voice_id, 'azure_' || ca.voice_id, 'xai_' || ca.voice_id) and vo.gender is not null limit 1) g on true
        where ca.text_normalized = w.t and ca.language = w.lang and ${usable('ca')} and coalesce(ca.veracity_pass, true)
        order by (ca.voice_id in (w.voice, w.bare)) desc, (g.gender ilike 'm%') desc nulls last, ca.created_at limit 10) c`,
    [chunk.map((_, j) => j), chunk.map((x) => x.t), chunk.map((x) => x.language), voice, voice.map((v) => String(v).replace(/^[a-z]+_/, ''))])
    for (const it of chunk) it.candidates = []
    for (const r of rows) chunk[Number(r.i)].candidates.push(r)
  }
}

/** Pure. The --twins-only plan: relinked in the cast voice, relinked to an older male voice, to render. */
function twinPlan(items) {
  // renderOnlyFemaleTexts / renderUngenderedTexts: of the texts left to render, how many have an existing clip that was passed
  // over because its voice is female, or because the voices table records no gender for it (an ungendered voice is never linked)
  const plan = { texts: items.length, slots: 0, relinkCastTexts: 0, relinkCastSlots: 0, relinkOtherTexts: 0, relinkOtherSlots: 0, renderTexts: 0, renderSlots: 0, renderChars: 0, renderOnlyFemaleTexts: 0, renderUngenderedTexts: 0 }
  for (const it of items) {
    const pick = chooseTwinRelink(it, it.candidates)
    it.reuse = pick && pick.id; it.reuseKind = pick && pick.kind
    plan.slots += it.slots.length
    if (!pick) {
      plan.renderTexts++; plan.renderSlots += it.slots.length; plan.renderChars += String(it.tx || '').length
      const other = (it.candidates || []).filter((c) => !it.twinFiles.includes(c.s3_key))
      if (other.some((c) => !rv.normGender(c.gender))) plan.renderUngenderedTexts++
      else if (other.length) plan.renderOnlyFemaleTexts++
    }
    else if (pick.kind === 'cast') { plan.relinkCastTexts++; plan.relinkCastSlots += it.slots.length }
    else { plan.relinkOtherTexts++; plan.relinkOtherSlots += it.slots.length }
  }
  return plan
}

async function twinAudit(pg, db, code, cast) {
  const { twinRows } = require('./twin-check.cjs')
  const course = await rv.loadCourse(db, code)
  const { items, uncast, human } = twinFixItems(course, await twinRows(pg, code), cast)
  await attachTwinCandidates(pg, items)
  return { items, plan: { ...twinPlan(items), uncast, human } }
}

/** Pure. One line for the twin plan. */
const renderTwinPlan = (code, p) => `${code} twins-only plan: ${p.slots} twin slots over ${p.texts} texts — relink cast ${p.relinkCastSlots} slots (${p.relinkCastTexts} texts), relink other male ${p.relinkOtherSlots} slots (${p.relinkOtherTexts} texts), render ${p.renderSlots} slots (${p.renderTexts} texts, ${p.renderChars} chars; of those, ${p.renderOnlyFemaleTexts} texts exist only in a female voice, ${p.renderUngenderedTexts} have a clip in a voice with no recorded gender)${p.uncast ? `, ${p.uncast} with no male cast (left)` : ''}${p.human ? `, ${p.human} human (left)` : ''}`

/** Pure. Who to tell and how: the ledger file for one fix run. */
const ledgerFile = (code) => require('../lib/evidence-path.cjs').evidencePath(`tools/audio/voice-audit/${code}-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`)

async function fix(pg, db, code, cast, { dryRun, maxChars, limit, role, twinsOnly = false }) {
  const { bumpCourseVersion } = require('../../services/shared/course-version.cjs')
  const { serviceIdentity } = require('../../services/shared/editor-identity.cjs')
  const { recordContentEdit } = require('../../services/shared/content-edit-log.cjs')
  const a = twinsOnly ? await twinAudit(pg, db, code, cast) : await audit(pg, db, code, cast, { role })
  console.log(twinsOnly ? renderTwinPlan(code, a.plan) : render(code, a))
  const agent = twinsOnly ? 'voice-audit-312' : 'voice-audit-53'
  const file = ledgerFile(code); if (!dryRun) fs.mkdirSync(path.dirname(file), { recursive: true })
  const log = (e) => { if (!dryRun) fs.appendFileSync(file, JSON.stringify({ ...e, course: code, at: new Date().toISOString() }) + '\n') }
  let ev = null
  const event = async () => ev || (ev = await recordContentEdit(db, { identity: serviceIdentity(agent), courseCode: code, surface: 'tools:audio/voice-audit', operation: 'update', detail: { why: twinsOnly ? 'job #312: twin male slots moved off the female file' : 'job #53: slots moved to the resolveVoice voice', ledger: file } }))
  let moved = 0, unbumped = 0, spent = 0, rendered = 0, reused = 0, refused = 0, skipped = 0, callFailed = false
  const bump = async () => { if (dryRun || !unbumped) return; const v = await bumpCourseVersion(db, code, 'patch'); if (!v) throw new Error(`content_version bump failed for ${code}`); log({ kind: 'bumped', v }); unbumped = 0 }
  const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
  try {
    for (const it of a.items.slice(0, limit)) {
      let to = it.reuse, how = 'reuse'
      if (!to) {
        if (it.role === 'presentation' || spent + String(it.tx).length > maxChars) { skipped++; continue }
        if (dryRun) { rendered++; spent += String(it.tx).length; continue }
        // A call that gets NO answer (Popty restarting under a deploy: job #312 saw one every 4-6 min) is not a refusal: stop
        // cleanly so the summary line still prints. Whatever the route made is in the library, so a later run reuses it free.
        let res
        try {
          res = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': agent },
            body: JSON.stringify({ courseCode: code, role: it.role, text: it.tx, language: it.language, voiceId: it.voice, voiceBound: true, purpose: `voice-audit: ${it.role} slot to its resolveVoice voice` }) })
        } catch (e) { callFailed = true; log({ kind: 'call-failed', t: it.t, error: String(e && e.message || e) }); console.log('RENDER CALL FAILED — stopping (no answer from the route):', String(e && e.message || e)); break }
        const r = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))
        if (!res.ok || !r.ok) { log({ kind: 'refused', t: it.t, r }); console.log('RENDER REFUSED — stopping (a refusal is the answer, never retried):', JSON.stringify(r).slice(0, 300)); break }
        const { rows: [ca] } = await pg.query(`select id::text, voice_id, s3_key, duration_ms from course_audio ca where id = $1 and ${usable('ca')}`, [r.audioId])
        if (!ca || !rv.sameVoice(ca.voice_id, it.voice) || (it.twinFiles && it.twinFiles.includes(ca.s3_key))) { log({ kind: 'verify-failed', t: it.t, r, ca }); console.log('VERIFY FAILED — stopping:', it.tx); break }
        to = ca.id; how = r.source === 'library' ? 'reuse' : 'render'; spent += r.charsSpent || 0
      }
      if (dryRun) { moved += it.slots.length; how === 'reuse' ? reused++ : rendered++; continue }
      log({ kind: 'intent', to, how, t: it.t, slots: it.slots })   // write-ahead: undo reads this
      const done = []
      for (const s of it.slots) {
        try { if (await rv.setSlotPointer(db, { tbl: s.tbl, key: s.key, col: s.col, from: s.from, to, courseCode: code, editEventId: await event(), sameGenderRepair: twinsOnly && it.reuseKind === 'other-male' && to === it.reuse })) { done.push(s); moved++; unbumped++ } }
        catch (e) { if (e.code !== 'VOICE_POLICY') throw e; refused++; console.log('REFUSED by resolveVoice:', e.message) }
      }
      log({ kind: 'swap', to, slots: done }); how === 'reuse' ? reused++ : rendered++
      if (unbumped >= 100) await bump()
    }
  } finally { await bump() }
  const line = `${code} fix${dryRun ? ' (dry run)' : ''}${callFailed ? ' (stopped: render call failed)' : ''}: ${moved} slots ${dryRun ? 'would move' : 'moved'} — ${reused} texts reused, ${rendered} rendered (${spent} chars), ${skipped} left (no budget / intro tooling), ${refused} refused${dryRun ? '' : `; undo: node tools/audio/voice-audit.cjs --undo ${file}`}`
  console.log(line)
  return { moved, reused, rendered, spent, skipped, refused, callFailed, ledger: dryRun ? null : file }
}

/**
 * Reuse-first repoint of unplayable slots (job #788). Per distinct (language, text): an existing PLAYABLE clip in any voice (E1,
 * the resolved voice ranked first); if resolveVoice refuses that clip for the slot, or none exists, ONE render through Popty's
 * route in the resolved voice. Slots whose resolveVoice is not a voice (refused / no-ruling) and human takes are left.
 * Write-ahead ledger (undoable with --undo), content_version bumped once at the end.
 */
async function repointUnplayable(pg, db, code, cast, { dryRun, maxChars }) {
  const { bumpCourseVersion } = require('../../services/shared/course-version.cjs')
  const { serviceIdentity } = require('../../services/shared/editor-identity.cjs')
  const { recordContentEdit } = require('../../services/shared/content-edit-log.cjs')
  const course = await rv.loadCourse(db, code)
  const slots = (await listUnplayable(pg, code)).filter((s) => s.text != null)   // a dangling pointer has no text to find a clip by
  const items = new Map()
  for (const s of slots) {
    if (s.origin === 'human') continue
    const role = rv.roleOfColumn(s.col), res = rv.resolveVoice({ course, role, language: s.language }, cast)
    if (res.status !== 'voice') continue
    const k = `${s.language}|${s.t}|${res.voiceId}`
    if (!items.has(k)) items.set(k, { language: s.language, t: s.t, tx: s.text, voice: res.voiceId, role, slots: [] })
    items.get(k).slots.push({ tbl: s.tbl, col: s.col, key: s.key, from: s.from, course: code })
  }
  const list = [...items.values()]
  for (const it of list) {
    // E1: language + text in ANY voice, the resolved voice ranked first, then the oldest
    const { rows } = await pg.query(`select ca.id::text id from course_audio ca where ca.text_normalized = $1 and ca.language = $2 and ${usable('ca')} and coalesce(ca.veracity_pass, true)
      order by (ca.voice_id = $3 or ca.voice_id = replace($3, 'cartesia_', '')) desc, ca.created_at limit 1`, [it.t, it.language, rv.canonVoice(it.voice)])
    it.reuse = rows[0] && rows[0].id
  }
  const file = ledgerFile(code); if (!dryRun) fs.mkdirSync(path.dirname(file), { recursive: true })
  const log = (e) => { if (!dryRun) fs.appendFileSync(file, JSON.stringify({ ...e, course: code, at: new Date().toISOString() }) + '\n') }
  let ev = null
  const event = async () => ev || (ev = await recordContentEdit(db, { identity: serviceIdentity('voice-audit-788'), courseCode: code, surface: 'tools:audio/voice-audit', operation: 'update', detail: { why: 'job #788: unplayable slots repointed', ledger: file } }))
  const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
  let moved = 0, reused = 0, rendered = 0, spent = 0, left = 0
  const mayMove = async (to, it) => { for (const s of it.slots) if (!(await rv.mayPoint(db, { courseCode: code, col: s.col, to, tbl: s.tbl, key: s.key, from: s.from }))) return false; return true }
  // The slots already moved stay moved when a later write throws, so the bump runs on the way out too (as the fix loop above does).
  try {
  for (const it of list) {
    let to = null, how = 'reuse'
    if (it.reuse && await mayMove(it.reuse, it)) to = it.reuse
    if (!to) {
      if (spent + String(it.tx).length > maxChars) { left += it.slots.length; continue }
      if (dryRun) { rendered++; spent += String(it.tx).length; moved += it.slots.length; continue }
      const res = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'voice-audit-788' },
        body: JSON.stringify({ courseCode: code, role: it.role, text: it.tx, language: it.language, voiceId: it.voice, purpose: `voice-audit: unplayable ${it.role} slot` }) })
      const r = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))
      if (!res.ok || !r.ok) { log({ kind: 'refused', t: it.t, r }); console.log('RENDER REFUSED — stopping (a refusal is the answer, never retried):', JSON.stringify(r).slice(0, 300)); break }
      const { rows: [ca] } = await pg.query(`select id::text from course_audio ca where id = $1 and ${usable('ca')}`, [r.audioId])
      if (!ca) { log({ kind: 'verify-failed', t: it.t, r }); console.log('VERIFY FAILED — stopping:', it.tx); break }
      to = ca.id; how = r.source === 'library' ? 'reuse' : 'render'; spent += r.charsSpent || 0
    }
    if (dryRun) { moved += it.slots.length; reused++; continue }
    log({ kind: 'intent', to, how, t: it.t, slots: it.slots })
    const done = []
    for (const s of it.slots) if (await rv.setSlotPointer(db, { tbl: s.tbl, key: s.key, col: s.col, from: s.from, to, courseCode: code, editEventId: await event() })) { done.push(s); moved++ }
    log({ kind: 'swap', to, slots: done }); how === 'reuse' ? reused++ : rendered++
  }
  } finally {
  if (!dryRun && moved) { const v = await bumpCourseVersion(db, code, 'patch'); if (!v) throw new Error(`content_version bump failed for ${code}`); log({ kind: 'bumped', v }) }
  }
  console.log(`${code} repoint-unplayable${dryRun ? ' (dry run)' : ''}: ${moved} slots ${dryRun ? 'would move' : 'moved'} — ${reused} texts reused, ${rendered} rendered (${spent} chars), ${left} slots left (no budget)${dryRun ? '' : `; undo: node tools/audio/voice-audit.cjs --undo ${file}`}`)
  return { moved, reused, rendered, spent, left, ledger: dryRun ? null : file }
}

async function undo(pg, db, file, { dryRun }) {
  const { bumpCourseVersion } = require('../../services/shared/course-version.cjs')
  const rows = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
  const courses = new Set(); let back = 0, left = 0
  // Write-ahead: an `intent` is logged before its slots move, a `swap` after. A crash between them leaves
  // moved slots with no swap entry, so undo reads intents too; the col === to before-check below makes a
  // slot that never moved (or moved on since) a no-op. A swap PAIRS with the intent just before it (same `to`)
  // and replaces it even when it lists fewer slots (refused / moved-on ones): the unmatched full intent would
  // otherwise restore slots the swap deliberately left out, overwriting another writer's edit.
  const pending = new Map(), kept = []
  for (const r of rows) {
    if (r.kind === 'intent') { const k = { r }; pending.set(r.to, k); kept.push(k) }
    else if (r.kind === 'swap') { const p = pending.get(r.to); if (p) { p.r = r; pending.delete(r.to) } else kept.push({ r }) }
  }
  const entries = kept.map((k) => k.r)
  for (const e of entries.reverse()) for (const s of e.slots) {
    if (dryRun) { back++; continue }
    // a RESTORE of the ledgered before-state: the before-check (still on `to`) keeps someone else's later edit safe
    const { data, error } = await db.from(s.tbl).update({ [s.col]: s.from }).eq('id', s.key).eq(s.col, e.to).select('id')
    if (error) throw new Error(error.message)
    if (data && data.length === 1) { back++; courses.add(s.course) } else left++
  }
  if (!dryRun) { for (const c of courses) await bumpCourseVersion(db, c, 'patch'); fs.appendFileSync(file, JSON.stringify({ kind: 'undone', back, left, at: new Date().toISOString() }) + '\n') }
  console.log(`undo${dryRun ? ' (dry run)' : ''}: ${back} slots ${dryRun ? 'would go' : 'went'} back, ${left} left (changed since by someone else)`)
}

async function main(argv = process.argv.slice(2)) {
  const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d }, has = (f) => argv.includes(f)
  const { pg, db } = await connect()
  try {
    if (has('--undo')) return await undo(pg, db, opt('--undo'), { dryRun: has('--dry-run') })
    const cast = await rv.loadCast(db)
    if (has('--list-unplayable') || has('--repoint-unplayable')) {
      const code = String(courseArg(opt('--course', '')))
      if (!code || code.includes(',')) throw new Error('--list-unplayable / --repoint-unplayable take exactly one --course')
      if (has('--repoint-unplayable')) return await repointUnplayable(pg, db, code, cast, { dryRun: has('--dry-run'), maxChars: Number(opt('--max-chars', 0)) })
      const rows = await listUnplayable(pg, code)
      if (has('--json')) console.log(JSON.stringify(rows, null, 1))
      else { for (const r of rows) console.log(`${r.tbl}.${r.col} ${r.key}\t${JSON.stringify(r.text)}\t${r.voice || '-'}\t${r.why}`); console.log(`${code}: ${rows.length} unplayable slots`) }
      return rows
    }
    if (has('--clip-census')) {
      const code = String(courseArg(opt('--course', ''))); if (!code || code.includes(',')) throw new Error('--clip-census takes exactly one --course')
      const rows = await clipCensus(pg, code)
      if (has('--json')) console.log(JSON.stringify(rows, null, 1))
      else for (const r of rows) console.log(`${r.role}\t${r.day}\t${r.voice_id}\t${r.origin}\tclips ${r.clips}\ttexts ${r.texts}\tpointed ${r.pointed}`)
      return rows
    }
    const codes = has('--premium11') ? PREMIUM_11 : courseArgs(opt('--course', ''))
    if (!codes.length) throw new Error('name --course <code>[,<code>] or --premium11')
    if (has('--fix')) {
      if (codes.length !== 1) throw new Error('--fix runs one course at a time')
      return await fix(pg, db, codes[0], cast, { dryRun: has('--dry-run'), maxChars: Number(opt('--max-chars', 0)), limit: Number(opt('--limit', 1e9)), role: opt('--role', null), twinsOnly: has('--twins-only') })
    }
    const all = {}
    for (const code of codes) {
      const a = await audit(pg, db, code, cast, { role: opt('--role', null) })
      delete a.items
      all[code] = a
      if (!has('--json')) console.log(render(code, a))
    }
    if (has('--json')) console.log(JSON.stringify(all, null, 1))
    return all
  } finally { await pg.end() }
}

if (require.main === module) main().catch((e) => { console.error(e.message || e); process.exit(1) })
module.exports = { fix, twinFixItems, chooseTwinRelink, twinPlan, twinAudit, renderTwinPlan, pointerIds, groupedSlots, usable, ptr, clipCensus, targetCoverage, classify, render, unplayableWhy, listUnplayable, repointUnplayable, audit, undo, connect, main, PREMIUM_11, SLOT_COLUMNS }
