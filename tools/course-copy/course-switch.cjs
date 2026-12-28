#!/usr/bin/env node
'use strict'
/**
 * THE COURSE SWITCH CHECK (cs #301; Tom, 28 Dec 2026: "make sure this can't happen again").
 *
 * In December both Welsh courses were replaced, and Build went on showing the old courses' word lists for
 * three weeks because nobody listed what still read the old course. This lists it, in Popty and the learning app.
 *
 *   node tools/course-copy/course-switch.cjs cym_n_for_eng             everything still reading that old course
 *   … cym_n_for_eng --explain 'tools/pods/**' --repo popty --why "…"   record why those readers are right to stay
 *   … --explain … --why "…" --open                                     record a known fault: listed, and still blocks
 *   … cym_n_for_eng --finish                                           mark the switch finished; refused while any
 *                                                                      reader is open or unexplained
 *   options: --app-dir, --app-ref (origin/staging), --popty-ref (origin/main), --all (also print what is explained)
 *
 * It reads files in git only: no database, no learner data. A reader is a line that names the old course or its
 * short tag (cym_n), a file named after it, or a call to a helper in either repo's shared course file that hands
 * back the old course when given the current one. That last kind is how Build was missed: deckUrl never names the
 * old course. An explanation covers a file as it is now; a new reading line in it is unexplained again.
 * It cannot see database rows that name the old course, or a code assembled at run time from pieces.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const ROOT = path.resolve(__dirname, '../..')
const TABLE = path.join(ROOT, 'services/shared/course-switches.json')
const EXPLAINED = path.join(__dirname, 'course-switch-explained.json')
const SHARED = { app: 'packages/core/src/pricing/courseAliases.ts', popty: 'services/shared/current-course.cjs' }

const argv = process.argv.slice(2)
const flag = (n) => argv.includes(n)
const opt = (n, d) => (flag(n) ? argv[argv.indexOf(n) + 1] : d)
const stop = (m) => { console.error(m); process.exit(2) }

const old = argv[0]
const table = JSON.parse(fs.readFileSync(TABLE, 'utf8'))
if (!Object.hasOwn(table, old)) stop(`Name the old course first. Switches: ${Object.keys(table).join(', ')}. A new one is added to services/shared/course-switches.json.`)
const { current } = table[old]
const [oldSide, currentSide] = [old, current].map((c) => c.split('_for_')[0])

const repos = {
  app: { name: 'learning app', dir: opt('--app-dir', path.join(os.homedir(), 'SSi/ssi-learning-app')), ref: opt('--app-ref', 'origin/staging') },
  popty: { name: 'Popty', dir: ROOT, ref: opt('--popty-ref', 'origin/main') },
}

function git(repo, args, okEmpty) {
  try { return execFileSync('git', ['-C', repo.dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) {
    if (okEmpty && e.status === 1) return '' // git grep: no match
    return stop(`Cannot read the ${repo.name} (${repo.dir} ${repo.ref}): ${String(e.stderr || e.message).trim()}`)
  }
}

/** Names exported by a shared course file that hand back the old course when given the current one. */
async function helpersOf(key, tmp) {
  const repo = repos[key]
  const file = path.join(tmp, path.basename(SHARED[key]).replace(/\.ts$/, '.mts'))
  if (key === 'popty') fs.writeFileSync(path.join(tmp, 'course-switches.json'), git(repo, ['show', `${repo.ref}:services/shared/course-switches.json`]))
  fs.writeFileSync(file, git(repo, ['show', `${repo.ref}:${SHARED[key]}`]))
  const mod = await import(pathToFileURL(file).href)
  const names = Object.keys(mod).filter((n) => n !== 'default' && n !== 'module.exports')
  const gives = (v, side) => new RegExp(`(?<![A-Za-z0-9_])${side}(?![A-Za-z0-9_])`).test(JSON.stringify(v) ?? '')
  const helpers = names.filter((n) => {
    if (typeof mod[n] !== 'function') return gives(mod[n], old)
    try { return gives(mod[n](current), old) || gives(mod[n](currentSide), oldSide) } catch { return false }
  })
  const says = key === 'app' ? mod.successorOf?.(old) : mod.CURRENT_OF?.[old]
  return { helpers, agrees: says === current }
}

const COMMENT = /^\s*(\*|\/\/|\/\*|<!--|#(?!\w+\s*[{,:])|--\s)/
const DOCUMENT = /\.(md|txt|html)$/
// Never read by a learner, a member of staff or a running tool, so a new one never holds a switch up:
// documents and past evidence, applied database changes, and tests.
const RECORD = /^(docs|ops|archive|apml|plans|e2e|\.cloud-reports|supabase\/migrations|database\/changes)\/|(^|\/)(WORKLIST|README|\.lane-review-findings)\.md$|\/__(tests|fixtures)__\/|\.(test|spec)\.[a-z]+$|(applied|dryrun|dry-run)[-_]?log/

/** [{ file, kind, line, text }] for one repo. */
function readersIn(key, helpers) {
  const repo = repos[key]
  const found = []
  const grep = (kind, pattern) => {
    for (const row of git(repo, ['grep', '-nIP', pattern, repo.ref], true).split('\n')) {
      const m = /^(.*?):(\d+):(.*)$/.exec(row.slice(repo.ref.length + 1))
      if (!m) continue
      const [, file, line, text] = m
      if (file === SHARED[key] || file.startsWith('tools/course-copy/course-switch') || file === 'services/shared/course-switches.json') continue
      if (!DOCUMENT.test(file) && COMMENT.test(text)) continue
      if (kind !== 'names it' && /^\s*(import|export)\b.*\bfrom\b/.test(text)) continue
      if (!found.some((f) => f.file === file && f.line === +line)) found.push({ file, kind, line: +line, text: text.trim().slice(0, 140) })
    }
  }
  grep('names it', `(?<![A-Za-z0-9])${old}`)
  for (const h of helpers) grep(`through ${h}`, `(?<![A-Za-z0-9_])${h}(?![A-Za-z0-9_])`)
  grep(`names ${oldSide}`, `(?<![A-Za-z0-9_])${oldSide}(?![A-Za-z0-9_])`)
  for (const file of git(repo, ['ls-tree', '-r', '--name-only', repo.ref]).split('\n')) {
    if (path.basename(file).includes(old)) found.push({ file, kind: 'file named after it', line: 0, text: '' })
  }
  return found
}

const globRe = (g) => new RegExp(`^${g.split('**').map((p) => p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`)

async function main() {
  if (!flag('--no-fetch')) for (const r of Object.values(repos)) git(r, ['fetch', '-q', 'origin'])
  const all = fs.existsSync(EXPLAINED) ? JSON.parse(fs.readFileSync(EXPLAINED, 'utf8')) : {}
  const entries = (all[old] ??= [])
  const files = new Map() // "app:path" → readers
  const records = new Set()
  const disagree = []
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'course-switch-'))
  try {
    for (const key of Object.keys(repos)) {
      const { helpers, agrees } = await helpersOf(key, tmp)
      if (!agrees) disagree.push(`${repos[key].name}: ${SHARED[key]} does not say ${old} is now ${current}`)
      for (const r of readersIn(key, helpers)) {
        if (RECORD.test(r.file)) { records.add(`${key}:${r.file}`); continue }
        const id = `${key}:${r.file}`
        if (!files.has(id)) files.set(id, [])
        files.get(id).push(r)
      }
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }

  if (flag('--explain')) {
    const why = opt('--why')
    const repo = opt('--repo')
    if (!why || !repos[repo]) stop('--explain needs --repo app|popty and --why "<reason>".')
    const re = globRe(opt('--explain'))
    const hit = [...files].filter(([id]) => id.startsWith(`${repo}:`) && re.test(id.slice(repo.length + 1)))
    if (!hit.length) stop('Nothing reading the old course matches that path.')
    for (const e of entries) for (const [id] of hit) delete e.files[id]
    entries.push({ why, ...(flag('--open') ? { open: true } : {}), files: Object.fromEntries(hit.map(([id, r]) => [id, r.length])) })
    all[old] = entries.filter((e) => Object.keys(e.files).length)
    fs.writeFileSync(EXPLAINED, `${JSON.stringify(all, null, 1)}\n`)
    return console.log(`Recorded for ${hit.length} file(s)${flag('--open') ? ', open' : ''}: ${why}`)
  }

  const groups = new Map(entries.map((e) => [e, []]))
  const unexplained = []
  for (const [id, readers] of files) {
    const e = entries.find((x) => Object.hasOwn(x.files, id))
    if (e && readers.length <= e.files[id]) groups.get(e).push(id)
    else unexplained.push([id, readers, e])
  }
  const show = (id) => {
    const [key] = id.split(':')
    for (const r of files.get(id).slice(0, 4)) console.log(`    ${repos[key].name}: ${r.file}${r.line ? `:${r.line}` : ''}  [${r.kind}] ${r.text}`)
    if (files.get(id).length > 4) console.log(`    … and ${files.get(id).length - 4} more in that file`)
  }
  const open = entries.filter((e) => e.open && groups.get(e).length)
  const kept = entries.filter((e) => !e.open && groups.get(e).length)

  console.log(`${old} (retired) → ${current}. ${files.size} files still read the old course (and ${records.size} documents, tests and past records name it).\n`)
  console.log(`UNEXPLAINED: ${unexplained.length + disagree.length}`)
  for (const d of disagree) console.log(`  ${d}`)
  for (const [id, readers, e] of unexplained) { if (e) console.log(`  ${readers.length - e.files[id]} new reading line(s) since it was explained:`); show(id) }
  console.log(`\nOPEN, known and still to fix: ${open.length}`)
  for (const e of open) { console.log(`  ${e.why}`); groups.get(e).forEach(show) }
  console.log(`\nEXPLAINED, meant to stay: ${kept.reduce((n, e) => n + groups.get(e).length, 0)} files`)
  for (const e of kept) { console.log(`  ${groups.get(e).length} × ${e.why}`); if (flag('--all')) groups.get(e).forEach(show) }

  const left = unexplained.length + disagree.length + open.length
  if (!flag('--finish')) {
    console.log(left ? `\nNOT FINISHED: ${left} to settle.` : `\nNothing left. Mark it with --finish.`)
    process.exitCode = left ? 1 : 0
    return
  }
  if (left) return stop(`\nREFUSED: the switch from ${old} cannot be marked finished. ${left} to settle above.`)
  table[old].finished = new Date().toISOString().slice(0, 10)
  fs.writeFileSync(TABLE, `${JSON.stringify(table, null, 2)}\n`)
  console.log(`\nFINISHED: recorded in services/shared/course-switches.json. Commit it.`)
}

main()
