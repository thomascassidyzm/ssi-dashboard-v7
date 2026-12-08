#!/usr/bin/env node
'use strict'
/**
 * Course pipeline CLI (Popty-only plan d/45f826b6 §4 step 2; chain link 2). Talks to course-builder over HTTP only.
 *
 *   node tools/course-pipeline/pipeline.cjs build <course> --seeds 1-30 [--dry-run] [--refresh] [--model opus]
 *   node tools/course-pipeline/pipeline.cjs stale <course>|--all          what a rebuild would re-run, and why
 *   node tools/course-pipeline/pipeline.cjs fingerprint <course> [--seeds a-b]
 *
 * Build is content-addressed: every model call is a stage-cache key, every write a replace-mode upsert on Popty's
 * deterministic ids. Running build twice gives the same fingerprint. Each build records a manifest per course
 * (stage-cache/manifests/<course>.json: per seed the canonical English sha, the course's seed texts and the
 * decompose key), which is what `stale` compares against: a canonical seed edit shows up in every course that
 * built that seed (its siblings' copies), and a changed LEGO re-keys exactly the later seeds whose sentence uses it.
 */
const fs = require('fs')
const path = require('path')
const stageCache = require('../../services/shared/stage-cache.cjs')
const S = require('../../services/course-builder/lib/seed-stages.cjs')

const args = process.argv.slice(2)
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : null }
const range = (s) => { if (!s || s === true) return null; const [a, b] = String(s).split('-').map(Number); return [a, b || a] }
const MANIFESTS = path.join(stageCache.ROOT, 'manifests')
const manifestFile = (c) => path.join(MANIFESTS, `${c}.json`)
const readManifest = (c) => { try { return JSON.parse(fs.readFileSync(manifestFile(c), 'utf8')) } catch { return { course: c, seeds: {} } } }
const writeManifest = (m) => { fs.mkdirSync(MANIFESTS, { recursive: true }); fs.writeFileSync(manifestFile(m.course), JSON.stringify(m, null, 1)) }

async function get(p) { const r = await S.api('GET', p); if (r.status >= 300) throw new Error(`GET ${p}: ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`); return r.json }
async function canonicalSeeds() { return new Map((await get('/seeds?limit=2000')).seeds.map((s) => [s.seed_number, s.source_text])) }
async function courseSeeds(course) { return (await get(`/seeds/${course}?limit=2000`)).seeds }
async function legosOf(course, n) { return (await get(`/legos/${course}?seed=${n}`)).legos }
async function inventoryBefore(course, seeds, n) {
  const inv = []
  for (const s of seeds) if (s.seed_number < n) inv.push(...await legosOf(course, s.seed_number))
  return inv
}

async function build(course) {
  const [a, b] = range(flag('--seeds')) || [1, 30]
  const opts = { dryRun: !!flag('--dry-run'), refresh: !!flag('--refresh'), model: flag('--model') || 'opus' }
  const canon = await canonicalSeeds()
  let seeds = (await courseSeeds(course)).filter((s) => s.seed_number <= b)
  const inv = await inventoryBefore(course, seeds, a)
  const m = readManifest(course)
  const t0 = Date.now()
  const out = []
  for (const s0 of seeds.filter((s) => s.seed_number >= a)) {
    const english = canon.get(s0.seed_number)
    const tr = await S.translateSeed(course, s0, english, opts)
    const seed = tr.seed
    const r = await S.buildSeed(course, seed, inv, opts)
    out.push(r)
    console.log(`S${String(seed.seed_number).padStart(4, '0')} ${r.status} attempts=${r.attempts || '-'} cache-hits=${r.hits}/${r.keys.length}${r.errors ? ' :: ' + r.errors.slice(0, 3).join(' | ') : ''}`)
    if (r.status === 'built') {
      m.seeds[seed.seed_number] = { canonical: stageCache.sha(String(english || '')), known: seed.known_text, target: seed.target_text,
        decomposeKey: r.keys[0], at: new Date().toISOString() }
      writeManifest(m)
      inv.push(...await legosOf(course, seed.seed_number))
    } else if (r.status === 'dry-run') {
      inv.push(...r.legos.map((l) => ({ known_text: l.known, target_text: l.target })))
    } else break // later seeds depend on this one's LEGOs; stop rather than build on a hole
  }
  const built = out.filter((r) => r.status === 'built' || r.status === 'dry-run').length
  console.log(`\n${course}: ${built}/${out.length} seeds ok in ${Math.round((Date.now() - t0) / 1000)}s; cache hits ${stageCache.stats.hits}, model calls ${stageCache.stats.misses}`)
  if (!opts.dryRun) console.log(`fingerprint ${(await get(`/course/${course}/fingerprint?seed_min=${a}&seed_max=${b}`)).total}`)
  process.exitCode = built === out.length ? 0 : 1
}

async function stale(course) {
  const courses = course === '--all'
    ? (fs.existsSync(MANIFESTS) ? fs.readdirSync(MANIFESTS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [])
    : [course]
  const canon = await canonicalSeeds()
  for (const c of courses) {
    const m = readManifest(c)
    const seeds = await courseSeeds(c)
    const inv = []
    const rows = []
    for (const s of seeds) {
      const rec = m.seeds[s.seed_number]
      if (rec) {
        const why = []
        if (rec.canonical !== stageCache.sha(String(canon.get(s.seed_number) || ''))) why.push('canonical seed edited')
        if (rec.known !== s.known_text || rec.target !== s.target_text) why.push('course seed text changed')
        if (!why.length && rec.decomposeKey !== await S.decomposeKey(c, s, inv, {})) why.push('an earlier LEGO it uses changed (or a stage/prompt/model version)')
        if (why.length) rows.push(`  S${String(s.seed_number).padStart(4, '0')}: ${why.join('; ')}`)
      }
      inv.push(...await legosOf(c, s.seed_number))
    }
    console.log(`${c}: ${rows.length} stale of ${Object.keys(m.seeds).length} built${rows.length ? '\n' + rows.join('\n') : ''}`)
  }
}

async function fingerprint(course) {
  const r = range(flag('--seeds'))
  const q = r ? `?seed_min=${r[0]}&seed_max=${r[1]}` : ''
  const f = await get(`/course/${course}/fingerprint${q}`)
  console.log(JSON.stringify({ course, total: f.total, counts: f.counts }, null, 1))
}

const [cmd, course] = args
const run = { build, stale, fingerprint }[cmd]
if (!run || !course) { console.error('usage: pipeline.cjs build <course> --seeds a-b [--dry-run] | stale <course>|--all | fingerprint <course> [--seeds a-b]'); process.exit(2) }
run(course).catch((e) => { console.error(e.message); process.exit(1) })
