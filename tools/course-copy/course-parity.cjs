#!/usr/bin/env node
'use strict'
// tools/course-copy/course-parity.cjs
//
// READ-ONLY PARITY READER: does a cloned course (B) match its source (A) in every course-keyed
// table that is NOT seeds / LEGOs / phrases?
//
// Why it exists (cs #503·AS, link 2 of #486·AS): Tom's rule for Welsh v2 (2026-12-09) is that
// cym_n_for_eng → cym_nv2_for_eng and cym_s_for_eng → cym_sv2_for_eng may differ ONLY in seeds,
// LEGOs and phrases; every other difference is a defect to copy from v1 exactly. The 7 Oct clones
// copied five tables by hand, so the rest had to be diffed — and Popty has no read route for most
// of them, while agents may not hand-write DB code (Tom, 2026-10-14). This tool is that read.
//
// How: for each table in TABLES it asks information_schema for the live columns (the schema
// snapshot in ssi-learning-app is months old), finds the course key column, reads both courses'
// rows, drops the columns that are per-row identity (id, timestamps, the key itself), rewrites
// A's/B's course code to <course> inside every value, and compares the two as MULTISETS of
// canonical rows. A missing table or key column is reported, never guessed around.
// `contentDerived` tables are computed from seeds/LEGOs/phrases, so a difference there may be the
// permitted content difference rather than a defect: the report says which.
//
// It only SELECTs, through services/shared/agent-db.cjs (the capped, read-only agent login).
//
// Usage:
//   node tools/course-copy/course-parity.cjs --a cym_n_for_eng --b cym_nv2_for_eng [--json] [--samples 5]
//   node tools/course-copy/course-parity.cjs --discover     # every public table with a course key column

const IDENTITY_COLS = new Set(['id', 'created_at', 'updated_at', 'computed_at', 'processed_at', 'refreshed_at', 'built_at'])
const COURSE_KEYS = ['course_code', 'course_id', 'course']

// The tables Tom's rule covers (cs #503·AS brief). `courses` is compared on its non-content columns.
const TABLES = [
  { table: 'courses', single: true,
    // per-course identity or stamps that MUST differ / move on their own, plus content-measuring columns
    ignore: ['course_code', 'created_at', 'updated_at', 'content_stamp', 'audio_stamp', 'version', 'content_version', 'seed_count', 'translation_analysis'] },
  { table: 'practice_prompts', contentDerived: true },
  { table: 'human_authored_presentations', contentDerived: true },
  { table: 'human_speaker_groups' },
  { table: 'course_checkpoint_config' },
  { table: 'gamification_config' },
  { table: 'course_lego_positions', contentDerived: true, countOnly: true },
  { table: 'course_gender_expansions', contentDerived: true },
  { table: 'course_sectors', key: 'base_course_code' },
  // seed provenance: which canonical list a course's seeds come from (lib/canonical-source.cjs)
  { table: 'canonical_list_assignments', seedSource: true },
  // keyed by org, not course: the course codes sit inside granted_courses / course_family_map
  { table: 'org_enrolment_policies', mentions: true },
  { table: 'course_round_index', contentDerived: true, countOnly: true },
]

const MAX_ROWS = 50000

function quoteIdent(name) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`refusing odd identifier ${JSON.stringify(name)}`)
  return `"${name}"`
}

/** Replace either course code with <course> anywhere inside a value (strings, arrays, objects). */
function normaliseValue(v, codes) {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'string') { let s = v; for (const c of codes) s = s.split(c).join('<course>'); return s }
  if (Array.isArray(v)) return v.map((x) => normaliseValue(x, codes))
  if (typeof v === 'object') {
    const out = {}
    for (const k of Object.keys(v).sort()) out[normaliseValue(k, codes)] = normaliseValue(v[k], codes)
    return out
  }
  return v
}

/** One row → a canonical string (sorted keys, ignored columns gone, course codes masked). */
function canonicalRow(row, { ignore, codes }) {
  const kept = {}
  for (const k of Object.keys(row).sort()) if (!ignore.has(k)) kept[k] = normaliseValue(row[k], codes)
  return JSON.stringify(kept)
}

/** Multiset diff of two row lists. Returns { a, b, same, onlyA: [...], onlyB: [...] } as canonical strings. */
function compareRows(aRows, bRows, { ignore = new Set(), codes = [] } = {}) {
  const count = new Map()
  for (const r of aRows) { const k = canonicalRow(r, { ignore, codes }); count.set(k, (count.get(k) || 0) + 1) }
  const onlyB = []
  for (const r of bRows) {
    const k = canonicalRow(r, { ignore, codes })
    const n = count.get(k) || 0
    if (n > 0) count.set(k, n - 1); else onlyB.push(k)
  }
  const onlyA = []
  for (const [k, n] of count) for (let i = 0; i < n; i++) onlyA.push(k)
  return { a: aRows.length, b: bRows.length, same: onlyA.length === 0 && onlyB.length === 0, onlyA, onlyB }
}

/** For single-row tables: the columns whose values differ, with both values. */
function columnDiff(aRow, bRow, { ignore = new Set(), codes = [] } = {}) {
  const out = []
  const keys = new Set([...Object.keys(aRow || {}), ...Object.keys(bRow || {})])
  for (const k of [...keys].sort()) {
    if (ignore.has(k)) continue
    const av = JSON.stringify(normaliseValue(aRow ? aRow[k] : undefined, codes))
    const bv = JSON.stringify(normaliseValue(bRow ? bRow[k] : undefined, codes))
    if (av !== bv) out.push({ column: k, a: aRow ? aRow[k] : undefined, b: bRow ? bRow[k] : undefined })
  }
  return out
}

async function liveColumns(pg, table) {
  const { rows } = await pg.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [table],
  )
  return rows.map((r) => r.column_name)
}

async function compareTable(pg, spec, a, b) {
  const cols = await liveColumns(pg, spec.table)
  if (!cols.length) return { table: spec.table, status: 'no-such-table' }
  if (spec.mentions) return compareMentions(pg, spec, a, b)
  const key = spec.key && cols.includes(spec.key) ? spec.key : COURSE_KEYS.find((k) => cols.includes(k))
  if (!key) return { table: spec.table, status: 'no-course-key', columns: cols }
  const t = quoteIdent(spec.table); const kc = quoteIdent(key)
  const counts = (await pg.query(`SELECT ${kc} AS c, count(*)::int AS n FROM ${t} WHERE ${kc} = ANY($1::text[]) GROUP BY 1`, [[a, b]])).rows
  const n = Object.fromEntries(counts.map((r) => [r.c, r.n]))
  const base = { table: spec.table, key, contentDerived: !!spec.contentDerived, a: n[a] || 0, b: n[b] || 0 }
  if (spec.countOnly) return { ...base, status: base.a === base.b ? 'same-count' : 'count-differs' }
  if (base.a > MAX_ROWS || base.b > MAX_ROWS) return { ...base, status: 'too-many-rows-compared-by-count' }
  const ignore = new Set([...(spec.ignore || []), ...IDENTITY_COLS, key])
  const read = async (code) => (await pg.query(`SELECT * FROM ${t} WHERE ${kc} = $1`, [code])).rows
  const [ar, br] = [await read(a), await read(b)]
  const codes = [a, b]
  if (spec.single) {
    const diff = columnDiff(ar[0], br[0], { ignore, codes })
    return { ...base, status: diff.length ? 'differs' : 'same', diff }
  }
  const d = compareRows(ar, br, { ignore, codes })
  return { ...base, status: d.same ? 'same' : 'differs', onlyA: d.onlyA, onlyB: d.onlyB }
}

/** Rows that name either course anywhere in their values: a row naming A but not B is a parity gap. */
function mentionGaps(rows, a, b) {
  const has = (r, code) => JSON.stringify(r).includes(`"${code}"`)
  const out = { mentionA: 0, mentionB: 0, aNotB: [], bNotA: [] }
  for (const r of rows) {
    const ha = has(r, a); const hb = has(r, b)
    if (ha) out.mentionA++
    if (hb) out.mentionB++
    if (ha && !hb) out.aNotB.push(JSON.stringify(r))
    if (hb && !ha) out.bNotA.push(JSON.stringify(r))
  }
  return out
}

async function compareMentions(pg, spec, a, b) {
  const rows = (await pg.query(`SELECT * FROM ${quoteIdent(spec.table)} LIMIT ${MAX_ROWS}`)).rows
  const m = mentionGaps(rows, a, b)
  return { table: spec.table, key: '(mentions)', a: m.mentionA, b: m.mentionB,
    status: m.aNotB.length || m.bNotA.length ? 'differs' : 'same', onlyA: m.aNotB, onlyB: m.bNotA }
}

async function discover(pg) {
  const { rows } = await pg.query(
    `SELECT c.table_name, c.column_name FROM information_schema.columns c
       JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
      WHERE c.table_schema = 'public' AND c.column_name = ANY($1::text[]) ORDER BY 1`,
    [COURSE_KEYS],
  )
  return rows
}

function parseArgs(argv) {
  const o = { samples: 5 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--a') o.a = argv[++i]
    else if (k === '--b') o.b = argv[++i]
    else if (k === '--json') o.json = true
    else if (k === '--discover') o.discover = true
    else if (k === '--samples') o.samples = Number(argv[++i])
    else if (k === '--tables') o.tables = argv[++i].split(',')
    else throw new Error(`unknown argument ${k}`)
  }
  return o
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const db = require('../../services/shared/agent-db.cjs')
  const pg = await db.connect({ app: 'agent:course-parity' })
  try {
    if (o.discover) {
      for (const r of await discover(pg)) console.log(`${r.table_name}\t${r.column_name}`)
      return
    }
    if (!o.a || !o.b) throw new Error('need --a <source course> --b <clone course>')
    const specs = o.tables ? TABLES.filter((s) => o.tables.includes(s.table)) : TABLES
    const results = []
    for (const spec of specs) {
      try { results.push(await compareTable(pg, spec, o.a, o.b)) } catch (e) { results.push({ table: spec.table, status: 'error', error: e.message }) }
    }
    if (o.json) { console.log(JSON.stringify({ a: o.a, b: o.b, results }, null, 2)); return }
    console.log(`parity ${o.a} → ${o.b}`)
    for (const r of results) {
      const spec = TABLES.find((s) => s.table === r.table) || {}
      const tag = spec.contentDerived ? ' [content-derived]' : spec.seedSource ? ' [seed source]' : ''
      console.log(`\n${r.table}: ${r.status}${tag}${r.a !== undefined ? `  (A ${r.a} rows, B ${r.b} rows)` : ''}${r.error ? `  ${r.error}` : ''}`)
      for (const d of r.diff || []) console.log(`  ${d.column}: A=${JSON.stringify(d.a)}  B=${JSON.stringify(d.b)}`)
      if (r.onlyA && r.onlyA.length) { console.log(`  only in A: ${r.onlyA.length}`); for (const s of r.onlyA.slice(0, o.samples)) console.log(`    ${s}`) }
      if (r.onlyB && r.onlyB.length) { console.log(`  only in B: ${r.onlyB.length}`); for (const s of r.onlyB.slice(0, o.samples)) console.log(`    ${s}`) }
    }
  } finally { await pg.end() }
}

module.exports = { TABLES, mentionGaps, normaliseValue, canonicalRow, compareRows, columnDiff, quoteIdent, parseArgs }

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
