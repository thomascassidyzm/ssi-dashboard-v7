#!/usr/bin/env node
/**
 * word-form-census — READ-ONLY. Which voices say a given word form, in which courses? (cs #373, Kai 2026-12-07)
 *
 * WHY. 'practising' came out as 'pract-eye-zing' in Tom-006 English (spa_for_eng). Is it a Cartesia quirk with
 * British '-ise' words? This counts every course_audio clip whose stored text holds the word forms
 * practise/practised/practises/practising/practice/practices/practiced/practicing, grouped by
 * provider + voice_id + exact form, so a listening page can sample each (voice x form).
 *
 * It reads the stored text only (never audio, never a transcript). Run it on the nightly QA copy, never live:
 *   set -a; . ~/ssi-restore/qa-copy-fresh.env; set +a
 *   node tools/audio/word-form-census.cjs census --out <dir>          writes census.json + census.tsv
 *   CS_CONV_TOKEN=… CS_CONV_ID=… node tools/audio/word-form-census.cjs page --dir <dir> [--per 3] [--exclude-voice-course voice:course,...]
 *       samples up to --per clips per (voice x form), downloads each through the course audio url route,
 *       publishes it and builds the tap-to-mark review page. Clips that cannot be fetched are listed as gaps.
 */
const fs = require('fs')
const path = require('path')

const POPTY = process.env.POPTY_URL || 'http://localhost:3470'
const SURFACE = process.env.SURFACE_URL || 'http://localhost:4317'
const FORM_RE = '\\m(practi[sc](?:e|es|ed|ing))\\M'
const PRIORITY = ['practising', 'practise', 'practised', 'practises']

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d }

/** Pure: voice_id 'cartesia_<uuid>' -> provider. Exported for a test. */
const providerOf = (v) => (v ? String(v).split(/[_:]/)[0] : '(none)')

/** Pure: group rows by provider|voice|form. */
function group(rows) {
  const g = new Map()
  for (const r of rows) {
    const k = `${providerOf(r.voice_id)}|${r.voice_id || '(none)'}|${r.form}`
    let e = g.get(k)
    if (!e) g.set(k, (e = { provider: providerOf(r.voice_id), voice_id: r.voice_id || '(none)', form: r.form, rows: 0, s3: new Set(), courses: {} }))
    e.rows++
    if (r.s3_key) e.s3.add(r.s3_key)
    const c = (e.courses[r.course_code] ||= { rows: 0, roles: {} })
    c.rows++
    c.roles[r.role || '(none)'] = (c.roles[r.role || '(none)'] || 0) + 1
  }
  return [...g.values()].map((e) => ({ ...e, distinct_clips: e.s3.size, s3: undefined }))
}

async function census() {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL not set (source ~/ssi-restore/qa-copy-fresh.env)'); process.exit(2) }
  const out = arg('--out'); if (!out) { console.error('--out <dir> needed'); process.exit(64) }
  fs.mkdirSync(out, { recursive: true })
  const { Client } = require('pg')
  const pg = new Client({ connectionString: process.env.DATABASE_URL }); await pg.connect()
  try {
    await pg.query('set default_transaction_read_only = on')
    const { rows } = await pg.query(
      `SELECT ca.id, ca.course_code, ca.role, ca.language, ca.voice_id, ca.origin, ca.s3_key, ca.text,
              lower(m[1]) AS form
         FROM course_audio ca, LATERAL regexp_matches(ca.text, $1, 'gi') AS m
        WHERE ca.text ~* $1`, [FORM_RE])
    const groups = group(rows).sort((a, b) => b.rows - a.rows)
    fs.writeFileSync(path.join(out, 'clips.json'), JSON.stringify(rows.map((r) => ({ id: r.id, course: r.course_code, role: r.role, language: r.language, voice_id: r.voice_id, origin: r.origin, s3_key: r.s3_key, form: r.form, text: r.text })), null, 1))
    fs.writeFileSync(path.join(out, 'census.json'), JSON.stringify(groups, null, 1))
    const tsv = ['provider\tvoice_id\tform\trows\tdistinct_clips\tcourses\ttop_courses'].concat(groups.map((g) =>
      [g.provider, g.voice_id, g.form, g.rows, g.distinct_clips, Object.keys(g.courses).length,
        Object.entries(g.courses).sort((a, b) => b[1].rows - a[1].rows).slice(0, 4).map(([c, v]) => `${c}:${v.rows}`).join(' ')].join('\t')))
    fs.writeFileSync(path.join(out, 'census.tsv'), tsv.join('\n') + '\n')
    console.log(tsv.join('\n'))
    console.log(`\n${rows.length} (clip x form) rows; ${groups.length} groups; ${new Set(rows.map((r) => r.course_code)).size} courses`)
  } finally { await pg.end() }
}

async function page() {
  const token = process.env.CS_CONV_TOKEN, conv = process.env.CS_CONV_ID
  if (!token || !conv) throw new Error('page needs CS_CONV_TOKEN and CS_CONV_ID')
  const dir = arg('--dir'); const per = Number(arg('--per', 3))
  const exclude = (arg('--exclude-voice-course', '') || '').split(',').filter(Boolean)   // voice:course[:form]
  const rows = JSON.parse(fs.readFileSync(path.join(dir, 'clips.json'), 'utf8'))
  const clipsDir = path.join(dir, 'clips'); fs.mkdirSync(clipsDir, { recursive: true })
  const by = new Map()
  for (const r of rows) {
    if (!r.s3_key) continue
    if (exclude.some((x) => { const [v, c, f] = x.split(':'); return r.voice_id && r.voice_id.includes(v) && r.course === c && (!f || f === r.form) })) continue
    const k = `${r.voice_id}|${r.form}`
    if (!by.has(k)) by.set(k, [])
    by.get(k).push(r)
  }
  const rank = (f) => { const i = PRIORITY.indexOf(f); return i < 0 ? 99 : i }
  const keys = [...by.keys()].sort((a, b) => rank(a.split('|')[1]) - rank(b.split('|')[1]) || a.localeCompare(b))
  const items = [], gaps = []
  const ledgerFile = path.join(dir, 'published.json')   // clip id -> /d/<id>/file, so a re-run never republishes
  const ledger = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : {}
  const retry = async (fn) => { let last; for (let i = 0; i < 3; i++) { try { return await fn() } catch (e) { last = e; await new Promise((r) => setTimeout(r, 800 * (i + 1))) } } throw last }
  for (const k of keys) {
    const pool = by.get(k)
    // spread across courses: one per course first
    const seen = new Set(), ordered = []
    for (const r of pool) if (!seen.has(r.course)) { seen.add(r.course); ordered.push(r) }
    for (const r of pool) if (!ordered.includes(r)) ordered.push(r)
    let got = 0
    for (const r of ordered) {
      if (got >= per) break
      try {
        let audio = ledger[r.id]
        if (!audio) {
          const f = path.join(clipsDir, `${r.id}.mp3`)
          if (!fs.existsSync(f) || !fs.statSync(f).size) {
            const u = await retry(async () => (await fetch(`${POPTY}/api/production/${r.course}/audio/${r.id}/url`, { headers: { 'x-agent-id': 'cs373-word-form-census' } })).json())
            if (!u.url) throw new Error(`no url ${JSON.stringify(u).slice(0, 100)}`)
            await retry(async () => { const d = await fetch(u.url); if (!d.ok) throw new Error(`download ${d.status}`); fs.writeFileSync(f, Buffer.from(await d.arrayBuffer())) })
          }
          const j = await retry(async () => (await fetch(`${SURFACE}/api/publish-doc`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cs-conv': token }, body: JSON.stringify({ file: f, title: `practise census ${r.id}`, conv_id: conv, internal: true }) })).json())
          if (!j.url) throw new Error(`publish refused ${JSON.stringify(j).slice(0, 120)}`)
          const m = /\/d\/[0-9a-f]{8}/.exec(new URL(j.url, SURFACE).pathname); if (!m) throw new Error(`odd url ${j.url}`)
          audio = `${m[0]}/file`; ledger[r.id] = audio; fs.writeFileSync(ledgerFile, JSON.stringify(ledger))
        }
        items.push({ id: `${items.length + 1}`, source: `${r.form.toUpperCase()} · ${r.course} · ${r.role} · voice ${r.voice_id} · clip ${r.id}`, proposed: r.text, note: 'Accept = says the word right · Reject = mispronounced (say how in own wording).', options: ['right', 'wrong (-eyes / pract-eye-zing)', 'other fault'], audio })
        got++
      } catch (e) { gaps.push(`${r.course} ${r.id} ${r.voice_id} ${r.form}: ${e.message}`) }
    }
    if (got < per) gaps.push(`group ${k}: only ${got}/${per} fetchable`)
  }
  fs.writeFileSync(path.join(dir, 'page-gaps.json'), JSON.stringify(gaps, null, 1))
  if (!items.length) { console.log('no clip published'); process.exit(2) }
  const capped = items.slice(0, 500)
  const r = await fetch(`${SURFACE}/api/review-page`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cs-conv': token }, body: JSON.stringify({ title: `practise/practising across voices — ${capped.length} clips`, conv_id: conv, items: capped }) })
  const j = await r.json()
  console.log(`page: ${j.url || JSON.stringify(j)}\nitems ${capped.length} of ${items.length}; gaps ${gaps.length}`)
}

if (require.main === module) {
  const cmd = process.argv[2]
  ;({ census, page }[cmd] || (async () => { console.error('usage: word-form-census.cjs census|page …'); process.exit(64) }))().catch((e) => { console.error(e.message); process.exit(1) })
}
module.exports = { providerOf, group }
