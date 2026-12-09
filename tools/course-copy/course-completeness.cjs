#!/usr/bin/env node
'use strict'
// tools/course-copy/course-completeness.cjs
//
// READ-ONLY COMPLETENESS CHECK for a cloned/improved course (B, e.g. cym_nv2_for_eng) against its
// source (A, e.g. cym_n_for_eng), run before B is declared ready.
//
// Why (cs #115·AT, Tom 2026-12-09): "whenever we are cloning a course to then create an improved
// version we're making sure the course has all its components before declaring it ready". Welsh v2
// shipped with 826 North / 1,178 South woven LEGOs that had no English (known) clip, so from round
// 138 (North) / ~218 (South) the player dropped every debut and, with no intro recording either,
// every intro. Nothing looked: #503·AS's course-parity.cjs diffs the non-content TABLES, and no tool
// walked the ROUNDS asking "does the learner actually get every piece here?". This is that walk.
// Not a gate (Tom: "more wisdom, less gates") — it prints the gap list; people decide.
//
// Per round (course_round_index order), for the round's own LEGO, what the player needs:
//   known      — English LEGO clip (debut needs it; intro falls back to it)
//   target1/2  — both Welsh voices
//   intro      — a presentation clip that RESOLVES (course_legos.presentation_audio_id, else
//                course_audio role=presentation for the lego, else a lego_introductions id that
//                exists in course_audio — the bundle route's own order, api/courses/[code]/bundle.ts)
//   build/use  — practice phrases with all three clips (counted; zero is a gap)
// Every audio id is checked to exist in course_audio: a pointer is not proof of audio (#256).
// Course level: live core listening pods, the two listening bookends, then course-parity.cjs's
// table diff (config, entitlement, belts, presentations, …).
// Diff against A: a gap B has that A also has is listed as "same as source"; a gap only B has is new.
// A LEGO's A-side twin is found by lego_id, else by identical target text.
//
// Usage:
//   node tools/course-copy/course-completeness.cjs --a cym_n_for_eng --b cym_nv2_for_eng [--json] [--samples 20]

const { TABLES: PARITY_TABLES } = require('./course-parity.cjs')

const SLOTS = ['known', 'target1', 'target2', 'intro', 'build', 'use']

function legoKey(seed, idx) { return `S${String(seed).padStart(4, '0')}L${String(idx).padStart(2, '0')}` }

/** Pure: one LEGO's slot facts → the list of missing slot names. */
function missingSlots(f) {
  const out = []
  if (!f.known) out.push('known')
  if (!f.target1) out.push('target1')
  if (!f.target2) out.push('target2')
  if (!f.intro) out.push('intro')
  if (!f.build) out.push('build')
  if (!f.use) out.push('use')
  return out
}

/** Pure: B's rounds vs A's LEGO facts → per-round gaps, each tagged new or same-as-source. */
function diffRounds(bRounds, aByLego, aByTarget) {
  const gaps = []
  const firstMissing = {}
  for (const r of bRounds) {
    const miss = missingSlots(r)
    if (!miss.length) continue
    const twin = aByLego.get(r.legoId) && aByLego.get(r.legoId).targetText === r.targetText
      ? aByLego.get(r.legoId) : aByTarget.get(r.targetText)
    const aMiss = twin ? new Set(missingSlots(twin)) : null
    for (const s of miss) if (firstMissing[s] === undefined) firstMissing[s] = r.round
    gaps.push({ round: r.round, legoId: r.legoId, knownText: r.knownText, targetText: r.targetText,
      missing: miss, newVsSource: aMiss ? miss.filter((s) => !aMiss.has(s)) : miss, twin: twin ? twin.legoId : null })
  }
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, gaps.filter((g) => g.missing.includes(s)).length]))
  const newBySlot = Object.fromEntries(SLOTS.map((s) => [s, gaps.filter((g) => g.newVsSource.includes(s)).length]))
  return { rounds: bRounds.length, roundsWithGaps: gaps.length, bySlot, newBySlot, firstMissing, gaps }
}

async function cols(pg, table) {
  return (await pg.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table])).rows.map((r) => r.column_name)
}

async function existing(pg, ids) {
  const want = [...new Set(ids.filter((x) => x && /^[0-9a-f-]{36}$/i.test(String(x))).map(String))]
  const have = new Set()
  for (let i = 0; i < want.length; i += 5000) {
    for (const r of (await pg.query(`SELECT id::text AS id FROM course_audio WHERE id = ANY($1::uuid[])`, [want.slice(i, i + 5000)])).rows) have.add(r.id)
  }
  return have
}

/** Read one course's per-round facts. */
async function readCourse(pg, code) {
  const rounds = (await pg.query(`SELECT round_index, lego_id FROM course_round_index WHERE course_code=$1 ORDER BY round_index`, [code])).rows
  const lc = await cols(pg, 'course_legos')
  const pres = lc.includes('presentation_audio_id') ? ', presentation_audio_id' : ''
  const legos = (await pg.query(`SELECT seed_number, lego_index, known_text, target_text, known_audio_id::text AS k, target1_audio_id::text AS t1, target2_audio_id::text AS t2${pres} FROM course_legos WHERE course_code=$1`, [code])).rows
  const caPres = (await pg.query(`SELECT DISTINCT lego_id, id::text AS id FROM course_audio WHERE course_code=$1 AND role='presentation' AND lego_id IS NOT NULL`, [code])).rows
  let legacy = []
  if ((await cols(pg, 'lego_introductions')).length) {
    legacy = (await pg.query(`SELECT lego_id, COALESCE(presentation_audio_id::text, audio_uuid::text) AS id FROM lego_introductions WHERE course_code=$1`, [code])).rows
  }
  const phrases = (await pg.query(`SELECT seed_number, lego_index, phrase_role, known_audio_id::text AS k, target1_audio_id::text AS t1, target2_audio_id::text AS t2 FROM course_practice_phrases WHERE course_code=$1 AND phrase_role IN ('build','practice','use','eternal_eligible')`, [code])).rows
  const ids = [...legos.flatMap((l) => [l.k, l.t1, l.t2, l.presentation_audio_id]), ...legacy.map((x) => x.id), ...phrases.flatMap((p) => [p.k, p.t1, p.t2])]
  const have = await existing(pg, ids)
  const ok = (id) => !!id && have.has(String(id))
  const caSet = new Set(caPres.map((r) => r.lego_id))
  const legacySet = new Set(legacy.filter((x) => ok(x.id)).map((x) => x.lego_id))
  const ph = new Map()
  for (const p of phrases) {
    if (!(ok(p.k) && ok(p.t1) && ok(p.t2))) continue
    const key = legoKey(p.seed_number, p.lego_index)
    const e = ph.get(key) || { build: 0, use: 0 }
    if (p.phrase_role === 'build' || p.phrase_role === 'practice') e.build++; else e.use++
    ph.set(key, e)
  }
  const facts = new Map()
  for (const l of legos) {
    const id = legoKey(l.seed_number, l.lego_index)
    const p = ph.get(id) || { build: 0, use: 0 }
    facts.set(id, { legoId: id, knownText: l.known_text, targetText: l.target_text,
      known: ok(l.k), target1: ok(l.t1), target2: ok(l.t2),
      intro: ok(l.presentation_audio_id) || caSet.has(id) || legacySet.has(id), build: p.build, use: p.use })
  }
  const roundFacts = rounds.map((r) => ({ round: r.round_index, ...(facts.get(r.lego_id) || { legoId: r.lego_id, knownText: null, targetText: null }) }))
  const aByTarget = new Map(); for (const f of facts.values()) if (!aByTarget.has(f.targetText)) aByTarget.set(f.targetText, f)
  return { roundFacts, facts, byTarget: aByTarget }
}

async function courseLevel(pg, code) {
  const pods = (await pg.query(`SELECT count(*)::int AS n FROM listening_pods WHERE course_code=$1 AND visibility='live'`, [code])).rows[0].n
  const be = (await pg.query(`SELECT role, count(*)::int AS n FROM course_audio WHERE course_code=$1 AND role IN ('bookend_listen_intro','bookend_listen_outro') GROUP BY 1`, [code])).rows
  const bookends = Object.fromEntries(['bookend_listen_intro', 'bookend_listen_outro'].map((r) => [r, (be.find((x) => x.role === r) || { n: 0 }).n]))
  return { livePods: pods, bookends }
}

async function run(pg, a, b) {
  const [A, B] = [await readCourse(pg, a), await readCourse(pg, b)]
  const rounds = diffRounds(B.roundFacts, A.facts, A.byTarget)
  const [la, lb] = [await courseLevel(pg, a), await courseLevel(pg, b)]
  const courseGaps = []
  if (lb.livePods < la.livePods) courseGaps.push(`live listening pods: ${lb.livePods} vs source ${la.livePods}`)
  for (const r of Object.keys(lb.bookends)) if (lb.bookends[r] === 0 && la.bookends[r] > 0) courseGaps.push(`${r}: none vs source ${la.bookends[r]}`)
  const { compareTable } = require('./course-parity.cjs')
  const parity = []
  if (compareTable) for (const spec of PARITY_TABLES) { try { parity.push(await compareTable(pg, spec, a, b)) } catch (e) { parity.push({ table: spec.table, status: 'error', error: e.message }) } }
  for (const p of parity) if (!p.contentDerived && !['same', 'same-count'].includes(p.status)) courseGaps.push(`${p.table}: ${p.status}`)
  return { a, b, courseLevel: { source: la, clone: lb }, courseGaps, parity, rounds }
}

function parseArgs(argv) {
  const o = { samples: 20 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--a') o.a = argv[++i]; else if (k === '--b') o.b = argv[++i]
    else if (k === '--json') o.json = true; else if (k === '--samples') o.samples = Number(argv[++i])
    else throw new Error(`unknown argument ${k}`)
  }
  if (!o.a || !o.b) throw new Error('need --a <source course> --b <clone course>')
  return o
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const pg = await require('../../services/shared/agent-db.cjs').connect({ app: 'agent:course-completeness' })
  try {
    const r = await run(pg, o.a, o.b)
    if (o.json) { console.log(JSON.stringify(r, null, 2)); return }
    const R = r.rounds
    console.log(`completeness ${o.b} (source ${o.a}): ${R.rounds} rounds, ${R.roundsWithGaps} with a missing piece`)
    console.log(`course level: ${r.courseGaps.length ? r.courseGaps.join('; ') : 'nothing missing'}`)
    for (const s of SLOTS) if (R.bySlot[s]) console.log(`  ${s.padEnd(8)} missing in ${R.bySlot[s]} rounds (${R.newBySlot[s]} not missing in source), first at round ${R.firstMissing[s]}`)
    for (const g of R.gaps.slice(0, o.samples)) console.log(`  r${g.round} ${g.legoId} "${g.knownText}": ${g.missing.join(',')}${g.twin ? '' : ' [new LEGO]'}`)
  } finally { await pg.end() }
}

module.exports = { missingSlots, diffRounds, legoKey, run }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
