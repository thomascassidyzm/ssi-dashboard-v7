'use strict'
/**
 * KAI'S COURSE-BUILD LOOP — one pass (cs #619·AR; Tom 2026-12-08; study d/b462e0bd).
 *
 *   scan          Tom's LEGO check, unchanged (tools/lego-check/lego-check.cjs): paying courses, nightly copy only,
 *                 one course at a time. The course is the one Kai said Y to on this week's sequencing card, so the
 *                 check runs because Kai chose a course, never because a clock ticked (lego-check: "never on a timer").
 *   hand-check    plan.cjs: ruled fix classes only; everything else is ONE card in Kai's Y/N queue.
 *   clash pass    clash-pass.cjs, before anything is applied; a refusal re-plans once, then goes to Kai (class 4).
 *   apply         a changeset (services/shared/changeset.cjs) pushed by tools/changeset/apply-changeset.cjs, unchanged:
 *                 Popty's edit door, Kai-only key (agent kai-loop), quiet hours 22:00-07:00, ledger, undo files.
 *   audio         QUEUED through tools/course-optimization/queue-audio-pass.cjs, never rendered.
 *   read-back     the applied update ops re-sent as a DRY RUN with expect = what was set: a pass means live holds it.
 *                 Deletes are read back from the applier's ledger.
 *   report        ~/ssi-evidence/.../ops/kai-loop/<date>/<course>.md: every automatic change as before -> after.
 *
 * OFF until Kai turns it on. The first pass after it goes on, or after FIX_CLASSES changes, is warn-only: it writes
 * the report of what it WOULD do and nothing else, until Kai says he has seen it (state.cjs).
 * The listen page stays Kai's own; the study's LLM hand-check of 20 candidates per family is not run here — only
 * classes whose fix is derivable from the seed and its siblings are applied unattended.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const R = path.resolve(__dirname, '../..')
const { evidencePath, ROOT } = require(R + '/tools/lib/evidence-path.cjs')
const cs = require(R + '/services/shared/changeset.cjs')
const S = require('./state.cjs')
const clash = require('./clash-pass.cjs')
const { plan, FIX_CLASSES } = require('./plan.cjs')

const AGENT = 'kai-loop' // the Kai-only key admits agent ids starting "kai-"
const node = (args, opts = {}) => spawnSync(process.execPath, args, { cwd: R, encoding: 'utf8', maxBuffer: 64 << 20, ...opts })
const copyDb = () => { try { return JSON.parse(fs.readFileSync(path.join(os.homedir(), 'ssi-restore', 'copy-state.json'), 'utf8')).db || null } catch { return null } }
const isoWeek = (d) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0')}` }

/** Courses the loop may propose: Kai's list plus every course the LEGO check has ever run on (all paying). */
function candidates(st) {
  const seen = new Set(st.courses || [])
  const base = path.join(ROOT, 'ops', 'lego-check')
  try { for (const db of fs.readdirSync(base)) for (const f of fs.readdirSync(path.join(base, db))) { const m = f.match(/^(.+)\.lego\.json$/); if (m) seen.add(m[1]) } } catch {}
  return [...seen].sort()
}

/** Class 6: once per ISO week, propose the course checked longest ago. */
function weeklyCard(st, now) {
  const week = isoWeek(now), list = candidates(st)
  if (!list.length) return null
  const ranked = list.map((c) => ({ c, at: st.checked[c] || '' })).sort((a, b) => a.at.localeCompare(b.at) || a.c.localeCompare(b.c))
  const pick = ranked[0]
  return S.enqueue(st, { class: 6, course: pick.c, key: `week:${week}`,
    question: `This week (${week}), run the loop on ${pick.c}?`,
    evidence: ranked.slice(0, 6).map((r) => `${r.c}: last checked ${r.at ? r.at.slice(0, 10) : 'never'}`),
    recommendation: `Y: ${pick.c} has gone longest without a check${pick.at ? ` (since ${pick.at.slice(0, 10)})` : ' (never checked)'}` }, now)
}

/** The LEGO check, run unchanged, then its outputs read back. */
function legoCheck(course) {
  const r = node([path.join(R, 'tools/lego-check/lego-check.cjs'), course], { stdio: ['ignore', 'pipe', 'pipe'] })
  if (r.status !== 0) throw new Error(`lego-check ${course} exited ${r.status}: ${(r.stderr || '').trim().split('\n').pop()}`)
  const db = copyDb(); if (!db) throw new Error('no nightly copy recorded in ~/ssi-restore/copy-state.json')
  const base = path.join(ROOT, 'ops', 'lego-check', db, course)
  return { D: JSON.parse(fs.readFileSync(base + '.dump.json', 'utf8')), check: JSON.parse(fs.readFileSync(base + '.lego.json', 'utf8')) }
}

const describe = (o) => o.op === 'phrase.delete' ? `delete ${o.phrase_id}` : `${o.op} ${o.lego_id || o.phrase_id}: ${Object.keys(o.set).map((k) => `${k} "${(o.expect || {})[k] ?? '?'}" -> "${o.set[k]}"`).join(', ')}`

function applyOps(course, ops, why, kaiGo, stamp) {
  const file = evidencePath(`ops/kai-loop/${stamp.slice(0, 10)}/${course}-${stamp.replace(/[:.]/g, '-')}.changeset.jsonl`)
  cs.write(file, { course, job: 'cs #619·AR kai-loop', why, ...(kaiGo ? { kai_go: kaiGo } : {}) }, ops)
  const run = node([path.join(R, 'tools/changeset/apply-changeset.cjs'), file, '--agent', AGENT, '--key', 'kai'])
  const ledger = []
  try { for (const l of fs.readFileSync(file + '.applied.jsonl', 'utf8').split('\n')) if (l.trim()) ledger.push(JSON.parse(l)) } catch {}
  // Read-back: updates re-sent as a rolled-back dry run with expect = set. Deletes: the ledger says applied.
  const back = ops.filter((o) => o.op.endsWith('.update')).map((o) => ({ ...o, expect: o.set }))
  let readBack = { updates: back.length, ok: null, out: '' }
  if (run.status === 0 && back.length) {
    const bf = file.replace(/\.changeset\.jsonl$/, '.readback.changeset.jsonl')
    cs.write(bf, { course, job: 'cs #619·AR kai-loop read-back', why: `read-back of ${path.basename(file)}` }, back)
    const rb = node([path.join(R, 'tools/changeset/apply-changeset.cjs'), bf, '--agent', AGENT, '--key', 'kai', '--dry-run'])
    readBack = { updates: back.length, ok: rb.status === 0, out: (rb.stdout || '').trim().split('\n').pop() }
  }
  return { file, exit: run.status, out: ((run.stdout || '') + (run.stderr || '')).trim().split('\n').slice(-3).join(' | '), ledger, readBack }
}

function queueAudio(course, reason) {
  const r = node([path.join(R, 'tools/course-optimization/queue-audio-pass.cjs'), course, '--reason', reason, '--by', '@kai-loop', '--append'])
  return { exit: r.status, out: ((r.stdout || '') + (r.stderr || '')).trim().split('\n').pop() }
}

/**
 * One pass. Returns a summary; writes state, the report and (bite mode only) through the edit door.
 * Warn mode runs the course this week's card recommends even before Kai's Y, so the warning shows real work, and it
 * lists the cards it would ask instead of asking them.
 */
function runOnce({ now = new Date(), log = console.log } = {}) {
  const st = S.load()
  if (!st.switch.on) return { skipped: 'switch is OFF (only Kai turns it on)' }
  const mode = S.biteState(st, { fix_classes: FIX_CLASSES }, now)
  const stamp = now.toISOString(), out = { mode, at: stamp, cards_added: 0, courses: [] }
  const added = (c) => { if (c) out.cards_added++ }

  added(weeklyCard(st, now))
  const week = st.queue.filter((q) => q.class === 6 && q.answer === 'Y' && !q.done)
  const yOps = st.queue.filter((q) => q.answer === 'Y' && !q.done && q.class !== 6)
  const thisWeek = st.queue.find((q) => q.key === `week:${isoWeek(now)}`)
  const courses = mode === 'warn' ? (thisWeek ? [thisWeek.course] : [])
    : [...new Set([...week.map((q) => q.course), ...yOps.map((q) => q.course)])]

  const L = [`# Kai loop — ${stamp.slice(0, 16)}Z — ${mode === 'warn' ? 'WARN-ONLY: nothing was written' : 'applied'}`, '',
    mode === 'warn' ? 'This is the warning pass. Nothing below has been applied. Once you have read it, say so (POST /api/kai-loop/warning-seen) and the next pass applies what is listed as automatic.' : '', '']
  for (const course of courses) {
    const res = { course }
    try {
      const { D, check } = legoCheck(course)
      res.counts = check.counts
      const p = plan(D, check)
      if (mode === 'bite') for (const c of p.cards) added(S.enqueue(st, c, now))
      else { L.push(`## ${course} — cards it would ask (${p.cards.length})`, ''); for (const c of p.cards) L.push(`- class ${c.class}: ${c.question} — recommend ${c.recommendation}`); L.push('') }
      // Kai's Y cards for this course that carry ops join the automatic ones; their clash pass is the same.
      const fromCards = yOps.filter((q) => q.course === course && q.ops).flatMap((q) => q.ops.map((o) => ({ ...o, _card: q.id })))
      const strip = ({ _class, _why, _card, ...o }) => o
      const all = [...p.auto, ...fromCards]
      const verdict = clash.run(D, all.map(strip))
      const passed = all.filter((o) => verdict.pass.some((v) => JSON.stringify(v) === JSON.stringify(strip(o))))
      for (const r of mode === 'bite' ? verdict.refused : []) added(S.enqueue(st, { class: 4, course, key: `${course}:refused:${JSON.stringify(r.op)}`,
        question: `${course}: the clash pass refused "${describe(r.op)}". Apply it anyway?`,
        evidence: r.refusals.map((x) => `${x.check}: ${x.detail}`), recommendation: 'N: a refused fix is a wrong plan until a person reads it' }, now))
      L.push(`## ${course}`, '', `LEGO check: ${Object.entries(check.counts).map(([k, v]) => `${k} ${v}`).join(' · ')}. Planned ${all.length}, clash pass passed ${passed.length}, refused ${verdict.refused.length}.`, '')
      for (const o of passed) L.push(`- ${describe(o)}${o._why ? ` — ${o._why}` : ''}${o._class ? ` [${o._class}]` : ''}${o._card ? ` [Kai Y card ${o._card}]` : ''}`)
      L.push('')
      const audioCards = yOps.filter((q) => q.course === course && q.action && q.action.kind === 'queue_audio_pass')
      if (mode === 'bite') {
        if (passed.length) {
          const kaiGo = fromCards.length ? `kai-loop: Kai Y on card(s) ${[...new Set(fromCards.map((o) => o._card))].join(',')}` : null
          res.apply = applyOps(course, passed.map(strip), `kai-loop ${stamp}: ${passed.length} clash-passed op(s)`, kaiGo, stamp)
          L.push(`Applied: exit ${res.apply.exit} (${res.apply.out}); read-back ${res.apply.readBack.ok === null ? 'n/a' : res.apply.readBack.ok ? 'live holds every update' : 'MISMATCH: ' + res.apply.readBack.out}; changeset ${res.apply.file}`, '')
          if (res.apply.exit === 0) {
            for (const q of yOps.filter((q) => q.course === course && q.ops)) q.done = stamp
            if (passed.some((o) => o.op === 'lego.update')) res.audio = queueAudio(course, 'kai-loop LEGO consolidation')
          }
        }
        for (const q of audioCards) { res.audio = queueAudio(course, q.action.reason); if (res.audio.exit === 0) q.done = stamp }
      } else if (audioCards.length) L.push(`Would queue an audio pass (${audioCards.length} Y card(s)).`, '')
      if (mode === 'bite') { st.checked[course] = stamp; for (const q of week.filter((q) => q.course === course)) q.done = stamp }
    } catch (e) { res.error = e.message; L.push(`## ${course}`, '', `FAILED: ${e.message}`, '') }
    out.courses.push(res)
  }
  if (!courses.length) L.push('No course this pass: no Y on a sequencing card and no answered card waiting.')
  const report = evidencePath(`ops/kai-loop/${stamp.slice(0, 10)}/report-${stamp.replace(/[:.]/g, '-')}.md`)
  fs.writeFileSync(report, L.join('\n') + '\n')
  out.report = report
  if (mode === 'warn') S.markWarned(st, report, now)
  st.last = out
  S.save(st)
  log(`kai-loop: ${mode} pass, ${out.courses.length} course(s), ${out.cards_added} new card(s) -> ${report}`)
  return out
}

module.exports = { runOnce, candidates, weeklyCard, isoWeek, AGENT }
