#!/usr/bin/env node
'use strict'
/**
 * Course pipeline CLI (Popty-only plan d/45f826b6 §4 step 2; chain link 2). Talks to course-builder over HTTP only.
 *
 *   node tools/course-pipeline/pipeline.cjs build <course> --seeds 1-30 [--dry-run] [--refresh] [--model opus]
 *   node tools/course-pipeline/pipeline.cjs stale <course>|--all          what a rebuild would re-run, and why
 *   node tools/course-pipeline/pipeline.cjs fingerprint <course> [--seeds a-b]
 *   node tools/course-pipeline/pipeline.cjs profile <course>|--active [--install-contract] [--refresh]   known + pair L1 profiles (link 3)
 *   node tools/course-pipeline/pipeline.cjs sequence <course> [--load] [--refresh]   known-language path + pair order (link 3)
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
const P = require('../../services/course-builder/lib/l1-profile.cjs')
const Q = require('../../services/course-builder/lib/seed-sequence.cjs')
const J = require('../../services/course-builder/lib/ease-jury.cjs')
const { evidencePath } = require('../lib/evidence-path.cjs')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470/api'

const args = process.argv.slice(2)
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : null }
const range = (s) => { if (!s || s === true) return null; const [a, b] = String(s).split('-').map(Number); return [a, b || a] }
const MANIFESTS = path.join(stageCache.ROOT, 'manifests')
const manifestFile = (c) => path.join(MANIFESTS, `${c}.json`)
const readManifest = (c) => { try { return JSON.parse(fs.readFileSync(manifestFile(c), 'utf8')) } catch { return { course: c, seeds: {} } } }
const writeManifest = (m) => { fs.mkdirSync(MANIFESTS, { recursive: true }); fs.writeFileSync(manifestFile(m.course), JSON.stringify(m, null, 1)) }

async function get(p) { const r = await S.api('GET', p); if (r.status >= 300) throw new Error(`GET ${p}: ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`); return r.json }
// The canonical text THIS course reads (its assigned list, else canonical_seeds) — a re-sequenced course's seed 3 is
// whatever pool sentence its list put at 3, so builds and the stale check must read it per course.
async function canonicalSeeds(course) { return new Map((await get(`/seeds?limit=2000&course=${course}`)).seeds.map((s) => [s.seed_number, s.source_text])) }
async function courseSeeds(course) { return (await get(`/seeds/${course}?limit=2000`)).seeds }
async function legosOf(course, n) { return (await get(`/legos/${course}?seed=${n}`)).legos }
async function inventoryBefore(course, seeds, n) {
  const inv = []
  for (const s of seeds) if (s.seed_number < n) inv.push(...await legosOf(course, s.seed_number))
  return inv
}

/** Stage hooks for a course: its L1 profile (link 3) + the ease jury (link 4). Both versions join the decompose key. */
const hooksFor = (course) => J.withJury(P.hooksFor(course))

async function build(course) {
  if (PROTECTED.includes(course)) throw new Error(`${course} is protected: this pipeline never writes it`)
  const [a, b] = range(flag('--seeds')) || [1, 30]
  const opts = { dryRun: !!flag('--dry-run'), refresh: !!flag('--refresh'), model: flag('--model') || 'opus', hooks: hooksFor(course) }
  const canon = await canonicalSeeds(course)
  let seeds = (await courseSeeds(course)).filter((s) => s.seed_number <= b)
  const inv = await inventoryBefore(course, seeds, a)
  const m = readManifest(course)
  const t0 = Date.now()
  const out = []
  for (const s0 of seeds.filter((s) => s.seed_number >= a)) {
    const english = canon.get(s0.seed_number)
    // A known-path seed keeps the learner's own sentence as its known side (it was authored in the known language).
    const knownText = Q.knownOriginal(S.sides(course).known, english)
    const tr = await S.translateSeed(course, s0, english, { ...opts, knownText })
    let seed = tr.seed
    let r = await S.buildSeed(course, seed, inv, opts)
    // Ease jury refused the seed sentence itself: repair UPSTREAM by re-running the translate stage for the side it
    // wrote, with the faults in its prompt (new key). Canonical English and the authored known-path original are not
    // this stage's to rewrite — the build stops and names them.
    if (r.status === 'seed_fault') {
      const { known, target } = S.sides(course)
      const sideLang = { known, target }
      const faultSides = [...new Set(r.seedFaults.flatMap((f) => f.side === 'both' ? ['known', 'target'] : [f.side]))]
      const fixable = faultSides.every((side) => sideLang[side] !== 'eng' && !(side === 'known' && knownText))
      if (fixable) {
        for (const side of faultSides) {
          const errs = r.seedFaults.filter((f) => f.side === side || f.side === 'both').map((f) => f.why)
          seed = (await S.translateSeed(course, seed, english, { ...opts, repair: { side, errors: errs } })).seed
        }
        r = await S.buildSeed(course, seed, inv, opts)
      } else {
        r.errors = [`seed sentence refused by the ease jury on a side this build did not write (${faultSides.join('+')}: canonical English or the authored known path) — repair it there`, ...r.errors]
      }
    }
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
  for (const c of courses) {
    const canon = await canonicalSeeds(c)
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
        if (!why.length && rec.decomposeKey !== await S.decomposeKey(c, s, inv, { hooks: hooksFor(c) })) why.push('an earlier LEGO it uses changed (or a stage/prompt/model version)')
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

// ── profile (link 3) ────────────────────────────────────────────────────────────────────────────────────────
/** Active pairs: courses the new app serves (live or beta), from Popty's course list. */
async function activeCourses() {
  const r = await fetch(`${POPTY}/courses`)
  const j = await r.json()
  return j.courses.filter((c) => ['live', 'beta'].includes(c.new_app_status)).map((c) => c.code).sort()
}

const GENERATED_MARK = 'GENERATED from services/course-builder/l1-profiles/'
/** Courses this chain never writes for (brief constraint). */
const PROTECTED = ['ita_for_eng', 'ara_eg_for_eng', 'fra_for_zho']
const { loadPairContract } = require('../../services/course-builder/lib/validation.cjs')
async function profile(course) {
  const courses = course === '--active' ? await activeCourses() : [course]
  const refresh = !!flag('--refresh'), model = flag('--model') || 'opus'
  const renderDir = path.join(P.PROFILE_DIR, 'contracts')
  fs.mkdirSync(renderDir, { recursive: true })
  // Known profiles first, once per known language (shared by every target taught from it), then the pair adjustments.
  const knowns = [...new Set(courses.map((c) => S.sides(c).known))].sort()
  let next = 0
  await Promise.all(Array.from({ length: Math.min(10, knowns.length) }, async () => {
    while (next < knowns.length) {
      const k = knowns[next++]
      try {
        const have = !refresh && P.loadKnownProfile(k)
        const kp = have && !P.thinLevels(have).length ? have : await P.generateKnownProfile(k, { refresh, model })
        console.log(`known ${k}: profile ${kp.version} — ${kp.habits.length} habits (L0 ${kp.habits.filter((h) => h.level === 0).length}, L1 ${kp.habits.filter((h) => h.level === 1).length}, L2 ${kp.habits.filter((h) => h.level === 2).length})`)
      } catch (e) { console.log(`known ${k}: FAILED ${e.message}`); process.exitCode = 1 }
    }
  }))
  next = 0
  const done = []
  await Promise.all(Array.from({ length: Math.min(10, courses.length) }, async () => {
    while (next < courses.length) {
      const c = courses[next++]
      try {
        if (!P.loadKnownProfile(S.sides(c).known)) throw new Error('no known profile')
        const p = await P.generateProfile(c, { refresh, model })
        // Every profile renders its contract; the rendered file is committed beside the profile.
        fs.writeFileSync(path.join(renderDir, `${c}.contract.cjs`), P.renderContract(p))
        let installed = 'rendered'
        // Installing is a deliberate promotion, never a side effect: a contract in docs/pair-contracts switches ON the
        // blocking known-vocab check in routes/seed-complete.cjs (whatever `ratified` says), so it takes its own flag.
        if (flag('--install-contract')) {
          // Install into docs/pair-contracts only where it displaces nothing hand-made: the pair resolves to NO
          // contract today (not even the _default_eng / _known_* fallbacks loadPairContract lends), or its own file is
          // a generated one. Never for the protected courses. Everywhere else it stays rendered beside the profile.
          const live = path.join(__dirname, '..', '..', 'docs', 'pair-contracts', `${c}.contract.cjs`)
          const ownGenerated = fs.existsSync(live) && fs.readFileSync(live, 'utf8').includes(GENERATED_MARK)
          if (PROTECTED.includes(c)) installed = 'rendered (protected course)'
          else if (ownGenerated || !loadPairContract(c)) { P.writeContract(p); installed = 'installed' }
          else installed = 'rendered (hand-made contract kept)'
        }
        done.push(c)
        console.log(`${c}: pair ${p.version} (known ${p.known.version}) — ${p.pragmatic_map.length} pragmatic maps, ${p.understanding_hazards.length} understanding + ${p.pronunciation_hazards.length} pronunciation hazards; contract ${installed}`)
      } catch (e) { console.log(`${c}: FAILED ${e.message}`); process.exitCode = 1 }
    }
  }))
  console.log(`\n${knowns.length} known profiles, ${done.length}/${courses.length} pair profiles; model calls ${stageCache.stats.misses}, cache hits ${stageCache.stats.hits}`)
}

// ── sequence (link 3) ───────────────────────────────────────────────────────────────────────────────────────
async function sequence(course) {
  const prof = P.loadProfile(course)
  if (!prof) throw new Error(`no L1 profile for ${course} — run: pipeline.cjs profile ${course}`)
  const refresh = !!flag('--refresh'), model = flag('--model') || 'opus'
  const pool = (await get('/seeds?limit=2000')).seeds // the shared canonical pool = the destination, never a course's own list
  const known = prof.known_lang
  // The known path is shared by every target from this known language: reuse it while its known profile is current.
  let kpath = Q.loadKnownPath(known)
  if (!kpath || kpath.known_profile_version !== prof.known.version || refresh) kpath = await Q.generateKnownPath(known, prof.known, pool, { refresh, model })
  const { tags, fails } = await Q.tagPool(course, prof, Q.tagItems(pool, kpath), { refresh, model })
  if (fails.length) throw new Error(`tagging failed for ${fails.length} batch(es): ${JSON.stringify(fails).slice(0, 400)}`)
  const result = Q.optimise(course, prof, kpath, pool, tags)
  const orderSha = stageCache.sha(JSON.stringify(result.order.map((o) => [o.id, o.english]))).slice(0, 8)
  const out = { course, known_lang: known, known_path_version: kpath.version, profile_version: prof.version, tag_prompt: Q.PROMPT_VERSION,
    optimiser: Q.OPTIMISER_VERSION, order_sha: orderSha, level_sizes: kpath.level_sizes, coverage: result.coverage, cliffs: result.cliffs,
    uncovered_cliffs: result.uncovered_cliffs, replaced: result.replaced, dropped: result.dropped, order: result.order }
  const full = evidencePath(`popty-only-chain/sequence/${course}.${orderSha}.json`)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, JSON.stringify({ ...out, tags }, null, 1))
  // The committed record: per position the source (path seed id or destination seed number), the canonical English
  // when it is not the destination's own text, the cost and its main reasons.
  const committed = path.join(P.PROFILE_DIR, `${course}.sequence.json`)
  fs.writeFileSync(committed, JSON.stringify({ ...out, order: result.order.map((o) => [o.pos, o.id, o.kind === 'destination' && !o.repaired ? null : o.english,
    o.cost, [o.new_words.length, o.new_hazards.join('+') || '-', o.new_cliffs.join('+') || '-', o.new_slots.join('+') || '-']]) }, null, 0) + '\n')
  const cov = result.coverage
  console.log(`${course}: ${result.order.length} on the path (levels ${JSON.stringify(kpath.level_sizes)}), ${result.replaced.length} destination seeds replaced in-cell, ${result.order.filter((o) => o.repaired).length} repaired, ${result.dropped.length} dropped; coverage ${cov.held ? 'HELD' : 'DEFICIT ' + JSON.stringify(cov.deficits)}; cliffs at ${JSON.stringify(result.cliffs)}; order ${orderSha}`)
  console.log('first 30:\n' + result.order.slice(0, 30).map((o) => `  ${o.pos}. [${o.id}] ${o.text}${o.known ? '  ← ' + o.known : ''}`).join('\n'))
  console.log(`evidence ${full}\ncommitted ${committed}`)
  if (flag('--load')) {
    const slug = `seq-${course.replace(/_/g, '-')}-${orderSha}`
    const r = await S.api('POST', '/canonical-lists', { slug, name: `${course} path ${orderSha}`,
      description: `Sequence stage: known path ${known} ${kpath.version} (levels ${JSON.stringify(kpath.level_sizes)}), pair ${prof.version}, tags ${Q.PROMPT_VERSION}, optimiser ${Q.OPTIMISER_VERSION}; coverage ${cov.held ? 'held' : 'deficit'}; known-language originals of path seeds in l1-profiles/known/${known}.path.json; per-position reasons in ${path.basename(committed)}.`,
      seeds: result.order.map((o) => ({ seed_number: o.pos, source_text: o.english })) })
    if (r.status >= 300) throw new Error(`list load failed: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    console.log(`loaded canonical list ${slug} (${r.json.count} seeds, id ${r.json.list_id})`)
    // Assign only a course with no course_seeds (never allow_live: a live order is never re-pointed from here).
    const built = (await get(`/seeds/${course}?limit=1`)).seeds.length
    if (built) console.log(`NOT assigned: ${course} already has course_seeds — assigning would re-point its running order`)
    else {
      const a = await S.api('POST', `/canonical-lists/${slug}/assign`, { course_code: course })
      console.log(a.status < 300 ? `assigned ${slug} → ${course}` : `assign refused: ${a.status} ${JSON.stringify(a.json).slice(0, 200)}`)
    }
  }
}

const [cmd, course] = args
const run = { build, stale, fingerprint, profile, sequence }[cmd]
if (!run || !course) { console.error('usage: pipeline.cjs build <course> --seeds a-b [--dry-run] | stale <course>|--all | fingerprint <course> [--seeds a-b] | profile <course>|--active [--install-contract] | sequence <course> [--load]'); process.exit(2) }
run(course).catch((e) => { console.error(e.message); process.exit(1) })
