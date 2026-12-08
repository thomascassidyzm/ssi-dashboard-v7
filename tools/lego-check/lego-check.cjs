#!/usr/bin/env node
'use strict'
/**
 * lego-check.cjs — THE LEGO CHECK (cs #571·AQ; Tom 7 Dec 2026, design d/7b225f34 from #567·AQ).
 *
 * Tom's premise: learning a language is almost all inference; SSi is explicit about LEGO only, so the only thing a
 * course can get wrong is a LEGO. Tom's rulings for this check, verbatim:
 *   a) we focus only on paying courses
 *   b) Heard / One thing / Parts add up
 *   c) we only work on the nightly backup copy
 *   d) we work on only one course at a time
 *
 * THREE QUESTIONS, each one existing detector, unchanged:
 *   Heard         does each LEGO have audio?               silent_lego            (rule registry, lib/rules/detectors.cjs)
 *   One thing     does one prompt lead to only one target?  zut_lego               (the #447 kit's rule: normalizeForZUT)
 *   Parts add up  are its parts actually in it?             component_not_in_lego  (rule registry, lib/rules/detectors.cjs)
 * Nothing else is looked at. It replaces the retired nightly scan + judge (cs #237·AL / #387·AL), which looked at 42
 * families of which ~96% were outside the premise.
 *
 *   node tools/lego-check/lego-check.cjs <course>
 *
 * Refuses: more than one course; a course that is not paying (target in BIG_10 or Welsh — the app's own rule,
 * ssi-learning-app api/_utils/audioAccess.ts); a second check while one is running; any database that is not the
 * nightly backup copy (the read is ops/paid-cleanup-scan-447/copy-read.cjs `dump`, which refuses live).
 * When it runs: when a course has changed (after generation, an edit batch or a launch) — never on a timer.
 * Writes, out of the repo (tools/lib/evidence-path.cjs): ops/lego-check/<copy-db>/<course>.lego.{json,md}.
 * A hit is a candidate, read by hand before any fix; a fix is one small edit set through Popty. Writes no database.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const R = path.resolve(__dirname, '../..')
const { evidencePath } = require(R + '/tools/lib/evidence-path.cjs')
const { normalizeForZUT } = require(R + '/services/course-builder/lib/text-normalization.cjs')
const { isChinese } = require(R + '/services/course-builder/lib/language-config.cjs')
const DET = require(R + '/services/course-builder/lib/rules/detectors.cjs')
const { ruleFor } = require(R + '/services/course-builder/lib/rule-registry.cjs')

// ssi-learning-app api/_utils/audioAccess.ts: BIG_10.includes(target) || target === 'cym'
const BIG_10 = ['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'zho', 'jpn', 'ara', 'kor']
const paying = (course) => { const t = String(course).split('_for_')[0].split('_')[0]; return /_for_/.test(course) && (BIG_10.includes(t) || t === 'cym') }

const QUESTIONS = [
  { key: 'silent_lego', name: 'Heard', ask: 'does each LEGO have audio?' },
  { key: 'zut_lego', name: 'One thing', ask: 'does one prompt lead to only one target?' },
  { key: 'component_not_in_lego', name: 'Parts add up', ask: 'are its parts actually in it?' },
]
// Each question is a rule-registry family (services/course-builder/lib/rule-registry.cjs): one list, scan and gate.
for (const q of QUESTIONS) if (!ruleFor(q.key)) throw new Error(`lego-check: ${q.key} is not a rule-registry family`)

function oneThing(D) {
  const spaceless = isChinese(D.course)
  const zk = (t) => normalizeForZUT(String(t || ''), false), zt = (t) => normalizeForZUT(String(t || ''), spaceless)
  const m = new Map(), out = []
  for (const s of D.seeds) for (const l of s.legos) {
    const k = zk(l.known); if (!k) continue
    const e = m.get(k) || m.set(k, new Map()).get(k), t = zt(l.target)
    e.set(t, [...(e.get(t) || []), l.id])
  }
  for (const [k, ts] of m) if (ts.size > 1) out.push({ known: k, targets: [...ts].map(([t, ids]) => ({ target: t, legos: ids })) })
  return out
}

function dump(course) {
  const st = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'ssi-restore', 'copy-state.json'), 'utf8'))
  if (!st.db) throw new Error('no nightly backup copy recorded in ~/ssi-restore/copy-state.json — report it, never read live')
  const f = evidencePath(`ops/lego-check/${st.db}/${course}.dump.json`)
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true })
    const r = spawnSync(process.execPath, [path.join(R, 'ops/paid-cleanup-scan-447/copy-read.cjs'), 'dump', course, f, '9999'], { cwd: R, stdio: 'inherit' })
    if (r.status !== 0) throw new Error(`copy-read dump ${course} exited ${r.status}`)
  }
  return f
}

function lock() {
  const f = path.join(os.homedir(), '.cs-long', 'lego-check.lock')
  fs.mkdirSync(path.dirname(f), { recursive: true })
  try {
    const pid = Number(fs.readFileSync(f, 'utf8'))
    if (pid) { try { process.kill(pid, 0); throw new Error(`a LEGO check is already running (pid ${pid}) — one course at a time`) } catch (e) { if (e.code !== 'ESRCH') throw e } }
  } catch (e) { if (e.code !== 'ENOENT') throw e }
  fs.writeFileSync(f, String(process.pid))
  process.on('exit', () => { try { if (fs.readFileSync(f, 'utf8') === String(process.pid)) fs.unlinkSync(f) } catch {} })
}

function check(course) {
  const dumpF = dump(course)
  const D = JSON.parse(fs.readFileSync(dumpF, 'utf8'))
  if (!D.seeds || !D.seeds.length) throw new Error(`${course}: the copy holds no seeds for it`)
  const det = DET.run(D).hits
  const hits = { silent_lego: det.silent_lego || [], zut_lego: oneThing(D), component_not_in_lego: det.component_not_in_lego || [] }
  const legos = D.seeds.reduce((n, s) => n + s.legos.filter((l) => l.is_new).length, 0)
  const out = { course, copy_db: D.copy_db, copy_built: D.copy_built, checked_at: new Date().toISOString(), seeds: D.seeds.length, new_legos: legos,
    counts: Object.fromEntries(QUESTIONS.map((q) => [q.name, hits[q.key].length])), hits }
  const base = dumpF.replace(/\.dump\.json$/, '.lego')
  fs.writeFileSync(base + '.json', JSON.stringify(out, null, 1))
  const L = [`# LEGO check — ${course}`, '', `Nightly backup copy ${D.copy_db} built ${D.copy_built}; checked ${out.checked_at}. ${out.seeds} seeds, ${legos} new LEGOs.`,
    'Candidates, not faults: read each by hand before any fix. A fix is one small edit set through Popty.', '']
  for (const q of QUESTIONS) {
    const list = hits[q.key]
    L.push(`## ${q.name} — ${q.ask} — ${list.length}`, '')
    for (const h of list) {
      if (q.key === 'zut_lego') L.push(`- "${h.known}" → ${h.targets.map((t) => `${t.target} (${t.legos.join(', ')})`).join(' · ')}`)
      else if (q.key === 'silent_lego') L.push(`- ${h.id}: ${h.known} | ${h.target}`)
      else L.push(`- ${h.lego} ${h.lego_target}: part ${h.id} ${h.known} | ${h.target}`)
    }
    L.push('')
  }
  fs.writeFileSync(base + '.md', L.join('\n'))
  console.log(`${course}: ${QUESTIONS.map((q) => `${q.name} ${hits[q.key].length}`).join(' · ')} -> ${base}.md`)
}

const a = process.argv.slice(2)
try {
  if (a.length !== 1 || a[0].startsWith('-')) { console.error('usage: lego-check.cjs <course>   (one course at a time)'); process.exit(2) }
  if (!paying(a[0])) { console.error(`lego-check: ${a[0]} is not a paying course (target in BIG_10 or Welsh) — not checked`); process.exit(3) }
  lock()
  check(a[0])
} catch (e) { console.error(`lego-check: ${e.message}`); process.exit(1) }
