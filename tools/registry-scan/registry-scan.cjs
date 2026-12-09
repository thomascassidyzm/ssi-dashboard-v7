#!/usr/bin/env node
'use strict'
/**
 * registry-scan.cjs — the scan side of THE ONE RULE REGISTRY (popty-only chain link 1, plan d/45f826b6 §4 step 1).
 * Runs every family in services/course-builder/lib/rule-registry.cjs over one course — the same list the write gate
 * (POST /api/seed/complete) runs — and writes the hits with each family's severity and write enforcement.
 *
 *   node tools/registry-scan/registry-scan.cjs <course> [patterns.json]
 *   node tools/registry-scan/registry-scan.cjs --dump <dump.json> [patterns.json]   (an existing copy-read dump)
 *   node tools/registry-scan/registry-scan.cjs --coverage                            (the one-list self-check)
 *
 * Reads ONLY the nightly backup copy: the dump is ops/paid-cleanup-scan-447/copy-read.cjs `dump`, which refuses
 * live. Writes no database. Output, out of the repo (tools/lib/evidence-path.cjs):
 * ops/registry-scan/<copy-db>/<course>.registry.{json,md}. A hit is a CANDIDATE, read by hand before any fix.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const R = path.resolve(__dirname, '../..')
const { evidencePath } = require(R + '/tools/lib/evidence-path.cjs')
const REG = require(R + '/services/course-builder/lib/rule-registry.cjs')

function dump(course) {
  const st = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'ssi-restore', 'copy-state.json'), 'utf8'))
  if (!st.db) throw new Error('no nightly backup copy recorded in ~/ssi-restore/copy-state.json — report it, never read live')
  const f = evidencePath(`ops/registry-scan/${st.db}/${course}.dump.json`)
  if (!fs.existsSync(f)) {
    const r = spawnSync(process.execPath, [path.join(R, 'ops/paid-cleanup-scan-447/copy-read.cjs'), 'dump', course, f, '9999'], { cwd: R, stdio: 'inherit' })
    if (r.status !== 0) throw new Error(`copy-read dump ${course} exited ${r.status}`)
  }
  return f
}

function scan(dumpF, patF) {
  const D = JSON.parse(fs.readFileSync(dumpF, 'utf8'))
  if (!D.seeds || !D.seeds.length) throw new Error(`${D.course}: the dump holds no seeds`)
  const out = REG.runCourse(D, { patterns: patF ? JSON.parse(fs.readFileSync(patF, 'utf8')) : null })
  const fam = Object.keys(out.hits).sort()
  const rows = fam.map((k) => { const r = REG.ruleFor(k) || {}; return { family: k, n: out.hits[k].length, severity: r.severity || 'UNLISTED', scope: r.scope, write: r.write, canon: r.canon } })
  const res = { course: D.course, copy_db: D.copy_db, copy_built: D.copy_built, scanned_at: new Date().toISOString(), registry: REG.coverage(),
    unlisted: out.unlisted, jury: out.jury, notes: out.notes, coverage: out.coverage, families: rows, hits: out.hits, info: out.info }
  const base = dumpF.replace(/\.dump\.json$/, '') + '.registry'
  fs.writeFileSync(base + '.json', JSON.stringify(res, null, 1))
  const L = [`# Rule registry scan — ${D.course}`, '', `Copy ${D.copy_db || '?'} built ${D.copy_built || '?'}; scanned ${res.scanned_at}.`,
    'Candidates, not faults: read each by hand before any fix. Same family list as the write gate (rule-registry.cjs).', '',
    '| family | hits | severity | write enforcement |', '|---|---|---|---|', ...rows.map((r) => `| ${r.family} | ${r.n} | ${r.severity} | ${r.write || ''} |`), '',
    ...(out.unlisted.length ? [`UNLISTED families (a detector emits a family the registry does not list): ${out.unlisted.join(', ')}`, ''] : []),
    ...out.notes.map((n) => `- ${n}`)]
  fs.writeFileSync(base + '.md', L.join('\n'))
  console.log(`${D.course}: ${rows.map((r) => `${r.family} ${r.n}`).join(' · ')} -> ${base}.md`)
}

const a = process.argv.slice(2)
try {
  if (a[0] === '--coverage') { console.log(JSON.stringify(REG.coverage())); process.exit(REG.coverage().one_list ? 0 : 1) }
  if (a[0] === '--dump' && a[1]) scan(path.resolve(a[1]), a[2])
  else if (a.length >= 1 && !a[0].startsWith('-')) scan(dump(a[0]), a[1])
  else { console.error('usage: registry-scan.cjs <course> [patterns.json] | --dump <dump.json> [patterns.json] | --coverage'); process.exit(2) }
} catch (e) { console.error(`registry-scan: ${e.message}`); process.exit(1) }
